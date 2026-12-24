import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import type { ErrorCode } from '@/lib/errors/codes'
import { AppError } from '@/lib/errors/app-error'
import type { TreeNode } from '@/models/workspace'
import { findBranch, listBranches } from '@/repositories/branches.repository'
import { findHeadSnapshot } from '@/repositories/stories.repository'
import { applyBranchChanges } from '@/testing/branch-changes'
import { applyBranchMerge, branchDiff, previewBranchMerge } from '@/services/branch-merge'
import { createBranch } from '@/services/branches'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { enabledWorkspace, folder, request } from '@/testing/api-docs'

async function expectAppError(promise: Promise<unknown>, code: ErrorCode) {
  const error: unknown = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(AppError)
  expect((error as AppError).code).toBe(code)
}

const mainOf = async (db: SQL, workspaceId: string) => {
  const main = (await listBranches(db, workspaceId)).find((item) => item.name === 'main')
  if (!main) throw new Error('no main branch')
  return main
}

const usersWith = (children: TreeNode[]) => [folder('users', 'Users', children), folder('orders', 'Orders')]

describe.skipIf(!databaseEnabled)('merging a branch into main', () => {
  let db: SQL

  beforeAll(async () => {
    db = await openTestDatabase()
  })

  afterAll(async () => {
    await db.close()
  })

  test('changes on different requests merge without a conflict, and the branch is closed afterwards', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db, usersWith([request('r1', 'Users list')]))
    const branch = await createBranch(db, workspaceId, owner, { name: 'login' })
    const main = await mainOf(db, workspaceId)
    await applyBranchChanges(db, workspaceId, owner, {
      branchId: branch.id,
      operations: [{ action: 'create_request', parentId: 'users', request: { name: 'Login', method: 'POST', url: '{{baseUrl}}/login', body: '' } }],
    })
    await applyBranchChanges(db, workspaceId, owner, { branchId: main.id, operations: [{ action: 'rename_folder', folderId: 'users', name: 'People' }] })

    const preview = await previewBranchMerge(db, workspaceId, owner, branch.id)
    expect(preview.canMerge).toBe(true)
    expect(preview.conflicts).toEqual([])

    const merged = await applyBranchMerge(db, workspaceId, owner, {
      branchId: branch.id,
      mainHeadCommitId: preview.mainHeadCommitId,
      branchHeadCommitId: preview.branchHeadCommitId,
    })

    const onMain = await findBranch(db, workspaceId, main.id)
    expect(onMain?.headCommitId).toBe(merged.headCommitId)
    const after = await findHeadSnapshot(db, workspaceId)
    const users = (after as { tree: TreeNode[] }).tree.find((node) => node.id === 'users')
    expect(users).toMatchObject({ name: 'People', children: expect.arrayContaining([expect.objectContaining({ name: 'Users list' }), expect.objectContaining({ name: 'Login' })]) })
    expect((await findBranch(db, workspaceId, branch.id))?.mergedAt).not.toBeNull()
    await expectAppError(previewBranchMerge(db, workspaceId, owner, branch.id), 'BRANCH_CLOSED')
  })

  test('a request changed on both sides goes to the newer change, so the merge needs no choice', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db, usersWith([request('r1', 'Users list')]))
    const branch = await createBranch(db, workspaceId, owner, { name: 'rename' })
    const main = await mainOf(db, workspaceId)
    await applyBranchChanges(db, workspaceId, owner, { branchId: branch.id, operations: [{ action: 'update_request', requestId: 'r1', patch: { name: 'Branch name' } }] })
    await applyBranchChanges(db, workspaceId, owner, { branchId: main.id, operations: [{ action: 'update_request', requestId: 'r1', patch: { name: 'Main name' } }] })
    const preview = await previewBranchMerge(db, workspaceId, owner, branch.id)
    expect(preview.canMerge).toBe(true)
    // Main changed after the branch did, so main is the newer side.
    expect(preview.conflicts).toEqual([expect.objectContaining({ id: 'r1', winner: 'remote', branch: expect.objectContaining({ name: 'Branch name' }), main: expect.objectContaining({ name: 'Main name' }) })])

    await applyBranchMerge(db, workspaceId, owner, { branchId: branch.id, mainHeadCommitId: preview.mainHeadCommitId, branchHeadCommitId: preview.branchHeadCommitId })
    const after = (await findHeadSnapshot(db, workspaceId)) as { tree: TreeNode[] }
    const users = after.tree.find((node) => node.id === 'users')
    expect(users).toMatchObject({ children: [expect.objectContaining({ id: 'r1', name: 'Main name' })] })
  })

  test('folders moved into each other on the branch and on main both survive the merge', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db, usersWith([request('r1', 'Users list')]))
    const branch = await createBranch(db, workspaceId, owner, { name: 'nest' })
    const main = await mainOf(db, workspaceId)
    await applyBranchChanges(db, workspaceId, owner, { branchId: branch.id, operations: [{ action: 'move_node', nodeId: 'users', parentId: 'orders' }] })
    await applyBranchChanges(db, workspaceId, owner, { branchId: main.id, operations: [{ action: 'move_node', nodeId: 'orders', parentId: 'users' }] })
    const preview = await previewBranchMerge(db, workspaceId, owner, branch.id)

    await applyBranchMerge(db, workspaceId, owner, { branchId: branch.id, mainHeadCommitId: preview.mainHeadCommitId, branchHeadCommitId: preview.branchHeadCommitId })

    const after = (await findHeadSnapshot(db, workspaceId)) as { tree: TreeNode[] }
    expect(after.tree).toMatchObject([{ id: 'orders', children: [{ id: 'users', children: [{ id: 'r1' }] }] }])
  })

  test('a new order made on a branch reaches main', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db, usersWith([request('r1', 'One'), request('r2', 'Two'), request('r3', 'Three')]))
    const branch = await createBranch(db, workspaceId, owner, { name: 'order' })
    await applyBranchChanges(db, workspaceId, owner, { branchId: branch.id, operations: [{ action: 'move_node', nodeId: 'r3', parentId: 'users', index: 0 }] })
    const preview = await previewBranchMerge(db, workspaceId, owner, branch.id)

    await applyBranchMerge(db, workspaceId, owner, { branchId: branch.id, mainHeadCommitId: preview.mainHeadCommitId, branchHeadCommitId: preview.branchHeadCommitId })

    const after = (await findHeadSnapshot(db, workspaceId)) as { tree: TreeNode[] }
    expect(after.tree[0]).toMatchObject({ id: 'users', children: [{ id: 'r3' }, { id: 'r1' }, { id: 'r2' }] })
  })

  test('a merge made from heads that have moved on is refused', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db, usersWith([]))
    const branch = await createBranch(db, workspaceId, owner, { name: 'add' })
    const main = await mainOf(db, workspaceId)
    await applyBranchChanges(db, workspaceId, owner, { branchId: branch.id, operations: [{ action: 'create_folder', parentId: 'users', name: 'New' }] })
    const preview = await previewBranchMerge(db, workspaceId, owner, branch.id)
    await applyBranchChanges(db, workspaceId, owner, { branchId: main.id, operations: [{ action: 'create_folder', parentId: 'users', name: 'Meanwhile' }] })

    await expectAppError(
      applyBranchMerge(db, workspaceId, owner, { branchId: branch.id, mainHeadCommitId: preview.mainHeadCommitId, branchHeadCommitId: preview.branchHeadCommitId }),
      'SYNC_REMOTE_ADVANCED',
    )
  })

  test('a request added on a branch inside a folder that main deleted would be lost, so the merge is refused', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db, usersWith([folder('auth', 'Auth', [request('r1', 'Old')])]))
    const branch = await createBranch(db, workspaceId, owner, { name: 'deep' })
    const main = await mainOf(db, workspaceId)
    await applyBranchChanges(db, workspaceId, owner, {
      branchId: branch.id,
      operations: [{ action: 'create_request', parentId: 'auth', request: { name: 'Refresh', method: 'POST', url: '/refresh', body: '' } }],
    })
    await applyBranchChanges(db, workspaceId, owner, { branchId: main.id, operations: [{ action: 'delete_node', nodeId: 'auth' }] })

    await expectAppError(previewBranchMerge(db, workspaceId, owner, branch.id), 'BRANCH_MERGE_INVALID')
  })

  test('a new top-level folder made on a branch merges into main as it is', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const branch = await createBranch(db, workspaceId, owner, { name: 'billing' })
    await applyBranchChanges(db, workspaceId, owner, { branchId: branch.id, operations: [{ action: 'create_folder', parentId: null, name: 'Billing' }] })
    const preview = await previewBranchMerge(db, workspaceId, owner, branch.id)
    expect(preview.changes).toEqual([expect.objectContaining({ name: 'Billing', status: 'added' })])

    await applyBranchMerge(db, workspaceId, owner, {
      branchId: branch.id,
      mainHeadCommitId: preview.mainHeadCommitId,
      branchHeadCommitId: preview.branchHeadCommitId,
    })

    const after = (await findHeadSnapshot(db, workspaceId)) as { tree: TreeNode[] }
    expect(after.tree.map((node) => node.name)).toEqual(['Users', 'Orders', 'Billing'])
  })

  test('the branch diff lists what the branch changes against main', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db, usersWith([request('r1', 'Users list')]))
    const branch = await createBranch(db, workspaceId, owner, { name: 'diff' })
    await applyBranchChanges(db, workspaceId, owner, { branchId: branch.id, operations: [{ action: 'deprecate_request', requestId: 'r1', deprecated: true, reason: 'Use v2' }] })

    const diff = await branchDiff(db, workspaceId, owner, branch.id)

    expect(diff.changes).toEqual([expect.objectContaining({ id: 'r1', status: 'modified' })])
  })
})
