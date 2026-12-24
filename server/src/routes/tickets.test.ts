import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { EPIC_DOCUMENT_SECTIONS } from '@/models/epic-document'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

type Body = Record<string, any>

// The HTTP side of tickets. The rules are covered in services/tickets.test.ts.
describe.skipIf(!databaseEnabled)('ticket routes', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let owner: TestAccount
  let base: string

  let dev: TestAccount
  let projectId: string

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    owner = await http.signUp('tk-owner')
    dev = await http.signUp('tk-dev')
    const workspaceId = await http.createWorkspace(owner, 'Tickets')
    await http.inviteAndAccept(owner, workspaceId, dev, 'editor')
    const projects = await http.call('GET', `/api/workspaces/${workspaceId}/projects`, { token: owner.token })
    projectId = (projects.json.data as { projects: Array<{ id: string }> }).projects[0].id
    await db`INSERT INTO project_members (project_id, user_id, discipline) VALUES (${projectId}, ${dev.user.id}, 'backend')`
    base = `/api/workspaces/${workspaceId}/projects/${projectId}`
  })

  afterAll(async () => {
    await db.close()
  })

  const call = (method: string, path: string, body?: unknown) => http.call(method, `${base}${path}`, { token: owner.token, body })
  const data = (response: { json: Record<string, unknown> }) => response.json.data as Body

  test('write a ticket, read its readiness, open it by its code and search for it', async () => {
    const epic = data(await call('POST', '/issues', { type: 'epic', title: 'Sign in', featurePrefix: 'AUTH' })).issue as Body
    const task = data(await call('POST', '/issues', { type: 'task', title: 'Endpoint', parentId: epic.id })).issue as Body

    const saved = await call('PUT', `/issues/${task.key}/ticket`, { role: 'backend', goal: 'Sign in works.', size: 'M', usesApi: false })
    expect(saved.status).toBe(200)
    expect(data(saved).ticket.issue).toMatchObject({ ticketCode: 'AUTH-001-BE-1', points: 3, role: 'backend' })
    expect(data(saved).ticket.readiness.ready).toBe(false)

    const readiness = data(await call('GET', '/issues/AUTH-001-BE-1/readiness')).readiness
    expect(readiness.failing.map((miss: Body) => miss.item)).toContain(3)

    const search = data(await call('GET', '/issues?q=auth-001-be-1'))
    expect((search.issues as Body[]).map((issue) => issue.id)).toEqual([task.id])
  })

  test('a bad field keeps the shared error shape', async () => {
    const epic = data(await call('POST', '/issues', { type: 'epic', title: 'Budgets', featurePrefix: 'BUDG' })).issue as Body
    const task = data(await call('POST', '/issues', { type: 'task', title: 'Budget API', parentId: epic.id })).issue as Body
    const bad = await call('PUT', `/issues/${task.key}/ticket`, { size: 'XL' })
    expect(bad.status).toBe(400)
    expect((await call('PUT', `/issues/${task.key}/ticket`, { requiredTests: [{ case: 'x' }] })).json.code).toBe('ISSUE_INPUT_INVALID')
  })
  test('the tickets of an epic come with readiness, dependencies and the load of each member', async () => {
    const epic = data(await call('POST', '/issues', { type: 'epic', title: 'Payments', featurePrefix: 'PAY' })).issue as Body
    const first = data(await call('POST', '/issues', { type: 'task', title: 'Charge API', parentId: epic.id, assigneeId: owner.user.id })).issue as Body
    const second = data(await call('POST', '/issues', { type: 'task', title: 'Charge screen', parentId: epic.id })).issue as Body
    await call('PUT', `/issues/${first.key}/ticket`, { role: 'backend', size: 'M', usesApi: false })
    await call('PUT', `/issues/${second.key}/ticket`, { role: 'frontend', size: 'S', usesApi: false })
    await call('POST', `/issues/${first.key}/links`, { toId: second.id, kind: 'blocks' })

    const listed = await call('GET', '/issues/PAY-001/tickets')
    expect(listed.status).toBe(200)
    const tickets = data(listed).tickets as Body[]
    expect(tickets.map((ticket) => ticket.issue.ticketCode)).toEqual(['PAY-001-BE-1', 'PAY-001-FE-1'])
    expect(tickets[1].dependsOn).toEqual([first.id])
    expect(tickets[0].readiness.ready).toBe(false)
    expect(data(listed).load).toContainEqual({ userId: owner.user.id, points: 3, count: 1 })

    // A task is not an epic.
    expect((await call('GET', `/issues/${first.key}/tickets`)).json.code).toBe('ISSUE_NOT_FOUND')
  })

  test('tech lead can set and clear readiness override and replace dependencies via HTTP', async () => {
    const epic = data(await call('POST', '/issues', { type: 'epic', title: 'Search', featurePrefix: 'SRCH' })).issue as Body
    const first = data(await call('POST', '/issues', { type: 'task', title: 'Index API', parentId: epic.id })).issue as Body
    const second = data(await call('POST', '/issues', { type: 'task', title: 'Search UI', parentId: epic.id })).issue as Body
    await call('PUT', `/issues/${first.key}/ticket`, { role: 'backend', size: 'S', usesApi: false })
    await call('PUT', `/issues/${second.key}/ticket`, { role: 'frontend', size: 'S', usesApi: false })

    const setDeps = await call('PUT', `/issues/${second.key}/dependencies`, { refs: [first.key] })
    expect(setDeps.status).toBe(200)
    expect(data(setDeps).dependsOn).toEqual([first.id])

    const cycle = await call('PUT', `/issues/${first.key}/dependencies`, { refs: [second.key] })
    expect(cycle.status).toBe(400)

    const emptyReason = await call('POST', `/issues/${first.key}/readiness-override`, { reason: '   ' })
    expect(emptyReason.status).toBe(400)

    const overridden = await call('POST', `/issues/${first.key}/readiness-override`, { reason: 'Start early while contract is finalized' })
    expect(overridden.status).toBe(200)
    expect(data(overridden).ticket.readiness.ready).toBe(false)
    expect(data(overridden).ticket.readiness.startable).toBe(true)
    expect(data(overridden).ticket.readiness.override.reason).toBe('Start early while contract is finalized')

    const cleared = await call('DELETE', `/issues/${first.key}/readiness-override`)
    expect(cleared.status).toBe(200)
    expect(data(cleared).ticket.readiness.startable).toBe(false)
    expect(data(cleared).ticket.readiness.override).toBeNull()
  })

  test('a tech lead approves a ticket, and the engineer names the repo and code areas', async () => {
    const epic = data(await call('POST', '/issues', { type: 'epic', title: 'Login', featurePrefix: 'LOGN' })).issue as Body
    const task = data(await call('POST', '/issues', { type: 'task', title: 'Login API', parentId: epic.id, assigneeId: dev.user.id })).issue as Body
    await call('PUT', `/issues/${task.key}/ticket`, { role: 'backend', size: 'S', usesApi: false })

    expect((await http.call('POST', `${base}/issues/${task.key}/ticket-approval`, { token: dev.token })).status).toBe(403)
    expect((await http.call('POST', `${base}/issues/${task.key}/ticket-approval`)).status).toBe(401)
    const approved = await call('POST', `/issues/${task.key}/ticket-approval`)
    expect(approved.status).toBe(200)
    expect(data(approved).ticket.readiness.failing.map((miss: Body) => miss.item)).not.toContain(11)
    expect((await call('POST', '/issues/LOGN-001-BE-9/ticket-approval')).status).toBe(404)

    const plan = await http.call('PUT', `${base}/issues/${task.key}/ticket-plan`, { token: dev.token, body: { repo: 'backend', codeFollow: 'src/a', codeTouch: 'src/b' } })
    expect(plan.status).toBe(200)
    expect(data(plan).ticket.readiness.startMissing).toEqual([])
    const bad = await http.call('PUT', `${base}/issues/${task.key}/ticket-plan`, { token: dev.token, body: { goal: 'not mine' } })
    expect(bad.status).toBe(400)
    expect(bad.json.details).toBeDefined()
  })

  test('the UI design of an epic: attach after the spec, read, and approve', async () => {
    const epic = data(await call('POST', '/issues', { type: 'epic', title: 'Profile', featurePrefix: 'PROF' })).issue as Body
    await call('POST', `/issues/${epic.id}/publish`)
    const screen = { title: 'Profile screen', url: 'https://stitch.example/s/9', note: 'mobile' }
    expect((await call('POST', '/issues/PROF-001/ui-designs', screen)).json.code).toBe('EPIC_DOCUMENT_BLOCKED')
    const spec = data(await call('POST', '/issues/PROF-001/documents', { kind: 'spec', sections: Object.fromEntries(EPIC_DOCUMENT_SECTIONS.spec.map((name) => [name, `${name} text`])) }))
    await call('POST', '/issues/PROF-001/acceptance-criteria', { title: 'Edits profile', given: 'rina', when: 'she saves', then: ['saved'] })
    expect((await call('POST', `/issues/PROF-001/documents/${spec.document.id}/approve`)).status).toBe(200)

    const attached = await call('POST', '/issues/PROF-001/ui-designs', screen)
    expect(attached.status).toBe(201)
    expect((await call('POST', '/issues/PROF-001/ui-designs', { ...screen, url: 'ftp://x' })).status).toBe(400)
    expect((await http.call('POST', `${base}/issues/PROF-001/ui-designs`, { token: dev.token, body: screen })).status).toBe(403)
    expect((await http.call('POST', `${base}/issues/PROF-001/ui-designs/approval`, { token: dev.token })).status).toBe(403)

    const approved = await call('POST', '/issues/PROF-001/ui-designs/approval')
    expect(approved.status).toBe(200)
    const read = data(await call('GET', '/issues/PROF-001/ui-designs'))
    expect(read.designs.map((design: Body) => design.title)).toEqual(['Profile screen'])
    expect(read.approvedAt).not.toBeNull()
  })
})
