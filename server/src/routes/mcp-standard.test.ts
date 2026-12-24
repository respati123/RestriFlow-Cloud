import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { EPIC_DOCUMENT_SECTIONS } from '@/models/epic-document'
import { GUIDE_VERSION } from '@/services/mcp-guides'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

type Body = Record<string, any>

const sections = (kind: 'spec' | 'design' | 'contract') => Object.fromEntries(EPIC_DOCUMENT_SECTIONS[kind].map((name) => [name, `${name} text`]))

// CLOUD-001 PR 4: the agents of each role work through the standard flow over MCP, approvals included; the web app does the same.
describe.skipIf(!databaseEnabled)('MCP tools of the team standard', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let owner: TestAccount
  let pm: TestAccount
  let lead: TestAccount
  let dev: TestAccount
  let qa: TestAccount
  let ux: TestAccount
  let workspaceId: string
  let projectId: string
  const keys: Record<'pm' | 'lead' | 'dev' | 'qa' | 'ux', string> = { pm: '', lead: '', dev: '', qa: '', ux: '' }


  async function keyOf(member: TestAccount, name: string) {
    const created = await http.call('POST', '/api/me/mcp-keys', { token: member.token, body: { name, validDays: 30 } })
    const secret = (created.json.data as { secret: string }).secret
    await http.mcp(secret, 'tools/call', { name: 'planning_guide', arguments: {} })
    return secret
  }
  async function call(key: string, name: string, args: Body = {}) {
    const response = await http.mcp(key, 'tools/call', { name, arguments: { workspaceId, ...args } })
    const result = response.json.result as { content: Array<{ text: string }>; isError: boolean } | undefined
    return { isError: result?.isError ?? true, value: result ? JSON.parse(result.content[0].text) : response.json.error }
  }

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    owner = await http.signUp('ms-owner')
    pm = await http.signUp('ms-pm')
    lead = await http.signUp('ms-lead')
    dev = await http.signUp('ms-dev')
    qa = await http.signUp('ms-qa')
    ux = await http.signUp('ms-ux')
    workspaceId = await http.createWorkspace(owner, 'MCP standard')
    for (const who of [pm, lead, dev, qa, ux]) await http.inviteAndAccept(owner, workspaceId, who, 'editor')
    const projects = await http.call('GET', `/api/workspaces/${workspaceId}/projects`, { token: owner.token })
    projectId = (projects.json.data as { projects: Array<{ id: string }> }).projects[0].id
    const members = `/api/workspaces/${workspaceId}/projects/${projectId}/members`
    for (const [who, discipline] of [[pm, 'pm'], [lead, 'tech_lead'], [dev, 'backend'], [qa, 'qa'], [ux, 'ui_ux']] as const) {
      await http.call('POST', members, { token: owner.token, body: { userId: who.user.id, disciplines: [discipline] } })
    }
    keys.pm = await keyOf(pm, 'pm agent')
    keys.lead = await keyOf(lead, 'lead agent')
    keys.dev = await keyOf(dev, 'dev agent')
    keys.qa = await keyOf(qa, 'qa agent')
    keys.ux = await keyOf(ux, 'ux agent')
  })

  afterAll(async () => {
    await db.close()
  })

  const approve = async (key: string, documentId: string) => expect((await call(key, 'epic_document_approve', { epicId: 'AUTH-001', documentId })).value.status).toBe('approved')

  test('the whole flow: spec and criteria, UI design, tech design, contract, test cases, tickets, then the work is done', async () => {
    // PM agent: the epic, its spec, and two criteria.
    const epic = await call(keys.pm, 'issue_draft', { type: 'epic', title: 'Sign in', featurePrefix: 'AUTH' })
    expect(epic.value).toMatchObject({ featureCode: 'AUTH-001' })
    expect((await call(keys.pm, 'issue_publish', { issueId: epic.value.id })).value.publishedAt).not.toBeNull()
    const spec = await call(keys.pm, 'epic_document_draft', { epicId: 'AUTH-001', kind: 'spec', sections: sections('spec'), clientRequestId: 'spec-1' })
    expect(spec.isError).toBe(false)
    for (const title of ['Signs up', 'Locked after failures']) {
      const added = await call(keys.pm, 'acceptance_criterion_add', { epicId: 'AUTH-001', flow: 'Sign in', title, given: 'rina@contoh.id', when: 'the user acts', then: ['the result shows'] })
      expect(added.isError).toBe(false)
    }
    // Each approval needs the role: the tech lead does not approve the spec.
    expect((await call(keys.lead, 'epic_document_approve', { epicId: 'AUTH-001', documentId: spec.value.id })).value.code).toBe('ROLE_NOT_ALLOWED')
    await approve(keys.pm, spec.value.id)

    // UI/UX agent: the Stitchkit screens. Only the PM approves them.
    const screen = await call(keys.ux, 'epic_ui_design_attach', { epicId: 'AUTH-001', title: 'Sign in screen', url: 'https://stitch.example/s/1', note: '390 and 1280', clientRequestId: 'ui-1' })
    expect(screen.isError).toBe(false)
    expect((await call(keys.ux, 'epic_ui_design_approve', { epicId: 'AUTH-001' })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.pm, 'epic_ui_design_approve', { epicId: 'AUTH-001' })).value.approvedAt).not.toBeNull()
    expect((await call(keys.dev, 'epic_ui_designs_read', { epicId: 'AUTH-001' })).value.designs).toHaveLength(1)

    // Tech lead agent: design with a mapping.
    const design = await call(keys.lead, 'epic_document_draft', { epicId: 'AUTH-001', kind: 'design', sections: sections('design') })
    expect(design.isError).toBe(false)
    expect((await call(keys.lead, 'acceptance_criterion_map', { epicId: 'AUTH-001', number: 1, entries: [{ repo: 'backend', component: 'POST /v1/auth/register', testLevel: 'integration' }] })).value.coverage.inDesign).toBe(true)
    await approve(keys.lead, design.value.id)
    // No ticket that calls the API is written before the contract, and the refusal leaves no empty task behind.
    const early = await call(keys.pm, 'ticket_draft', { epicId: 'AUTH-001', title: 'Too early', role: 'backend' })
    expect(early.value.code).toBe('TICKET_CONTRACT_MISSING')
    expect((await call(keys.pm, 'issues_list', { type: 'task' })).value.issues).toHaveLength(0)
    // Backend agent: the contract. A draft that should not go on is discarded, which makes room for a new one.
    const wrong = await call(keys.dev, 'epic_document_draft', { epicId: 'AUTH-001', kind: 'contract', sections: sections('contract') })
    expect((await call(keys.dev, 'epic_document_discard', { epicId: 'AUTH-001', documentId: wrong.value.id })).value.status).toBe('discarded')
    const contract = await call(keys.dev, 'epic_document_draft', { epicId: 'AUTH-001', kind: 'contract', sections: sections('contract') })
    await approve(keys.dev, contract.value.id)

    // QA agent: a positive and a negative test case per criterion. The kind is required.
    expect((await call(keys.qa, 'criterion_test_case_write', { epicId: 'AUTH-001', number: 1, title: 'Register', steps: ['send the form'], expected: ['201'] })).isError).toBe(true)
    for (const [number, kind] of [[1, 'positive'], [1, 'negative'], [2, 'negative']] as const) {
      const testCase = await call(keys.qa, 'criterion_test_case_write', { epicId: 'AUTH-001', number, kind, title: `${kind} ${number}`, steps: ['send the form'], expected: ['the result shows'] })
      expect(testCase.value.coverage.hasTestCase).toBe(true)
    }

    // PM agent writes the tickets: role, goal and the criteria that are the definition of done.
    const first = await call(keys.pm, 'ticket_draft', { epicId: 'AUTH-001', title: 'Register endpoint', role: 'backend', goal: 'Sign up with email.', acNumbers: [1], clientRequestId: 'ticket-1' })
    expect(first.value.issue.ticketCode).toBe('AUTH-001-BE-1')
    expect(first.value.readiness.failing.map((miss: Body) => miss.item)).toEqual([6])
    expect((await call(keys.lead, 'ticket_draft', { epicId: 'AUTH-001', title: 'x', role: 'backend' })).value.code).toBe('ROLE_NOT_ALLOWED')
    const second = await call(keys.pm, 'ticket_draft', { epicId: 'AUTH-001', title: 'Login endpoint', role: 'backend', goal: 'Sign in.', acNumbers: [2], dependsOn: ['AUTH-001-BE-1'] })
    expect(second.value.issue.ticketCode).toBe('AUTH-001-BE-2')
    // A dependency back the other way would close a loop.
    expect((await call(keys.pm, 'ticket_update', { ticketId: 'AUTH-001-BE-1', dependsOn: ['AUTH-001-BE-2'] })).value.code).toBe('ISSUE_INPUT_INVALID')

    // The PM publishes the ticket and the tech lead hands it to the developer.
    await call(keys.pm, 'issue_publish', { issueId: first.value.issue.id })
    expect((await call(keys.pm, 'issue_update', { issueId: 'AUTH-001-BE-1', assigneeId: dev.user.id })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.lead, 'issue_update', { issueId: 'AUTH-001-BE-1', assigneeId: dev.user.id })).value.issue.assigneeId).toBe(dev.user.id)
    // A scrum project lists a ticket only in the active sprint.
    expect((await call(keys.dev, 'my_work')).value).toMatchObject({ items: [], outsideSprint: 1 })
    await db`UPDATE projects SET mode = 'kanban' WHERE id = ${projectId}`
    const turn = await call(keys.dev, 'my_work')
    expect(turn.value.items).toContainEqual(expect.objectContaining({ code: 'AUTH-001-BE-1', action: 'Start it' }))
    expect(turn.value.unreadNotifications).toBeGreaterThan(0)

    // Developer agent: reads the ticket with its contract, UI design and test cases, and cannot start before naming where the work goes.
    const read = await call(keys.dev, 'ticket_read', { ticketId: 'AUTH-001-BE-1' })
    expect(read.value.criteria.map((item: Body) => item.code)).toEqual(['AC1'])
    expect(read.value.contract).toMatchObject({ status: 'approved' })
    expect(read.value.uiDesign.designs.map((item: Body) => item.title)).toEqual(['Sign in screen'])
    expect(read.value.testCases.map((item: Body) => item.kind)).toEqual(['positive', 'negative'])
    const step = await call(keys.dev, 'subtask_add', { ticketId: 'AUTH-001-BE-1', title: 'Write the migration', clientRequestId: 'step-1' })
    expect(step.value).toMatchObject({ assigneeId: dev.user.id, role: null })
    expect(step.value.publishedAt).not.toBeNull()
    const refused = { code: 'TICKET_PLAN_MISSING', details: { startMissing: ['repo', 'codeFollow', 'codeTouch'] } }
    expect((await call(keys.dev, 'subtask_update_status', { subtaskId: step.value.id, status: 'in_progress' })).value).toMatchObject(refused)
    expect((await call(keys.dev, 'issue_update', { issueId: 'AUTH-001-BE-1', status: 'in_progress' })).value).toMatchObject(refused)
    const plan = await call(keys.dev, 'ticket_plan_save', { ticketId: 'AUTH-001-BE-1', repo: 'expenses-backend', codeFollow: 'src/modules/expenses/', codeTouch: 'src/modules/auth/' })
    expect(plan.value.readiness).toMatchObject({ ready: true, canStart: true })
    expect((await call(keys.dev, 'subtask_update_status', { subtaskId: step.value.id, status: 'done' })).isError).toBe(false)

    // The developer stops at in review; the tech lead reviews and finishes.
    expect((await call(keys.dev, 'issue_update', { issueId: 'AUTH-001-BE-1', status: 'in_review' })).value.issue.status).toBe('in_review')
    expect((await call(keys.dev, 'issue_update', { issueId: 'AUTH-001-BE-1', status: 'done' })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.lead, 'issue_update', { issueId: 'AUTH-001-BE-1', status: 'done' })).value.issue.status).toBe('done')
  })

  test('a refused write tells the agent what to fix', async () => {
    const missing = await call(keys.pm, 'epic_document_draft', { epicId: 'AUTH-001', kind: 'spec', sections: { problem: 'x' } })
    expect(missing.value.code).toBe('EPIC_DOCUMENT_INCOMPLETE')
    expect(missing.value.details.missing).toContain('goals')
    const blocked = await call(keys.pm, 'acceptance_criterion_add', { epicId: 'AUTH-001', title: 'Late', given: 'g', when: 'w', then: ['t'] })
    expect(blocked.value).toMatchObject({ code: 'EPIC_DOCUMENT_BLOCKED', details: { needs: 'spec_draft' } })
  })

  test('CLOUD-001 AC15: a developer key cannot draft tickets or write documents', async () => {
    expect((await call(keys.dev, 'ticket_draft', { epicId: 'AUTH-001', title: 'x', role: 'backend' })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.pm, 'planning_draft_task', { storyId: 'x', title: 'x', role: 'backend' })).value.code).toBe('PLANNING_NOT_FOUND')
    expect((await call(keys.dev, 'epic_document_draft', { epicId: 'AUTH-001', kind: 'spec', sections: {} })).value.code).toBe('ROLE_NOT_ALLOWED')
  })

  test('the tools are listed for the roles that hold them', async () => {
    const names = async (key: string) => ((await http.mcp(key, 'tools/list')).json.result as { tools: Array<{ name: string }> }).tools.map((tool) => tool.name)
    const devTools = await names(keys.dev)
    for (const tool of ['ticket_read', 'ticket_readiness', 'subtask_add', 'epic_documents_read', 'acceptance_criteria_list']) expect(devTools).toContain(tool)
    expect(devTools).toContain('ticket_draft')
    expect(await names(keys.lead)).toContain('ticket_draft')
    expect(await names(keys.lead)).not.toContain('ticket_approve')
  })

  test('PM & tech lead create, auto-layout, partially update, list, read, and delete flowchart & sequence product flows; dev is read-only', async () => {
    const seq = await call(keys.pm, 'product_flow_save', {
      name: 'Payment Sequence',
      diagramKind: 'sequence',
      sequence: {
        actors: [
          { id: 'buyer', name: 'Buyer' },
          { id: 'api', name: 'API' },
        ],
        steps: [
          { id: 's1', kind: 'note', label: '1. Checkout', fromActorId: 'buyer', toActorId: 'api', style: 'solid' },
          { id: 's2', kind: 'message', label: 'POST /pay', fromActorId: 'buyer', toActorId: 'api', style: 'solid' },
          { id: 's3', kind: 'message', label: '200 Paid', fromActorId: 'api', toActorId: 'buyer', style: 'dashed' },
        ],
      },
    })
    expect(seq.isError).toBe(false)
    expect(seq.value.flow.diagramKind).toBe('sequence')

    const flow = await call(keys.lead, 'product_flow_save', {
      name: 'E2E Journey',
      diagramKind: 'flowchart',
      autoLayout: 'TB',
      nodes: [
        { id: 'n1', kind: 'start', label: 'Open app' },
        { id: 'n2', kind: 'subflow', label: 'Payment', targetFlowId: seq.value.flow.id },
      ],
      edges: [{ id: 'e1', from: 'n1', to: 'n2', label: 'Pay' }],
    })
    expect(flow.isError).toBe(false)
    expect(flow.value.flow.nodes.map((n: Body) => n.y)).toEqual([0, 128])
    expect(flow.value.flow.nodes[1].links.targetFlow).toMatchObject({ id: seq.value.flow.id, diagramKind: 'sequence' })

    // Partial update of name keeps existing nodes/edges intact.
    const renamed = await call(keys.pm, 'product_flow_save', { flowId: flow.value.flow.id, version: 1, name: 'E2E Journey v2' })
    expect(renamed.isError).toBe(false)
    expect(renamed.value.flow.nodes).toHaveLength(2)
    expect(renamed.value.flow.edges).toHaveLength(1)

    const listed = await call(keys.dev, 'product_flows_list')
    expect(listed.isError).toBe(false)
    expect(listed.value.flows.length).toBeGreaterThanOrEqual(2)

    expect((await call(keys.dev, 'product_flow_read', { flowId: flow.value.flow.id })).isError).toBe(false)
    expect((await call(keys.dev, 'product_flow_save', { name: 'Blocked' })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.dev, 'product_flow_delete', { flowId: flow.value.flow.id })).value.code).toBe('ROLE_NOT_ALLOWED')

    const deleted = await call(keys.pm, 'product_flow_delete', { flowId: flow.value.flow.id })
    expect(deleted.isError).toBe(false)
    expect(deleted.value).toEqual({ deleted: true, flowId: flow.value.flow.id })
    expect((await call(keys.lead, 'product_flow_delete', { flowId: seq.value.flow.id })).isError).toBe(false)
  })

  test('PM & tech lead create, assign issues, generate notes, publish, and delete releases; dev is read-only', async () => {
    const bug = await call(keys.pm, 'issue_draft', { type: 'bug', title: 'Fix redirect', priority: 'high' })
    expect(bug.isError).toBe(false)

    const rel1 = await call(keys.pm, 'release_save', { name: 'v1.0.0', targetDate: '2026-12-01' })
    expect(rel1.isError).toBe(false)
    expect(rel1.value.release.status).toBe('planned')
    expect(rel1.value.release.checklist).toHaveLength(3)

    const assigned = await call(keys.lead, 'release_assign_issues', {
      releaseId: rel1.value.release.id,
      addIssueIds: [bug.value.id],
    })
    expect(assigned.isError).toBe(false)
    expect(assigned.value.release.totalIssues).toBe(1)

    const devList = await call(keys.dev, 'releases_list')
    expect(devList.isError).toBe(false)
    expect((await call(keys.dev, 'release_read', { releaseId: rel1.value.release.id })).isError).toBe(false)
    expect((await call(keys.dev, 'release_save', { name: 'v2.0.0' })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.dev, 'release_delete', { releaseId: rel1.value.release.id })).value.code).toBe('ROLE_NOT_ALLOWED')

    const published = await call(keys.pm, 'release_publish', {
      releaseId: rel1.value.release.id,
      incompleteAction: 'unassign',
    })
    expect(published.isError).toBe(false)
    expect(published.value.release.status).toBe('released')
    expect(published.value.release.totalIssues).toBe(0)

    const removed = await call(keys.pm, 'release_delete', { releaseId: rel1.value.release.id })
    expect(removed.isError).toBe(false)
    expect(removed.value).toEqual({ deleted: true, releaseId: rel1.value.release.id })
  })

  test('CLOUD-001 AC18: a key that read an older guide must read the new one before it writes', async () => {
    const stale = await keyOf(pm, 'stale agent')
    await db`UPDATE mcp_keys SET guide_version = '2026-11-18.3' WHERE name = 'stale agent'`
    const refused = await call(stale, 'ticket_update', { ticketId: 'AUTH-001-BE-2', size: 'M' })
    expect(refused.value.code).toBe('MCP_GUIDE_REQUIRED')
    expect(refused.value.guide.version).toBe(GUIDE_VERSION)
    // The refusal carried the guide, which counts as reading it.
    expect((await call(stale, 'ticket_update', { ticketId: 'AUTH-001-BE-2', size: 'M' })).isError).toBe(false)
  })
})
