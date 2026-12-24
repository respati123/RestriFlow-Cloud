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

  type Tree = Array<{ id: string; children?: unknown[] }>
  const newCommit = (headId: string | null, tree: unknown[]) => ({ id: crypto.randomUUID(), parentIds: headId ? [headId] : [], message: 'x', tree })

  test('a pushed commit without the delivered change leaves it waiting, even when the push names it', async () => {
    const { actor, workspaceId, branch, pull, push } = await setup('pending-left-out')
    const { pendingId } = await stageBranchChanges(db, workspaceId, actor, { branchId: branch.id, operations: bundle })
    const pulled = await pull()

    const mine = [{ ...(pulled.tree as Tree)[0], name: 'Users mine' }]
    expect((await push({ commits: [newCommit(pulled.headCommitId, mine)], absorbPendingIds: [pendingId] })).status).toBe(201)

    const after = await pull()
    expect(after.pendingIds).toEqual([pendingId])
    expect(JSON.stringify(after.tree)).not.toContain('List orders')
    expect(JSON.stringify(after.pendingTree)).toContain('List orders')
  })

  test('a teammate who did not pull a delivered change can push, and the change keeps waiting', async () => {
    const { actor, workspaceId, branch, pull, push } = await setup('pending-teammate')
    const { pendingId } = await stageBranchChanges(db, workspaceId, actor, { branchId: branch.id, operations: bundle })
    const pulled = await pull()

    const pushed = await push({ commits: [newCommit(pulled.headCommitId, [{ ...(pulled.tree as Tree)[0], name: 'Users theirs' }])] })
    expect(pushed.status).toBe(201)
    expect((await pull()).pendingIds).toEqual([pendingId])
  })

  test('a push that holds a delivered change commits it without naming it, as after an app restart', async () => {
    const { actor, workspaceId, branch, pull, push } = await setup('pending-restart')
    await stageBranchChanges(db, workspaceId, actor, { branchId: branch.id, operations: bundle })
    const pulled = await pull()
    const later = await stageBranchChanges(db, workspaceId, actor, { branchId: branch.id, operations: [{ action: 'create_folder', parentId: 'users', name: 'Later' }] })

    expect((await push({ commits: [newCommit(pulled.headCommitId, pulled.pendingTree)], absorbPendingIds: [] })).status).toBe(201)
    expect((await pull()).pendingIds).toEqual([later.pendingId])
  })

  test('a viewer reads the branch without taking the waiting changes from the people who can push', async () => {
    const { owner, actor, workspaceId, branch } = await setup('pending-viewer')
    await stageBranchChanges(db, workspaceId, actor, { branchId: branch.id, operations: bundle })
    const viewer = await http.signUp('pending-viewer-member')
    await http.inviteAndAccept(owner, workspaceId, viewer, 'viewer')

    const pulled = await http.call('GET', `/api/workspaces/${workspaceId}/branches/${branch.id}/pull?deliver=pending`, { token: viewer.token })
    expect(pulled.status).toBe(200)
    expect((pulled.json.data as { pendingIds?: string[] }).pendingIds).toBeUndefined()
    expect((await commitBranchChanges(db, workspaceId, actor, { branchId: branch.id })).committed).toHaveLength(1)
  })

  test('a waiting change that no longer fits does not stop a pull', async () => {
    const { actor, workspaceId, branch, pull, push } = await setup('pending-unfit')
    const { pendingId } = await stageBranchChanges(db, workspaceId, actor, { branchId: branch.id, operations: bundle })
    const pulled = await pull()
    await push({ commits: [newCommit(pulled.headCommitId, [])] })

    const after = await pull()
    expect(after.pendingIds).toEqual([])
    expect(after.pendingTree).toEqual([])
    expect(pendingId).toBeString()
  })

  describe('listing and rejecting', () => {
    const waitingOf = async (world: Awaited<ReturnType<typeof setup>>, token = world.owner.token) => http.call('GET', `/api/workspaces/${world.workspaceId}/branches/${world.branch.id}/pending`, { token })
    const reject = (world: Awaited<ReturnType<typeof setup>>, id: string, headCommitId: unknown, token: string | undefined = world.owner.token) =>
      http.call('POST', `/api/workspaces/${world.workspaceId}/branches/${world.branch.id}/pending/${id}/reject`, { token, body: { headCommitId } })

    test('the list names what each waiting change does, and a rejected one never comes back', async () => {
      const world = await setup('pending-reject')
      const { pendingId } = await stageBranchChanges(db, world.workspaceId, world.actor, { branchId: world.branch.id, operations: bundle })
      const pulled = await world.pull()

      const listed = (await waitingOf(world)).json.data as { pending: Array<{ id: string; fits: boolean; changes: Array<{ name: string }> }> }
      expect(listed.pending).toEqual([expect.objectContaining({ id: pendingId, fits: true })])
      expect(listed.pending[0].changes.map((change) => change.name)).toEqual(['Orders', 'List orders'])

      const rejected = await reject(world, pendingId, pulled.headCommitId)
      expect(rejected.status).toBe(200)
      const trees = rejected.json.data as { before: unknown; after: unknown }
      expect(JSON.stringify(trees.before)).toContain('List orders')
      expect(JSON.stringify(trees.after)).not.toContain('List orders')

      const after = await world.pull()
      expect(after.pendingIds).toEqual([])
      expect(JSON.stringify(after.pendingTree)).not.toContain('List orders')
      expect((await reject(world, pendingId, pulled.headCommitId)).json.code).toBe('PENDING_CHANGE_NOT_FOUND')
    })

    test('a change that a later one builds on is refused until the later one is rejected', async () => {
      const world = await setup('pending-chain')
      const first = await stageBranchChanges(db, world.workspaceId, world.actor, { branchId: world.branch.id, operations: bundle })
      const orders = first.changes.find((change) => change.name === 'Orders')?.id
      const second = await stageBranchChanges(db, world.workspaceId, world.actor, { branchId: world.branch.id, operations: [{ action: 'rename_folder', folderId: orders, name: 'Sales' }] })
      const { headCommitId } = await world.pull()

      expect((await reject(world, first.pendingId, headCommitId)).json.code).toBe('PENDING_CHANGE_NEEDED')
      expect((await reject(world, second.pendingId, headCommitId)).status).toBe(200)
      expect((await reject(world, first.pendingId, headCommitId)).status).toBe(200)
    })

    test('only a member who can push rejects, from the current head', async () => {
      const world = await setup('pending-reject-access')
      const { pendingId } = await stageBranchChanges(db, world.workspaceId, world.actor, { branchId: world.branch.id, operations: bundle })
      const { headCommitId } = await world.pull()
      const viewer = await http.signUp('pending-reject-viewer')
      await http.inviteAndAccept(world.owner, world.workspaceId, viewer, 'viewer')
      const stranger = await http.signUp('pending-reject-stranger')

      expect((await waitingOf(world, viewer.token)).status).toBe(200)
      expect((await reject(world, pendingId, headCommitId, viewer.token)).status).toBe(403)
      expect((await reject(world, pendingId, headCommitId, stranger.token)).status).toBe(404)
      expect((await waitingOf(world, stranger.token)).status).toBe(404)
      expect((await reject(world, pendingId, 'older-head')).json.code).toBe('SYNC_REMOTE_ADVANCED')
      expect((await reject(world, pendingId, 5)).status).toBe(400)
      expect((await world.pull()).pendingIds).toEqual([pendingId])
    })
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
