import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { listBranches } from '@/repositories/branches.repository'
import { applyBranchChanges } from '@/testing/branch-changes'
import { createBranch } from '@/services/branches'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { enabledWorkspace, folder, request } from '@/testing/api-docs'

// Branches made before migration 0049 have no base. The backfill in 0050 gives them the head they were made from.
const backfill = await Bun.file(new URL('../../migrations/0050_branch_base_backfill.sql', import.meta.url)).text()

describe.skipIf(!databaseEnabled)('the base of branches made before the base column', () => {
  let db: SQL

  beforeAll(async () => {
    db = await openTestDatabase()
  })

  afterAll(async () => {
    await db.close()
  })

  test('a branch with commits gets the head it was made from, and a branch without commits gets its own head', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db, [folder('users', 'Users', [request('r1', 'Users list')])])
    const main = (await listBranches(db, workspaceId)).find((item) => item.name === 'main')
    if (!main?.headCommitId) throw new Error('main has no head')
    const withCommit = await createBranch(db, workspaceId, owner, { name: 'login' })
    await applyBranchChanges(db, workspaceId, owner, {
      branchId: withCommit.id,
      operations: [{ action: 'create_request', parentId: 'users', request: { name: 'Login', method: 'POST', url: '{{baseUrl}}/login', body: '' } }],
    })
    const empty = await createBranch(db, workspaceId, owner, { name: 'copy' })
    await db`UPDATE collection_branches SET base_commit_id = NULL WHERE workspace_id = ${workspaceId}`

    await db.unsafe(backfill)

    const bases = new Map((await listBranches(db, workspaceId)).map((item) => [item.id, item.baseCommitId]))
    expect(bases.get(withCommit.id)).toBe(main.headCommitId)
    expect(bases.get(empty.id)).toBe(empty.headCommitId)
  })
})
