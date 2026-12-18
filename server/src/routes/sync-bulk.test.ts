import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp } from '@/testing/http'

const ENDPOINTS = 400
const FOLDERS = 20
// nginx lets 100 MB through on /api/ (cloud/web-new-2/docker/nginx.conf). A push that is bigger never reaches the API.
const NGINX_BODY_LIMIT = 100 * 1024 * 1024

type Shape = { docChars: number; listSize: number; valueChars: number; bodyChars: number }
// The largest endpoint validateTree accepts for the counts (100 per list) and the documentation (100,000 characters).
// List values are 100 characters, not the 65,536 the validator allows: 400 endpoints at that size would be gigabytes.
const LARGEST: Shape = { docChars: 100_000, listSize: 100, valueChars: 100, bodyChars: 20_000 }
const TYPICAL: Shape = { docChars: 2_000, listSize: 5, valueChars: 40, bodyChars: 1_000 }

function field(prefix: string, i: number, valueChars: number) {
  return { id: `${prefix}-${i}`, name: `${prefix}-${i}`, value: 'v'.repeat(valueChars), enabled: true, description: 'd'.repeat(valueChars) }
}

function tree(shape: Shape, edited = false) {
  return Array.from({ length: FOLDERS }, (_, f) => ({
    id: `folder-${f}`,
    kind: 'folder',
    name: `Resource ${f}`,
    children: Array.from({ length: ENDPOINTS / FOLDERS }, (_, i) => {
      const n = f * (ENDPOINTS / FOLDERS) + i
      return {
        id: `req-${n}`,
        kind: 'request',
        name: edited && n === 0 ? 'Renamed endpoint' : `Endpoint ${n}`,
        method: ['GET', 'POST', 'PUT', 'DELETE'][n % 4],
        url: `{{baseUrl}}/api/v1/resource-${f}/items/${n}`,
        body: 'b'.repeat(shape.bodyChars),
        bodyMode: 'json',
        documentation: 'd'.repeat(shape.docChars),
        deprecated: true,
        deprecationReason: 'r'.repeat(4096),
        auth: { type: 'bearer', token: '{{token}}' },
        headers: Array.from({ length: shape.listSize }, (_, k) => field('h', k, shape.valueChars)),
        params: Array.from({ length: shape.listSize }, (_, k) => field('p', k, shape.valueChars)),
        bodyFields: Array.from({ length: shape.listSize }, (_, k) => ({ id: `f-${k}`, name: `f-${k}`, value: 'v'.repeat(shape.valueChars), enabled: true, type: 'text' })),
      }
    }),
  }))
}

function countRequests(nodes: unknown[]): number {
  return nodes.reduce<number>((sum, node) => {
    const item = node as { kind: string; children?: unknown[] }
    return sum + (item.kind === 'folder' ? countRequests(item.children ?? []) : 1)
  }, 0)
}

const variables = { globals: [], environments: [] }

