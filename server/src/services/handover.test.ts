import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { EPIC_DOCUMENT_SECTIONS, type EpicDocumentKind } from '@/models/epic-document'
import { insertLinkRow } from '@/repositories/issues.repository'
import { databaseEnabled } from '@/testing/database'
import { type IssueWorld, openIssueWorld, type Person } from '@/testing/issue-world'
import { addEpicCriterion } from '@/services/acceptance-criteria'
import { approveEpicDocument, createEpicDocument, reviseEpicDocument } from '@/services/epic-documents'
import { publishIssue } from '@/services/issue-backlog'
import { createIssue, updateIssue } from '@/services/issues'
import { listNotificationsPage } from '@/services/notifications'
import { saveTicket } from '@/services/tickets'

const sections = (kind: EpicDocumentKind, marker = 'v1') => Object.fromEntries(EPIC_DOCUMENT_SECTIONS[kind].map((name) => [name, `${name} ${marker}`]))

describe.skipIf(!databaseEnabled)('handover notifications', () => {
  let world: IssueWorld

  beforeAll(async () => {
    world = await openIssueWorld()
  })

  afterAll(async () => {
    await world.close()
  })

  const inbox = async (who: Person) => (await listNotificationsPage(world.db, world.people[who], 100, null)).items
  // The kinds each person got since the last call, so every step is checked on its own.
  const seen = new Set<string>()
  const fresh = async (who: Person) => {
    const items = (await inbox(who)).filter((item) => !seen.has(item.id))
    for (const item of items) seen.add(item.id)
    return items.map((item) => item.kind)
  }
  const drain = async () => {
    for (const who of ['pm', 'lead', 'dev', 'qa', 'fe', 'ux', 'plain'] as const) await fresh(who)
  }

  test('the next person hears when it is their turn, once, and never the one who acted', async () => {
    const epic = await createIssue(world.db, world.scope, world.as('pm'), { type: 'epic', title: 'Sign in', featurePrefix: 'AUTH' })
    await publishIssue(world.db, world.scope, world.as('pm'), epic.id)
    const spec = await createEpicDocument(world.db, world.scope, world.as('pm'), epic.id, { kind: 'spec', sections: sections('spec') })
    await addEpicCriterion(world.db, world.scope, world.as('pm'), epic.id, { title: 'Signs up', given: 'a new email', when: 'the user signs up', then: ['the home page opens'] })
    await drain()

    await approveEpicDocument(world.db, world.scope, world.as('pm'), epic.id, spec.id)
    expect(await fresh('dev')).toEqual(['spec_published'])
    expect(await fresh('ux')).toEqual(['spec_published'])
    expect(await fresh('pm')).toEqual([])
    expect(await fresh('plain')).toEqual([])
    await drain()

    const contract = await createEpicDocument(world.db, world.scope, world.as('dev'), epic.id, { kind: 'contract', sections: sections('contract') })
    await approveEpicDocument(world.db, world.scope, world.as('dev'), epic.id, contract.id)
    expect(await fresh('fe')).toEqual(['contract_published'])
    expect(await fresh('dev')).toEqual([])
    await drain()

    // An agent's ticket stays a draft, so the tech lead hears only when the PM publishes it.
    const task = await createIssue(world.db, world.scope, world.agent('pm'), { type: 'task', title: 'Register', parentId: epic.id })
    await saveTicket(world.db, world.scope, world.as('pm'), task.id, { role: 'backend', goal: 'Sign up.' })
    expect(await fresh('lead')).toEqual([])
    await publishIssue(world.db, world.scope, world.as('pm'), task.id)
    expect(await fresh('lead')).toEqual(['ticket_unassigned'])
    await publishIssue(world.db, world.scope, world.as('pm'), task.id)
    expect(await fresh('lead')).toEqual([])

    await updateIssue(world.db, world.scope, world.as('lead'), task.id, { assigneeId: world.people.dev })
    await drain()
    await reviseEpicDocument(world.db, world.scope, world.as('dev'), epic.id, contract.id, { expectedVersion: 1, sections: { ...sections('contract'), [EPIC_DOCUMENT_SECTIONS.contract[0]]: 'changed' } })
    expect(await fresh('fe')).toEqual([])
    expect(await fresh('dev')).toEqual([])
    await reviseEpicDocument(world.db, world.scope, { userId: world.ownerId }, epic.id, contract.id, { expectedVersion: 2, sections: sections('contract', 'v3') })
    const changed = (await inbox('dev')).find((item) => item.kind === 'contract_changed')
    expect(changed?.data).toMatchObject({ key: 'AUTH-001', changed: [...EPIC_DOCUMENT_SECTIONS.contract] })
    await drain()

    // The tech lead commented, so would also hear the status change: one notification, not two.
    await world.db`INSERT INTO planning_comments (id, workspace_id, target_kind, target_id, created_by, body) VALUES (${crypto.randomUUID()}, ${world.workspaceId}, 'task', ${task.id}, ${world.people.lead}, 'Note')`
    await updateIssue(world.db, world.scope, world.as('dev'), task.id, { status: 'in_review' })
    expect(await fresh('lead')).toEqual(['ready_for_review'])
    await drain()

    await updateIssue(world.db, world.scope, world.as('lead'), task.id, { status: 'done' })
    expect(await fresh('qa')).toEqual(['epic_ready_for_qa'])
  })

  test('a ticket a person writes on a published task reaches the tech lead once', async () => {
    const epic = await createIssue(world.db, world.scope, world.as('pm'), { type: 'epic', title: 'Billing', featurePrefix: 'BILL' })
    const task = await createIssue(world.db, world.scope, world.as('pm'), { type: 'task', title: 'Invoice', parentId: epic.id })
    await drain()
    await saveTicket(world.db, world.scope, world.as('pm'), task.id, { role: 'qa', goal: 'Check.' })
    await saveTicket(world.db, world.scope, world.as('pm'), task.id, { goal: 'Check again.' })
    expect(await fresh('lead')).toEqual(['ticket_unassigned'])
  })
  test('the owner hears it when nobody holds the role that comes next, and stays out of it when someone does', async () => {
    const scope = { workspaceId: world.workspaceId, projectId: world.otherProjectId }
    const ownerInbox = async () => {
      const items = (await listNotificationsPage(world.db, world.ownerId, 100, null)).items.filter((item) => !seen.has(item.id))
      for (const item of items) seen.add(item.id)
      return items.map((item) => item.kind)
    }
    await world.db`INSERT INTO project_members (project_id, user_id, discipline) VALUES (${scope.projectId}, ${world.people.pm}, 'pm')`
    const epic = await createIssue(world.db, scope, world.as('pm'), { type: 'epic', title: 'Reports', featurePrefix: 'REP' })
    await publishIssue(world.db, scope, world.as('pm'), epic.id)
    const spec = await createEpicDocument(world.db, scope, world.as('pm'), epic.id, { kind: 'spec', sections: sections('spec') })
    await addEpicCriterion(world.db, scope, world.as('pm'), epic.id, { title: 'Exports', given: 'a report', when: 'the user exports it', then: ['a file is saved'] })
    await ownerInbox()

    await approveEpicDocument(world.db, scope, world.as('pm'), epic.id, spec.id)
    expect(await ownerInbox()).toEqual(['spec_published'])

    const task = await createIssue(world.db, scope, world.as('pm'), { type: 'task', title: 'Export', parentId: epic.id })
    await saveTicket(world.db, scope, world.as('pm'), task.id, { role: 'backend', goal: 'Export.', usesApi: false })
    expect(await ownerInbox()).toEqual(['ticket_unassigned'])

    await updateIssue(world.db, scope, { userId: world.ownerId }, task.id, { assigneeId: world.people.plain })
    await updateIssue(world.db, scope, world.as('plain'), task.id, { status: 'in_review' })
    expect(await ownerInbox()).toEqual(['ready_for_review'])

    // A tech lead joins, so the owner no longer stands in for one. QA is still missing.
    await world.db`INSERT INTO project_members (project_id, user_id, discipline) VALUES (${scope.projectId}, ${world.people.lead}, 'tech_lead')`
    await updateIssue(world.db, scope, world.as('plain'), task.id, { status: 'in_progress' })
    await ownerInbox()
    await updateIssue(world.db, scope, world.as('plain'), task.id, { status: 'in_review' })
    expect(await ownerInbox()).not.toContain('ready_for_review')
    await updateIssue(world.db, scope, world.as('lead'), task.id, { status: 'done' })
    expect(await ownerInbox()).toContain('epic_ready_for_qa')
  })

  test('the assignee of a ticket hears once when the last ticket it waited for is done', async () => {
    const epic = await createIssue(world.db, world.scope, world.as('pm'), { type: 'epic', title: 'Search', featurePrefix: 'SRCH' })
    await publishIssue(world.db, world.scope, world.as('pm'), epic.id)
    const ticket = async (title: string, role: string, assigneeId: string) => {
      const task = await createIssue(world.db, world.scope, world.as('pm'), { type: 'task', title, parentId: epic.id })
      await saveTicket(world.db, world.scope, world.as('pm'), task.id, { role, goal: title, usesApi: false })
      await updateIssue(world.db, world.scope, world.as('lead'), task.id, { assigneeId })
      return task
    }
    const index = await ticket('Index', 'backend', world.people.dev)
    const query = await ticket('Query', 'backend', world.people.dev)
    const page = await ticket('Search page', 'frontend', world.people.fe)
    for (const blocker of [index, query]) await insertLinkRow(world.db, { id: crypto.randomUUID(), fromId: blocker.id, toId: page.id, kind: 'blocks', createdBy: world.people.pm })
    await drain()

    await updateIssue(world.db, world.scope, world.as('lead'), index.id, { status: 'done' })
    expect(await fresh('fe')).toEqual([])

    await updateIssue(world.db, world.scope, world.as('lead'), query.id, { status: 'done' })
    const told = (await inbox('fe')).find((item) => item.kind === 'ticket_unblocked')
    expect(told?.data).toMatchObject({ title: 'Search page', blocker: expect.stringContaining('SRCH-001-BE') })
    expect(await fresh('fe')).toEqual(['ticket_unblocked'])

    await updateIssue(world.db, world.scope, world.as('pm'), query.id, { title: 'Query v2' })
    expect(await fresh('fe')).toEqual([])
  })
})
