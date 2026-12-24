import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { EPIC_DOCUMENT_SECTIONS, type EpicDocumentKind } from '@/models/epic-document'
import { databaseEnabled } from '@/testing/database'
import { type IssueWorld, openIssueWorld } from '@/testing/issue-world'
import { addEpicCriterion, setIssueCriteria } from '@/services/acceptance-criteria'
import { approveEpicDocument, createEpicDocument, listEpicDocuments, reviseEpicDocument } from '@/services/epic-documents'
import { publishIssue } from '@/services/issue-backlog'
import { addLink, listLinks, removeLink } from '@/services/issue-details'
import { createIssue, getIssue, updateIssue } from '@/services/issues'
import { changeProjectTask, createProjectTask } from '@/services/projects'
import { getReadiness, saveTicket, saveTicketPlan, setTicketDependencies } from '@/services/tickets'

const sections = (kind: EpicDocumentKind) => Object.fromEntries(EPIC_DOCUMENT_SECTIONS[kind].map((name) => [name, `${name} text`]))

// The team's division of work: the PM writes tickets, the tech lead assigns and finishes them, QA files bugs, and the
// backend publishes the contract before any ticket that calls the API.
describe.skipIf(!databaseEnabled)('division of work', () => {
  let world: IssueWorld

  beforeAll(async () => {
    world = await openIssueWorld()
  })

  afterAll(async () => {
    await world.close()
  })

  const publishedEpic = async (prefix: string, contract = true) => {
    const epic = await createIssue(world.db, world.scope, world.as('pm'), { type: 'epic', title: `Epic ${prefix}`, featurePrefix: prefix })
    await publishIssue(world.db, world.scope, world.as('pm'), epic.id)
    const spec = await createEpicDocument(world.db, world.scope, world.as('pm'), epic.id, { kind: 'spec', sections: sections('spec') })
    await addEpicCriterion(world.db, world.scope, world.as('pm'), epic.id, { title: 'Signs up', given: 'a new email', when: 'the user signs up', then: ['the home page opens'] })
    await approveEpicDocument(world.db, world.scope, world.as('pm'), epic.id, spec.id)
    if (contract) await publishContract(epic.id)
    return epic
  }
  const publishContract = async (epicId: string) => {
    const document = await createEpicDocument(world.db, world.scope, world.as('dev'), epicId, { kind: 'contract', sections: sections('contract') })
    return approveEpicDocument(world.db, world.scope, world.as('dev'), epicId, document.id)
  }
  const newTicket = async (epicId: string, role = 'backend') => {
    const task = await createIssue(world.db, world.scope, world.as('pm'), { type: 'task', title: 'Endpoint', parentId: epicId })
    await saveTicket(world.db, world.scope, world.as('pm'), task.id, { role, goal: 'Users can sign up.' })
    await setIssueCriteria(world.db, world.scope, world.as('pm'), task.id, [1])
    return task.id
  }
  const assign = (id: string, who: 'dev' | 'fe' | 'qa' = 'dev') => updateIssue(world.db, world.scope, world.as('lead'), id, { assigneeId: world.people[who] })
  const readiness = (id: string) => getReadiness(world.db, world.scope, world.as('lead'), id)

  describe('ready', () => {
    test('role, goal, criteria and an assignee are enough, with no approval, design or test case', async () => {
      const epic = await publishedEpic('RDY')
      const id = await newTicket(epic.id)
      expect((await readiness(id)).failing.map((miss) => miss.item)).toEqual([6])
      // Without an assignee the ticket may still be planned into a sprint.
      expect((await readiness(id)).startable).toBe(true)
      await assign(id)
      expect(await readiness(id)).toMatchObject({ ready: true, failing: [], canStart: false, startMissing: ['repo', 'codeFollow', 'codeTouch'] })
      const planned = await saveTicketPlan(world.db, world.scope, world.as('dev'), id, { repo: 'api', codeFollow: 'src/a', codeTouch: 'src/b' })
      expect(planned.readiness.canStart).toBe(true)
    })

    test('a frontend ticket does not wait for the UI design', async () => {
      const epic = await publishedEpic('NOUI')
      const id = await newTicket(epic.id, 'frontend')
      await assign(id, 'fe')
      expect((await readiness(id)).ready).toBe(true)
    })

    test('a ticket with no role, goal or criterion is not ready', async () => {
      const epic = await publishedEpic('BARE')
      const task = await createIssue(world.db, world.scope, world.as('pm'), { type: 'task', title: 'Bare', parentId: epic.id })
      await saveTicket(world.db, world.scope, world.as('pm'), task.id, { usesApi: false })
      expect((await readiness(task.id)).failing.map((miss) => miss.item)).toEqual([1, 2, 6])
    })
  })

  describe('contract before tickets', () => {
    test('the contract needs only the published spec, and the backend publishes it', async () => {
      const epic = await publishedEpic('CTR', false)
      expect((await listEpicDocuments(world.db, world.scope, world.as('dev'), epic.id)).blocked.contract).toBeNull()
      await world.rejectsWith(() => createEpicDocument(world.db, world.scope, world.as('lead'), epic.id, { kind: 'contract', sections: sections('contract') }), 'ROLE_NOT_ALLOWED')
      const draft = await createEpicDocument(world.db, world.scope, world.as('dev'), epic.id, { kind: 'contract', sections: sections('contract') })
      // Everyone reads the draft, so the team can discuss it.
      expect((await listEpicDocuments(world.db, world.scope, world.as('fe'), epic.id)).documents.map((document) => document.kind)).toContain('contract')
      expect((await approveEpicDocument(world.db, world.scope, world.as('dev'), epic.id, draft.id)).status).toBe('approved')
    })

    test('a ticket that calls the API waits for the contract; a QA ticket and one without an API do not', async () => {
      const epic = await publishedEpic('WAIT', false)
      const task = await createIssue(world.db, world.scope, world.as('pm'), { type: 'task', title: 'Screen', parentId: epic.id })
      for (const role of ['backend', 'frontend', 'mobile']) {
        await world.rejectsWith(() => saveTicket(world.db, world.scope, world.as('pm'), task.id, { role }), 'TICKET_CONTRACT_MISSING')
      }
      expect((await saveTicket(world.db, world.scope, world.as('pm'), task.id, { role: 'frontend', usesApi: false })).details.usesApi).toBe(false)
      await world.rejectsWith(() => saveTicket(world.db, world.scope, world.as('pm'), task.id, { usesApi: true }), 'TICKET_CONTRACT_MISSING')
      expect((await saveTicket(world.db, world.scope, world.as('pm'), task.id, { role: 'qa', usesApi: true })).issue.role).toBe('qa')
    })

    test('revising a published contract keeps it published, so tickets stay ready', async () => {
      const epic = await publishedEpic('REV')
      const id = await newTicket(epic.id)
      await assign(id)
      const contract = (await listEpicDocuments(world.db, world.scope, world.as('dev'), epic.id)).documents.find((document) => document.kind === 'contract')
      const revised = await reviseEpicDocument(world.db, world.scope, world.as('dev'), epic.id, contract?.id as string, { expectedVersion: 1, sections: sections('contract') })
      expect(revised).toMatchObject({ status: 'approved', version: 2 })
      expect((await readiness(id)).ready).toBe(true)
    })
  })

  describe('who writes and assigns', () => {
    test('only the PM creates epics, stories and tickets and changes what they ask for', async () => {
      const epic = await publishedEpic('PMON')
      const id = await newTicket(epic.id)
      for (const who of ['lead', 'dev', 'qa'] as const) {
        await world.rejectsWith(() => createIssue(world.db, world.scope, world.as(who), { type: 'task', title: 'x', parentId: epic.id }), 'ROLE_NOT_ALLOWED')
        await world.rejectsWith(() => createIssue(world.db, world.scope, world.agent(who), { type: 'epic', title: 'x', featurePrefix: 'NOPE' }), 'ROLE_NOT_ALLOWED')
        await world.rejectsWith(() => saveTicket(world.db, world.scope, world.as(who), id, { goal: 'x' }), 'ROLE_NOT_ALLOWED')
        await world.rejectsWith(() => updateIssue(world.db, world.scope, world.as(who), id, { title: 'x' }), 'ROLE_NOT_ALLOWED')
        await world.rejectsWith(() => setIssueCriteria(world.db, world.scope, world.as(who), id, [1]), 'ROLE_NOT_ALLOWED')
        await world.rejectsWith(() => setTicketDependencies(world.db, world.scope, world.as(who), id, []), 'ROLE_NOT_ALLOWED')
      }
      const other = await newTicket(epic.id)
      await world.rejectsWith(() => addLink(world.db, world.scope, world.as('lead'), other, id, 'blocks'), 'ROLE_NOT_ALLOWED')
      await addLink(world.db, world.scope, world.as('pm'), other, id, 'blocks')
      const [link] = await listLinks(world.db, world.scope, world.as('pm'), id)
      await world.rejectsWith(() => removeLink(world.db, world.scope, world.as('lead'), id, link!.id), 'ROLE_NOT_ALLOWED')
      await removeLink(world.db, world.scope, world.as('pm'), id, link!.id)
    })

    test('only the tech lead assigns: not the PM, and a developer neither takes nor drops a ticket', async () => {
      const epic = await publishedEpic('ASGN')
      const id = await newTicket(epic.id)
      for (const who of ['pm', 'dev', 'qa'] as const) {
        await world.rejectsWith(() => updateIssue(world.db, world.scope, world.as(who), id, { assigneeId: world.people.dev }), 'ROLE_NOT_ALLOWED')
      }
      await world.rejectsWith(() => createIssue(world.db, world.scope, world.as('pm'), { type: 'task', title: 'x', parentId: epic.id, assigneeId: world.people.dev }), 'ROLE_NOT_ALLOWED')
      expect((await assign(id)).assigneeId).toBe(world.people.dev)
      await world.rejectsWith(() => updateIssue(world.db, world.scope, world.as('dev'), id, { assigneeId: null }), 'ROLE_NOT_ALLOWED')
      expect((await updateIssue(world.db, world.scope, world.agent('lead'), id, { assigneeId: world.people.fe })).assigneeId).toBe(world.people.fe)
    })
  })

  describe('bugs', () => {
    test('QA and the PM file bugs, developers and the tech lead do not', async () => {
      for (const who of ['dev', 'fe', 'lead', 'plain'] as const) {
        await world.rejectsWith(() => createIssue(world.db, world.scope, world.as(who), { type: 'bug', title: 'x' }), 'ROLE_NOT_ALLOWED')
      }
      expect((await createIssue(world.db, world.scope, world.as('pm'), { type: 'bug', title: 'From a user' })).type).toBe('bug')
    })

    test('a bug QA files through an agent and assigns reaches the developer at once', async () => {
      const bug = await createIssue(world.db, world.scope, world.agent('qa'), { type: 'bug', title: 'Crash on save', assigneeId: world.people.dev })
      expect(bug.publishedAt).not.toBeNull()
      expect((await getIssue(world.db, world.scope, world.as('dev'), bug.id)).assigneeId).toBe(world.people.dev)
      await updateIssue(world.db, world.scope, world.as('lead'), bug.id, { assigneeId: world.people.fe })
      await world.rejectsWith(() => updateIssue(world.db, world.scope, world.as('dev'), bug.id, { assigneeId: world.people.dev }), 'ROLE_NOT_ALLOWED')
      expect((await updateIssue(world.db, world.scope, world.as('qa'), bug.id, { assigneeId: world.people.dev })).assigneeId).toBe(world.people.dev)
    })
  })

  describe('status', () => {
    const assignedTicket = async (prefix: string) => {
      const epic = await publishedEpic(prefix)
      const id = await newTicket(epic.id)
      await assign(id)
      await saveTicketPlan(world.db, world.scope, world.as('dev'), id, { repo: 'api', codeFollow: 'src/a', codeTouch: 'src/b' })
      return id
    }

    test('the assignee moves a ticket up to in review through an agent; only the tech lead finishes it', async () => {
      const id = await assignedTicket('FLOW')
      await updateIssue(world.db, world.scope, world.agent('dev'), id, { status: 'in_progress' })
      await updateIssue(world.db, world.scope, world.agent('dev'), id, { status: 'in_review' })
      for (const actor of [world.as('dev'), world.agent('dev'), world.as('pm')]) {
        await world.rejectsWith(() => updateIssue(world.db, world.scope, actor, id, { status: 'done' }), 'ROLE_NOT_ALLOWED')
      }
      await world.rejectsWith(() => updateIssue(world.db, world.scope, world.agent('fe'), id, { status: 'in_progress' }), 'ROLE_NOT_ALLOWED')
      expect((await updateIssue(world.db, world.scope, world.agent('lead'), id, { status: 'done' })).status).toBe('done')
      await world.rejectsWith(() => updateIssue(world.db, world.scope, world.agent('dev'), id, { status: 'in_progress' }), 'ROLE_NOT_ALLOWED')
    })

    test('an agent cannot start a ticket before the engineer has named where the work happens', async () => {
      const epic = await publishedEpic('PLANS')
      const id = await newTicket(epic.id)
      await assign(id)
      await world.rejectsWith(() => updateIssue(world.db, world.scope, world.agent('dev'), id, { status: 'in_progress' }), 'TICKET_PLAN_MISSING')
    })

    test('an open sub-task is named when the ticket cannot be done', async () => {
      const id = await assignedTicket('SUBS')
      const step = await createIssue(world.db, world.scope, world.agent('dev'), { type: 'subtask', title: 'Still open', parentId: id })
      await expect(updateIssue(world.db, world.scope, world.as('lead'), id, { status: 'done' })).rejects.toMatchObject({ code: 'ISSUE_SUBTASKS_OPEN', details: { subtasks: [step.key] } })
    })

    test('QA sends a bug back when the retest fails', async () => {
      const bug = await createIssue(world.db, world.scope, world.as('qa'), { type: 'bug', title: 'Wrong total', assigneeId: world.people.dev })
      await updateIssue(world.db, world.scope, world.agent('dev'), bug.id, { status: 'in_review' })
      await updateIssue(world.db, world.scope, world.agent('lead'), bug.id, { status: 'done' })
      expect((await updateIssue(world.db, world.scope, world.agent('qa'), bug.id, { status: 'todo' })).status).toBe('todo')
    })
  })

  test('the older task routes follow the same rules', async () => {
    const input = { title: 'Legacy', description: '', status: 'todo' as const, priority: 'medium' as const, assigneeId: null, dueDate: null }
    const create = (who: 'pm' | 'dev', extra: object = {}) => createProjectTask(world.db, world.workspaceId, world.projectId, world.people[who], { ...input, ...extra })
    const change = (who: 'pm' | 'lead' | 'dev', id: string, patch: Parameters<typeof changeProjectTask>[4]) => changeProjectTask(world.db, world.workspaceId, id, world.people[who], patch)
    await world.rejectsWith(() => create('dev'), 'ROLE_NOT_ALLOWED')
    await world.rejectsWith(() => create('pm', { assigneeId: world.people.dev }), 'ROLE_NOT_ALLOWED')
    const task = await create('pm')
    await world.rejectsWith(() => change('dev', task.id, { assigneeId: world.people.dev }), 'ROLE_NOT_ALLOWED')
    await change('lead', task.id, { assigneeId: world.people.dev })
    await change('dev', task.id, { status: 'in_review' })
    await world.rejectsWith(() => change('dev', task.id, { status: 'done' }), 'ROLE_NOT_ALLOWED')
    await world.rejectsWith(() => change('dev', task.id, { title: 'Hijack' }), 'ROLE_NOT_ALLOWED')
    expect((await change('lead', task.id, { status: 'done' })).status).toBe('done')
  })
})
