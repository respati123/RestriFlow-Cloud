import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { EPIC_DOCUMENT_SECTIONS, type EpicDocumentKind } from '@/models/epic-document'
import { databaseEnabled } from '@/testing/database'
import { type IssueWorld, openIssueWorld, type Person } from '@/testing/issue-world'
import { addEpicCriterion, setIssueCriteria } from '@/services/acceptance-criteria'
import { approveEpicDocument, createEpicDocument } from '@/services/epic-documents'
import { publishIssue } from '@/services/issue-backlog'
import { createIssue, updateIssue } from '@/services/issues'
import { readMyWork } from '@/services/my-work'
import { addSprintItem, createSprint, startSprint } from '@/services/sprints'
import { saveTicket } from '@/services/tickets'

const sections = (kind: EpicDocumentKind) => Object.fromEntries(EPIC_DOCUMENT_SECTIONS[kind].map((name) => [name, `${name} text`]))

describe.skipIf(!databaseEnabled)('my work', () => {
  let world: IssueWorld

  beforeAll(async () => {
    world = await openIssueWorld()
    await world.db`UPDATE projects SET mode = 'kanban' WHERE id = ${world.projectId}`
  })

  afterAll(async () => {
    await world.close()
  })

  const work = async (who: Person) => (await readMyWork(world.db, world.scope, world.as(who))).items
  const lines = async (who: Person) => (await work(who)).map((item) => `${item.code} ${item.action}`)

  test('each role is told what waits for it, as a feature moves along', async () => {
    const epic = await createIssue(world.db, world.scope, world.as('pm'), { type: 'epic', title: 'Sign in', featurePrefix: 'AUTH' })
    const spec = await createEpicDocument(world.db, world.scope, world.as('pm'), epic.id, { kind: 'spec', sections: sections('spec') })
    expect(await lines('pm')).toEqual(['AUTH-001 Publish the spec'])
    // A draft epic is not shown to the others.
    expect(await work('dev')).toEqual([])

    await publishIssue(world.db, world.scope, world.as('pm'), epic.id)
    await addEpicCriterion(world.db, world.scope, world.as('pm'), epic.id, { title: 'Signs up', given: 'a new email', when: 'the user signs up', then: ['the home page opens'] })
    await approveEpicDocument(world.db, world.scope, world.as('pm'), epic.id, spec.id)
    expect(await lines('dev')).toEqual(['AUTH-001 Write and publish the API contract'])
    expect(await lines('ux')).toEqual(['AUTH-001 Attach the UI design'])
    expect(await lines('qa')).toEqual(['AUTH-001 Write test cases'])
    expect((await work('pm'))[0]).toMatchObject({ code: 'AUTH-001', action: 'Write the tickets', blocked: expect.stringContaining('contract') })

    const contract = await createEpicDocument(world.db, world.scope, world.as('dev'), epic.id, { kind: 'contract', sections: sections('contract') })
    await approveEpicDocument(world.db, world.scope, world.as('dev'), epic.id, contract.id)
    expect(await lines('dev')).toEqual([])
    const task = await createIssue(world.db, world.scope, world.agent('pm'), { type: 'task', title: 'Register endpoint', parentId: epic.id })
    await saveTicket(world.db, world.scope, world.as('pm'), task.id, { role: 'backend', goal: 'Sign up with email.' })
    await setIssueCriteria(world.db, world.scope, world.as('pm'), task.id, [1])
    expect(await lines('pm')).toEqual(['AUTH-001-BE-1 Publish the ticket'])
    expect(await work('lead')).toEqual([])

    await publishIssue(world.db, world.scope, world.as('pm'), task.id)
    expect(await lines('lead')).toEqual(['AUTH-001-BE-1 Assign the ticket'])
    await updateIssue(world.db, world.scope, world.as('lead'), task.id, { assigneeId: world.people.dev })
    expect(await work('dev')).toEqual([expect.objectContaining({ code: 'AUTH-001-BE-1', title: 'Register endpoint', action: 'Start it', status: 'todo' })])

    await updateIssue(world.db, world.scope, world.as('dev'), task.id, { status: 'in_review' })
    expect(await lines('dev')).toEqual(['AUTH-001-BE-1 Wait for the tech lead review'])
    expect(await lines('lead')).toEqual(['AUTH-001-BE-1 Review it, then set it done'])

    await updateIssue(world.db, world.scope, world.as('lead'), task.id, { status: 'done' })
    expect(await lines('qa')).toEqual(['AUTH-001 Test the epic', 'AUTH-001 Write test cases'])
  })

  test('a viewer and a member without a role have nothing waiting', async () => {
    expect(await work('viewer')).toEqual([])
    expect(await work('plain')).toEqual([])
  })

  test('a bug without an engineer waits for QA and the tech lead, and a person with both roles sees it once', async () => {
    const bug = await createIssue(world.db, world.scope, world.as('qa'), { type: 'bug', title: 'Crash on save' })
    const assignLine = `${bug.key} Assign the bug`
    expect(await lines('qa')).toContain(assignLine)
    expect(await lines('lead')).toContain(assignLine)
    await world.db`INSERT INTO project_members (project_id, user_id, discipline) VALUES (${world.projectId}, ${world.people.lead}, 'qa')`
    expect((await lines('lead')).filter((line) => line === assignLine)).toHaveLength(1)
    await world.db`DELETE FROM project_members WHERE user_id = ${world.people.lead} AND discipline = 'qa'`
  })

  test('a waiting ticket says why it cannot start', async () => {
    const blocker = await createIssue(world.db, world.scope, world.as('pm'), { type: 'task', title: 'First' })
    const blocked = await createIssue(world.db, world.scope, world.as('pm'), { type: 'task', title: 'Second' })
    await updateIssue(world.db, world.scope, world.as('lead'), blocked.id, { assigneeId: world.people.fe })
    await world.db`INSERT INTO issue_links (id, from_id, to_id, kind, created_by) VALUES (${crypto.randomUUID()}, ${blocker.id}, ${blocked.id}, 'blocks', ${world.people.pm})`
    expect(await work('fe')).toContainEqual(expect.objectContaining({ code: blocked.key, blocked: `waits for ${blocker.key}` }))
  })

  test('in a scrum project a ticket shows only in the active sprint, and a bug always', async () => {
    const task = await createIssue(world.db, world.scope, world.as('pm'), { type: 'task', title: 'Planned', points: 1 })
    const bug = await createIssue(world.db, world.scope, world.as('qa'), { type: 'bug', title: 'Urgent', assigneeId: world.people.plain })
    await updateIssue(world.db, world.scope, world.as('lead'), task.id, { assigneeId: world.people.plain })
    const codes = async () => (await work('plain')).map((item) => item.code)
    expect(await codes()).toEqual([task.key, bug.key])
    await world.db`UPDATE projects SET mode = 'scrum' WHERE id = ${world.projectId}`
    expect(await codes()).toEqual([bug.key])
    expect((await readMyWork(world.db, world.scope, world.as('plain'))).outsideSprint).toBe(1)

    const sprint = await createSprint(world.db, world.scope, world.as('pm'), { name: 'Sprint 1', startsOn: '2026-12-01', endsOn: '2026-12-12' })
    await startSprint(world.db, world.scope, world.as('pm'), sprint.id)
    expect(await codes()).toEqual([bug.key])
    await addSprintItem(world.db, world.scope, world.as('pm'), sprint.id, task.id)
    expect(await codes()).toEqual([task.key, bug.key])
  })
})
