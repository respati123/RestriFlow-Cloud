import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import type { TreeNode } from '@/models/workspace'
import { findHeadSnapshot } from '@/repositories/stories.repository'
import { applyBranchChanges } from '@/testing/branch-changes'
import { applyBranchMerge, previewBranchMerge } from '@/services/branch-merge'
import { createBranch } from '@/services/branches'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { enabledWorkspace, folder, request } from '@/testing/api-docs'

// Contract links and product flows read the API docs through findHeadSnapshot. With branches on, it must
// show what is on main and nothing that is still on a branch.
function requestNames(tree: TreeNode[]): string[] {
  return tree.flatMap((node) => (node.kind === 'folder' ? requestNames(node.children) : [node.name]))
}

describe.skipIf(!databaseEnabled)('the API docs head that story links read', () => {
  let db: SQL

  beforeAll(async () => {
    db = await openTestDatabase()
  })

  afterAll(async () => {
    await db.close()
  })

  test('a request is linkable only after its branch is merged into main', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db, [folder('users', 'Users', [request('r1', 'Users list')])])
    const branch = await createBranch(db, workspaceId, owner, { name: 'login' })
    await applyBranchChanges(db, workspaceId, owner, {
      branchId: branch.id,
      operations: [{ action: 'create_request', parentId: 'users', request: { name: 'Login', method: 'POST', url: '{{baseUrl}}/login', body: '' } }],
    })

    const before = requestNames(((await findHeadSnapshot(db, workspaceId)) as { tree: TreeNode[] }).tree)
    expect(before).toEqual(['Users list'])

    const preview = await previewBranchMerge(db, workspaceId, owner, branch.id)
    await applyBranchMerge(db, workspaceId, owner, {
      branchId: branch.id,
      mainHeadCommitId: preview.mainHeadCommitId,
      branchHeadCommitId: preview.branchHeadCommitId,
    })

    const after = requestNames(((await findHeadSnapshot(db, workspaceId)) as { tree: TreeNode[] }).tree)
    expect(after.sort()).toEqual(['Login', 'Users list'])
  })
})
