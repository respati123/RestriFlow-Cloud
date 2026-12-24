import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

type Body = Record<string, any>

describe.skipIf(!databaseEnabled)('product flow routes', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let owner: TestAccount
  let base: string

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    owner = await http.signUp('pf-owner')
    const workspaceId = await http.createWorkspace(owner, 'Flows')
    const projects = await http.call('GET', `/api/workspaces/${workspaceId}/projects`, { token: owner.token })
    const projectId = (projects.json.data as { projects: Array<{ id: string }> }).projects[0].id
    base = `/api/workspaces/${workspaceId}/projects/${projectId}`
  })

  afterAll(async () => {
    await db.close()
  })

  const call = (method: string, path: string, body?: unknown) => http.call(method, `${base}${path}`, { token: owner.token, body })
  const data = (response: { json: Record<string, unknown> }) => response.json.data as Body

  test('create, resolve links (including missing), enforce optimistic concurrency, and delete', async () => {
    const epic = data(await call('POST', '/issues', { type: 'epic', title: 'Checkout', featurePrefix: 'CHK' })).issue as Body

    const created = await call('POST', '/product-flows', {
      name: 'Checkout E2E',
      description: 'Cart to order confirmation',
      nodes: [
        { id: 'n1', kind: 'start', label: 'Cart', x: 0, y: 0, epicId: epic.id },
        { id: 'n2', kind: 'api', label: 'Create order', x: 260, y: 0, requestId: 'non-existent-req' },
      ],
      edges: [{ id: 'e1', from: 'n1', to: 'n2', label: 'Pay' }],
    })
    expect(created.status).toBe(201)
    const flow = data(created).flow as Body
    expect(flow.version).toBe(1)
    expect(flow.nodes[0].links.epic).toMatchObject({ id: epic.id, featureCode: 'CHK-001', title: 'Checkout' })
    expect(flow.nodes[1].links.request).toEqual({ id: 'non-existent-req', missing: true })
    expect(flow.mermaid).toContain('flowchart LR')

    const updated = await call('PATCH', `/product-flows/${flow.id}`, {
      version: 1,
      name: 'Checkout E2E v2',
      nodes: flow.nodes,
      edges: flow.edges,
    })
    expect(updated.status).toBe(200)
    expect(data(updated).flow.version).toBe(2)

    const stale = await call('PATCH', `/product-flows/${flow.id}`, {
      version: 1,
      nodes: flow.nodes,
      edges: flow.edges,
    })
    expect(stale.status).toBe(409)

    const removed = await call('DELETE', `/product-flows/${flow.id}`)
    expect(removed.status).toBe(204)
  })

  test('a ticket lists the flows that point at it or at its epic', async () => {
    const epic = data(await call('POST', '/issues', { type: 'epic', title: 'Sign in', featurePrefix: 'SGN' })).issue as Body
    const ticket = data(await call('POST', '/issues', { type: 'task', title: 'Session endpoint', parentId: epic.id })).issue as Body
    const flow = data(await call('POST', '/product-flows', { name: 'Sign in flow', nodes: [{ id: 'n1', kind: 'start', label: 'Open', x: 0, y: 0, epicId: epic.id }], edges: [] })).flow as Body
    await call('POST', '/product-flows', { name: 'Unrelated', nodes: [{ id: 'n1', kind: 'start', label: 'Else', x: 0, y: 0 }], edges: [] })

    const listed = await call('GET', `/issues/${ticket.key}/flows`)
    expect(listed.status).toBe(200)
    expect(data(listed).flows).toEqual([{ id: flow.id, name: 'Sign in flow', version: 1 }])
    expect((await call('GET', `/issues/${epic.key}/flows`)).status).toBe(400)
  })
})
