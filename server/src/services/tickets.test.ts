import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { EPIC_DOCUMENT_SECTIONS } from '@/models/epic-document'
import { databaseEnabled } from '@/testing/database'
import { type IssueWorld, openIssueWorld } from '@/testing/issue-world'
import { addCriterionTestCase, addEpicCriterion, listEpicCriteria, setIssueCriteria } from '@/services/acceptance-criteria'
import { approveEpicDocument, createEpicDocument, listEpicDocuments, reviseEpicDocument } from '@/services/epic-documents'
import { publishIssue } from '@/services/issue-backlog'
import { addLink } from '@/services/issue-details'
import { createIssue, getIssue, listIssuePage, updateIssue } from '@/services/issues'
import { addSprintItem, createSprint, startSprint } from '@/services/sprints'
import { approveEpicUiDesign, attachEpicUiDesign } from '@/services/epic-ui-designs'
import { approveTicket, clearReadinessOverride, getReadiness, getTicket, saveTicket, saveTicketPlan, setReadinessOverride, setTicketDependencies } from '@/services/tickets'

const sections = (kind: 'spec' | 'design' | 'contract') => Object.fromEntries(EPIC_DOCUMENT_SECTIONS[kind].map((name) => [name, `${name} text`]))

const complete = {
  role: 'backend',
  repo: 'expenses-backend',
  goal: 'Users sign up and sign in with email.',
  scope: 'Register and login endpoints.',
  designNotes: 'POST /v1/auth/register: 201, 409 EMAIL_TAKEN.',
  codeFollow: 'src/modules/expenses/',
  codeTouch: 'src/modules/auth/',
  ticketAcs: [{ given: 'rina@contoh.id is new', when: 'POST /v1/auth/register', then: ['201 with accessToken and refreshToken'] }],
  requiredTests: [
    { case: 'register succeeds', unhappy: false },
    { case: 'duplicate email returns 409', unhappy: true },
  ],
  outOfScope: 'Google sign-in: AUTH-001-BE-3.',
  skills: ['api-endpoint', 'auth-access'],
  size: 'M',
}