describe.skipIf(!databaseEnabled)('pushing 400 endpoints', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
  })

  afterAll(async () => {
    await db.close()
  })

  async function freshWorkspace(label: string) {
    const owner = await http.signUp(label)
    const workspaceId = await http.createWorkspace(owner, label)
    // A new workspace already has its first commit, so a push has to build on it.
    const pulled = await http.call('GET', `/api/workspaces/${workspaceId}/sync/pull`, { token: owner.token })
    return { owner, workspaceId, headId: (pulled.json.data as { workspace: { headCommitId: string } }).workspace.headCommitId }
  }

  test('400 endpoints at the largest size the validator allows are saved and pulled back', async () => {
    const { owner, workspaceId, headId } = await freshWorkspace('bulk-largest')
    const commit = { id: randomUUID(), parentIds: [headId], message: 'push 400 largest', tree: tree(LARGEST), variables }
    const bytes = JSON.stringify({ commits: [commit] }).length
    console.info(`largest push body: ${(bytes / 1048576).toFixed(1)} MB`)
    expect(bytes).toBeLessThan(NGINX_BODY_LIMIT)

    const start = performance.now()
    const pushed = await http.call('POST', `/api/workspaces/${workspaceId}/sync/push`, { token: owner.token, body: { commits: [commit] } })
    console.info(`largest push took ${(performance.now() - start).toFixed(0)} ms`)

    expect(pushed.status).toBe(201)
    expect((pushed.json.data as { headCommitId: string }).headCommitId).toBe(commit.id)

    const pulled = await http.call('GET', `/api/workspaces/${workspaceId}/sync/pull`, { token: owner.token })
    const workspace = (pulled.json.data as { workspace: { headCommitId: string; tree: unknown[] } }).workspace
    expect(workspace.headCommitId).toBe(commit.id)
    expect(countRequests(workspace.tree)).toBe(ENDPOINTS)
  }, 180_000)

  test('five commits that each hold all 400 endpoints go through in one push', async () => {
    const { owner, workspaceId, headId } = await freshWorkspace('bulk-commits')
    const commits: { id: string; parentIds: string[]; message: string; tree: unknown; variables: unknown }[] = []
    for (let i = 0; i < 5; i++) commits.push({ id: randomUUID(), parentIds: [i ? commits[i - 1].id : headId], message: `commit ${i}`, tree: tree(TYPICAL, i % 2 === 1), variables })

    const pushed = await http.call('POST', `/api/workspaces/${workspaceId}/sync/push`, { token: owner.token, body: { commits } })

    expect(pushed.status).toBe(201)
    expect((pushed.json.data as { headCommitId: string }).headCommitId).toBe(commits[4].id)
    const history = await http.call('GET', `/api/workspaces/${workspaceId}/sync/history?limit=50`, { token: owner.token })
    expect((history.json.data as { commits: unknown[] }).commits).toHaveLength(6) // the five pushed plus the first commit of the workspace
  }, 120_000)

  test('a second push that renames one endpoint saves a new head', async () => {
    const { owner, workspaceId, headId } = await freshWorkspace('bulk-second')
    const first = { id: randomUUID(), parentIds: [headId], message: 'first', tree: tree(TYPICAL), variables }
    await http.call('POST', `/api/workspaces/${workspaceId}/sync/push`, { token: owner.token, body: { commits: [first] } })
    const second = { id: randomUUID(), parentIds: [first.id], message: 'second', tree: tree(TYPICAL, true), variables }

    const pushed = await http.call('POST', `/api/workspaces/${workspaceId}/sync/push`, { token: owner.token, body: { commits: [second] } })

    expect(pushed.status).toBe(201)
    expect((pushed.json.data as { headCommitId: string }).headCommitId).toBe(second.id)
  }, 120_000)

  test('one endpoint over the documentation limit refuses the whole push and saves nothing', async () => {
    const { owner, workspaceId, headId } = await freshWorkspace('bulk-invalid')
    const bad = tree(TYPICAL)
    ;(bad[19].children[19] as { documentation: string }).documentation = 'd'.repeat(100_001)

    const pushed = await http.call('POST', `/api/workspaces/${workspaceId}/sync/push`, { token: owner.token, body: { commits: [{ id: randomUUID(), parentIds: [headId], message: 'bad', tree: bad, variables }] } })

    expect(pushed.status).toBe(400)
    expect(pushed.json.code).toBe('PUSH_COMMIT_INVALID')
    const pulled = await http.call('GET', `/api/workspaces/${workspaceId}/sync/pull`, { token: owner.token })
    expect((pulled.json.data as { workspace: { headCommitId: string } }).workspace.headCommitId).toBe(headId)
  }, 60_000)

  test('more than 100 commits in one push are refused', async () => {
    const { owner, workspaceId } = await freshWorkspace('bulk-count')
    const commits = Array.from({ length: 101 }, () => ({ id: randomUUID(), parentIds: [], message: 'x', tree: [], variables }))

    const pushed = await http.call('POST', `/api/workspaces/${workspaceId}/sync/push`, { token: owner.token, body: { commits } })

    expect(pushed.status).toBe(400)
    expect(pushed.json.code).toBe('PUSH_COMMITS_COUNT_INVALID')
  })
})
