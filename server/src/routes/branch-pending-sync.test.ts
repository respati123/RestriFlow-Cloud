import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import type { ErrorCode } from '@/lib/errors/codes'
import { AppError } from '@/lib/errors/app-error'
import { createBranch } from '@/services/branches'
import { commitBranchChanges, stageBranchChanges } from '@/services/branch-changes'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp } from '@/testing/http'

const TREE = [{ id: 'users', kind: 'folder', name: 'Users', children: [{ id: 'req-list', kind: 'request', name: 'List users', method: 'GET', url: '{{baseUrl}}/users', body: '' }] }]
const bundle = [
  { action: 'create_folder', parentId: 'users', name: 'Orders', ref: 'orders' },
  { action: 'create_request', parentId: 'orders', request: { name: 'List orders', method: 'GET', url: '{{baseUrl}}/orders', body: '' } },
]

async function expectAppError(promise: Promise<unknown>, code: ErrorCode) {
  const error: unknown = await promise.then(() => undefined, (reason: unknown) => reason)
  expect(error).toBeInstanceOf(AppError)
  expect((error as AppError).code).toBe(code)
}

describe.skipIf(!databaseEnabled)('waiting changes and the desktop app', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
  })

  afterAll(async () => {
    await db.close()
  })

  async function setup(name: string) {
    const owner = await http.signUp(name)
    const made = await http.call('POST', '/api/workspaces', { token: owner.token, body: { name, tree: TREE, variables: { globals: [], environments: [] } } })
    const workspaceId = (made.json.data as { workspace: { id: string } }).workspace.id
    await http.call('POST', `/api/workspaces/${workspaceId}/branches/enable`, { token: owner.token })
    const actor = { id: owner.user.id, email: owner.user.email }
    const branch = (await createBranch(db, workspaceId, actor, { name: 'orders' })) as { id: string }
    const pull = async () => (await http.call('GET', `/api/workspaces/${workspaceId}/branches/${branch.id}/pull?deliver=pending`, { token: owner.token })).json.data as {
      headCommitId: string | null
      tree: unknown[]
      pendingTree: Array<{ name: string; children?: unknown[] }>
      pendingIds: string[]
    }
    const push = (body: Record<string, unknown>) => http.call('POST', `/api/workspaces/${workspaceId}/branches/${branch.id}/push`, { token: owner.token, body })
    return { owner, workspaceId, actor, branch, pull, push }
  }

  test('a desktop pull gets the waiting bundle, and its push commits exactly that bundle', async () => {
    const { actor, workspaceId, branch, pull, push } = await setup('pending-push')
    const { pendingId } = await stageBranchChanges(db, workspaceId, actor, { branchId: branch.id, operations: bundle })

    const pulled = await pull()
    expect(pulled.pendingIds).toEqual([pendingId])
    expect(pulled.tree.map((node) => (node as { name: string }).name)).toEqual(['Users'])
    expect(pulled.pendingTree.map((node) => node.name)).toEqual(['Users'])
    expect(JSON.stringify(pulled.pendingTree)).toContain('List orders')

    await expectAppError(commitBranchChanges(db, workspaceId, actor, { branchId: branch.id }), 'BRANCH_PENDING_ON_DESKTOP')

    const commitId = crypto.randomUUID()
    const pushed = await push({
      commits: [{ id: commitId, parentIds: pulled.headCommitId ? [pulled.headCommitId] : [], message: 'Orders', tree: pulled.pendingTree }],
      absorbPendingIds: [pendingId],
    })
    expect(pushed.status).toBe(201)

    const after = await pull()
    expect(after.pendingIds).toEqual([])
    expect(after.headCommitId).toBe(commitId)
    expect(JSON.stringify(after.tree)).toContain('List orders')
  })

  test('a push that does not name every delivered change is refused, and a change nobody pulled keeps waiting', async () => {
    const { actor, workspaceId, branch, pull, push } = await setup('pending-mismatch')
    const delivered = await stageBranchChanges(db, workspaceId, actor, { branchId: branch.id, operations: bundle })
    const pulled = await pull()
    expect(pulled.pendingIds).toEqual([delivered.pendingId])

    const refused = await push({ commits: [{ id: crypto.randomUUID(), parentIds: [pulled.headCommitId], message: 'x', tree: pulled.pendingTree }], absorbPendingIds: [] })
    expect(refused.status).toBe(409)
    expect((refused.json.code as string) ?? '').toBe('PUSH_PENDING_MISMATCH')

    const later = await stageBranchChanges(db, workspaceId, actor, { branchId: branch.id, operations: [{ action: 'create_folder', parentId: 'users', name: 'Later' }] })
    const plain = await push({ commits: [{ id: crypto.randomUUID(), parentIds: [pulled.headCommitId], message: 'x', tree: pulled.pendingTree }], absorbPendingIds: [delivered.pendingId] })
    expect(plain.status).toBe(201)
    expect((await pull()).pendingIds).toEqual([later.pendingId])
  })
  test('a pull without deliver leaves the waiting changes waiting, so an app that does not know them is not stuck', async () => {
    const { actor, workspaceId, branch, owner } = await setup('pending-plain')
    const waiting = await stageBranchChanges(db, workspaceId, actor, { branchId: branch.id, operations: bundle })

    const plain = (await http.call('GET', `/api/workspaces/${workspaceId}/branches/${branch.id}/pull`, { token: owner.token })).json.data as { pendingIds?: string[] }
    expect(plain.pendingIds).toBeUndefined()

    const delivered = (await http.call('GET', `/api/workspaces/${workspaceId}/branches/${branch.id}/pull?deliver=pending`, { token: owner.token })).json.data as { pendingIds: string[] }
    expect(delivered.pendingIds).toEqual([waiting.pendingId])
  })
})