// CLOUD-001 AC11 to AC14, AC19 and AC22: tickets, their codes, the Definition of Ready, the sprint gate and sub-tasks.
describe.skipIf(!databaseEnabled)('tickets', () => {
  let world: IssueWorld

  beforeAll(async () => {
    world = await openIssueWorld()
  })

  afterAll(async () => {
    await world.close()
  })

  // An epic whose spec (with one criterion), design and contract are approved.
  const approvedEpic = async (prefix: string, extraCriterion = false) => {
    const epic = await createIssue(world.db, world.scope, world.as('pm'), { type: 'epic', title: `Epic ${prefix}`, featurePrefix: prefix })
    await publishIssue(world.db, world.scope, world.as('pm'), epic.id)
    const spec = await createEpicDocument(world.db, world.scope, world.as('pm'), epic.id, { kind: 'spec', sections: sections('spec') })
    await addEpicCriterion(world.db, world.scope, world.as('pm'), epic.id, { title: 'Signs up', given: 'a new email', when: 'the user signs up', then: ['the home page opens'] })
    if (extraCriterion) {
      await addEpicCriterion(world.db, world.scope, world.as('pm'), epic.id, { title: 'Wrong password', given: 'rina@contoh.id exists', when: 'she signs in with a wrong password', then: ['"Email atau kata sandi salah" shows'] })
    }
    await approveEpicDocument(world.db, world.scope, world.as('pm'), epic.id, spec.id)
    await testCase(epic.id, 'positive')
    await testCase(epic.id, 'negative')
    for (const kind of ['design', 'contract'] as const) {
      const document = await createEpicDocument(world.db, world.scope, world.as('lead'), epic.id, { kind, sections: sections(kind) })
      await approveEpicDocument(world.db, world.scope, world.as('lead'), epic.id, document.id)
    }
    return epic
  }
  const testCase = (epicId: string, kind: 'positive' | 'negative', number = 1) =>
    addCriterionTestCase(world.db, world.scope, world.as('qa'), epicId, number, { title: `${kind} case`, steps: ['Open sign up'], expected: ['It works as the criterion says'], kind })
  const newTask = async (epicId: string, title = 'Endpoint') => (await createIssue(world.db, world.scope, world.as('lead'), { type: 'task', title, parentId: epicId })).id
  const readyTicket = async (epicId: string, title = 'Endpoint') => {
    const id = await newTask(epicId, title)
    await setIssueCriteria(world.db, world.scope, world.as('lead'), id, [1])
    await saveTicket(world.db, world.scope, world.as('lead'), id, complete)
    return approveTicket(world.db, world.scope, world.as('lead'), id)
  }

  test('AC11: a partial ticket is saved as a draft and the readiness lists what is missing, by number', async () => {
    const epic = await approvedEpic('PART')
    const id = await newTask(epic.id)
    const draft = await saveTicket(world.db, world.scope, world.as('lead'), id, { role: 'backend', goal: 'Sign in works.' })
    expect(draft.details.goal).toBe('Sign in works.')
    expect(draft.readiness.ready).toBe(false)
    expect(draft.readiness.failing.map((miss) => miss.item)).toEqual([1, 2, 5, 6, 7, 8, 11])
    expect(draft.readiness.failing[0].rule).toContain('Goal, scope')
  })

  test('AC12: a complete ticket is Ready, and size L always fails item 8', async () => {
    const epic = await approvedEpic('READY')
    const ticket = await readyTicket(epic.id)
    expect(ticket.readiness).toEqual({ ready: true, failing: [], override: null, startable: true, canStart: true, startMissing: [] })
    const split = await saveTicket(world.db, world.scope, world.as('lead'), ticket.issue.id, { size: 'L' })
    expect(split.readiness.failing.map((miss) => miss.reason)).toEqual(['size L, split the ticket', 'not approved by a tech lead'])
  })

  test('the size fills the points: S is 1, M is 3', async () => {
    const epic = await approvedEpic('SIZE')
    const ticket = await readyTicket(epic.id)
    expect(ticket.issue.points).toBe(3)
    expect((await saveTicket(world.db, world.scope, world.as('lead'), ticket.issue.id, { size: 'S' })).issue.points).toBe(1)
  })

  test('AC14: tickets get codes per role, open by code, and are found by search', async () => {
    const epic = await approvedEpic('CODE')
    const first = await readyTicket(epic.id, 'First')
    const second = await readyTicket(epic.id, 'Second')
    expect([first.issue.ticketCode, second.issue.ticketCode]).toEqual(['CODE-001-BE-1', 'CODE-001-BE-2'])
    const web = await saveTicket(world.db, world.scope, world.as('lead'), second.issue.id, { role: 'frontend' })
    expect(web.issue.ticketCode).toBe('CODE-001-FE-1')
    expect((await getIssue(world.db, world.scope, world.as('dev'), 'code-001-fe-1')).id).toBe(second.issue.id)
    const found = await listIssuePage(world.db, world.scope, world.as('pm'), { q: 'CODE-001-BE-1' }, { limit: 10, cursor: null })
    expect(found.items.map((issue) => issue.id)).toEqual([first.issue.id])
    expect((await listIssuePage(world.db, world.scope, world.as('pm'), { q: 'CODE-001-QA-9' }, { limit: 10, cursor: null })).items).toEqual([])
  })

  test('the PM or the tech lead drafts a ticket; an agent key drafts for its owner; others may not', async () => {
    const epic = await approvedEpic('WHO')
    const id = await newTask(epic.id)
    expect((await saveTicket(world.db, world.scope, world.as('pm'), id, { goal: 'by pm' })).details.goal).toBe('by pm')
    await world.rejectsWith(() => saveTicket(world.db, world.scope, world.as('dev'), id, { goal: 'x' }), 'ROLE_NOT_ALLOWED')
    expect((await saveTicket(world.db, world.scope, world.agent('pm'), id, { goal: 'by agent' })).details.goal).toBe('by agent')
    const loose = await createIssue(world.db, world.scope, world.as('lead'), { type: 'task', title: 'No epic' })
    await world.rejectsWith(() => saveTicket(world.db, world.scope, world.as('lead'), loose.id, { goal: 'x' }), 'ISSUE_INPUT_INVALID')
  })

  test('item 11: only the tech lead approves, also through an agent key, and a change to what the ticket delivers takes the approval away', async () => {
    const epic = await approvedEpic('APPR')
    const id = await newTask(epic.id)
    await setIssueCriteria(world.db, world.scope, world.as('lead'), id, [1])
    await saveTicket(world.db, world.scope, world.as('pm'), id, complete)
    expect((await getReadiness(world.db, world.scope, world.as('lead'), id)).failing.map((miss) => miss.item)).toEqual([11])
    await world.rejectsWith(() => approveTicket(world.db, world.scope, world.as('pm'), id), 'ROLE_NOT_ALLOWED')
    await world.rejectsWith(() => approveTicket(world.db, world.scope, world.agent('pm'), id), 'ROLE_NOT_ALLOWED')
    expect((await approveTicket(world.db, world.scope, world.agent('lead'), id)).readiness.ready).toBe(true)
    expect((await saveTicket(world.db, world.scope, world.as('pm'), id, { scope: complete.scope })).readiness.ready).toBe(true)
    expect((await saveTicket(world.db, world.scope, world.as('pm'), id, { scope: 'Register, login and logout.' })).readiness.failing.map((miss) => miss.item)).toEqual([11])
  })

  test('the tech lead overrides readiness with a reason, also through an agent key, and clears it', async () => {
    const epic = await approvedEpic('OVR')
    const id = await newTask(epic.id)
    await saveTicket(world.db, world.scope, world.as('lead'), id, complete)
    await world.rejectsWith(() => setReadinessOverride(world.db, world.scope, world.agent('pm'), id, 'Hotfix'), 'ROLE_NOT_ALLOWED')
    const overridden = await setReadinessOverride(world.db, world.scope, world.agent('lead'), id, 'Hotfix for the outage')
    expect(overridden.readiness).toMatchObject({ ready: false, startable: true, override: { reason: 'Hotfix for the outage' } })
    expect((await clearReadinessOverride(world.db, world.scope, world.agent('lead'), id)).readiness.override).toBeNull()
  })

  test('the PM links criteria and dependencies; other criteria or dependencies take the approval away', async () => {
    const epic = await approvedEpic('LINK', true)
    await testCase(epic.id, 'negative', 2)
    const ticket = await readyTicket(epic.id)
    const other = await newTask(epic.id, 'Other')
    await setIssueCriteria(world.db, world.scope, world.as('pm'), ticket.issue.id, [1])
    expect((await getReadiness(world.db, world.scope, world.as('lead'), ticket.issue.id)).ready).toBe(true)
    await setIssueCriteria(world.db, world.scope, world.as('pm'), ticket.issue.id, [1, 2])
    expect((await getReadiness(world.db, world.scope, world.as('lead'), ticket.issue.id)).failing.map((miss) => miss.item)).toEqual([11])
    await approveTicket(world.db, world.scope, world.as('lead'), ticket.issue.id)
    await setTicketDependencies(world.db, world.scope, world.as('pm'), ticket.issue.id, [other])
    expect((await getReadiness(world.db, world.scope, world.as('lead'), ticket.issue.id)).failing.map((miss) => miss.item)).toEqual([11])
    await world.rejectsWith(() => setIssueCriteria(world.db, world.scope, world.as('dev'), ticket.issue.id, [1]), 'ROLE_NOT_ALLOWED')
  })

  test('item 10: the linked criteria need test cases, one of them negative', async () => {
    const epic = await approvedEpic('CASES', true)
    const ticket = await readyTicket(epic.id)
    await setIssueCriteria(world.db, world.scope, world.as('lead'), ticket.issue.id, [1, 2])
    await approveTicket(world.db, world.scope, world.as('lead'), ticket.issue.id)
    expect((await getReadiness(world.db, world.scope, world.as('lead'), ticket.issue.id)).failing).toEqual([{ item: 10, rule: expect.any(String), reason: '1 linked criteria without a test case' }])
    await testCase(epic.id, 'negative', 2)
    expect((await getReadiness(world.db, world.scope, world.as('lead'), ticket.issue.id)).ready).toBe(true)
    const listed = await listEpicCriteria(world.db, world.scope, world.as('fe'), epic.id)
    expect(listed.criteria.map((criterion) => criterion.testCases.map((item) => item.kind))).toEqual([['positive', 'negative'], ['negative']])
  })

  test('item 3: a frontend ticket waits for the UI design the PM approved', async () => {
    const epic = await approvedEpic('UIDS')
    const ticket = await readyTicket(epic.id)
    const web = await saveTicket(world.db, world.scope, world.as('lead'), ticket.issue.id, { role: 'frontend' })
    expect(web.readiness.failing.map((miss) => miss.reason)).toEqual(['UI design not approved', 'not approved by a tech lead'])
    await approveTicket(world.db, world.scope, world.as('lead'), ticket.issue.id)
    await attachEpicUiDesign(world.db, world.scope, world.as('ux'), epic.id, { title: 'Sign up screen', url: 'https://stitch.example/s/1', note: 'mobile and desktop' })
    await approveEpicUiDesign(world.db, world.scope, world.as('pm'), epic.id)
    expect((await getReadiness(world.db, world.scope, world.as('lead'), ticket.issue.id)).ready).toBe(true)
  })

  test('the engineer names the repo and code areas before starting, without taking the approval away', async () => {
    const epic = await approvedEpic('PLAN')
    const id = await newTask(epic.id)
    await setIssueCriteria(world.db, world.scope, world.as('lead'), id, [1])
    await saveTicket(world.db, world.scope, world.as('lead'), id, { ...complete, repo: '', codeFollow: '', codeTouch: '' })
    await updateIssue(world.db, world.scope, world.as('lead'), id, { assigneeId: world.people.dev })
    const approved = await approveTicket(world.db, world.scope, world.as('lead'), id)
    expect(approved.readiness).toMatchObject({ ready: true, startable: true, canStart: false, startMissing: ['repo', 'codeFollow', 'codeTouch'] })
    await world.rejectsWith(() => saveTicketPlan(world.db, world.scope, world.as('qa'), id, { repo: 'x' }), 'ROLE_NOT_ALLOWED')
    const planned = await saveTicketPlan(world.db, world.scope, world.as('dev'), id, { repo: 'expenses-backend', codeFollow: 'src/modules/expenses/', codeTouch: 'src/modules/auth/', goal: 'ignored' })
    expect(planned.details.goal).toBe(complete.goal)
    expect(planned.readiness).toMatchObject({ ready: true, canStart: true, startMissing: [] })
  })

  test('readiness follows the documents: a stale design takes the ticket back out of Ready', async () => {
    const epic = await approvedEpic('DOCS')
    const ticket = await readyTicket(epic.id)
    const spec = (await listEpicDocuments(world.db, world.scope, world.as('pm'), epic.id)).documents.find((document) => document.kind === 'spec')
    await reviseEpicDocument(world.db, world.scope, world.as('pm'), epic.id, spec?.id as string, { expectedVersion: 1, sections: sections('spec') })
    expect((await getReadiness(world.db, world.scope, world.as('lead'), ticket.issue.id)).failing.map((miss) => miss.item)).toEqual([3])
  })

  test('AC13: a dependency that closes a cycle is refused', async () => {
    const epic = await approvedEpic('CYCLE')
    const a = await newTask(epic.id, 'A')
    const b = await newTask(epic.id, 'B')
    const c = await newTask(epic.id, 'C')
    await addLink(world.db, world.scope, world.as('lead'), a, b, 'blocks')
    await addLink(world.db, world.scope, world.as('lead'), b, c, 'blocks')
    await world.rejectsWith(() => addLink(world.db, world.scope, world.as('lead'), c, a, 'blocks'), 'ISSUE_INPUT_INVALID')
  })

  test('AC19: a ticket that is not Ready stays out of a sprint, with no override, and a sprint holding one does not start', async () => {
    const epic = await approvedEpic('SPRINT')
    const draftId = await newTask(epic.id, 'Draft')
    await saveTicket(world.db, world.scope, world.as('lead'), draftId, { role: 'backend' })
    const sprint = await createSprint(world.db, world.scope, world.as('pm'), { name: 'Sprint 14', startsOn: '2026-12-01', endsOn: '2026-12-12' })
    await expect(addSprintItem(world.db, world.scope, world.as('pm'), sprint.id, draftId, { overrideReason: 'please' })).rejects.toMatchObject({
      code: 'SPRINT_ITEM_NOT_READY',
      details: { failing: expect.arrayContaining([expect.objectContaining({ item: 1 })]) },
    })

    const ready = await readyTicket(epic.id, 'Ready one')
    await addSprintItem(world.db, world.scope, world.as('pm'), sprint.id, ready.issue.id)
    await saveTicket(world.db, world.scope, world.as('lead'), ready.issue.id, { size: 'L' })
    await expect(startSprint(world.db, world.scope, world.as('pm'), sprint.id)).rejects.toMatchObject({
      code: 'SPRINT_ITEM_NOT_READY',
      details: { issues: [expect.objectContaining({ issue: ready.issue.key })] },
    })
    await saveTicket(world.db, world.scope, world.as('lead'), ready.issue.id, { size: 'M' })
    await approveTicket(world.db, world.scope, world.as('lead'), ready.issue.id)
    expect((await startSprint(world.db, world.scope, world.as('pm'), sprint.id)).status).toBe('active')
  })

  test('AC22: the engineer adds sub-tasks to a ticket, they go to them, and finishing them does not finish the ticket', async () => {
    const epic = await approvedEpic('SUB')
    const ticket = await readyTicket(epic.id)
    const step = await createIssue(world.db, world.scope, world.as('dev'), { type: 'subtask', title: 'Refresh token rotation', parentId: ticket.issue.id })
    expect(step).toMatchObject({ role: null, assigneeId: world.people.dev, status: 'todo' })
    await updateIssue(world.db, world.scope, world.as('dev'), step.id, { status: 'done' })
    // The first sub-task to leave To do starts the ticket, but finishing it does not finish the ticket.
    expect((await getTicket(world.db, world.scope, world.as('lead'), ticket.issue.id)).issue.status).toBe('in_progress')
    // QA has no say on a backend ticket it is not assigned to.
    await world.rejectsWith(() => createIssue(world.db, world.scope, world.as('qa'), { type: 'subtask', title: 'Not mine', parentId: ticket.issue.id }), 'ROLE_NOT_ALLOWED')
  })

  test('a ticket with an open sub-task cannot be done', async () => {
    const epic = await approvedEpic('OPEN')
    const ticket = await readyTicket(epic.id)
    await createIssue(world.db, world.scope, world.as('dev'), { type: 'subtask', title: 'Still open', parentId: ticket.issue.id })
    await world.rejectsWith(() => updateIssue(world.db, world.scope, world.as('lead'), ticket.issue.id, { status: 'done' }), 'ISSUE_SUBTASKS_OPEN')
  })
})
