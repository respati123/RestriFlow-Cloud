import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { countBranches, listBranches } from '@/repositories/branches.repository'
import { insertCommit } from '@/repositories/commits.repository'
import { databaseEnabled, openScratchDatabase, seedUser, seedWorkspace, type ScratchDatabase } from '@/testing/database'

// Per-collection branches (0003-0050) are real data in the cloud database. The migration that adds workspace branches
// must keep them and their commits, and workspace branch lookups must not see them.
describe.skipIf(!databaseEnabled)('the migration that adds workspace branches', () => {
  let scratch: ScratchDatabase

  beforeAll(async () => {
    scratch = await openScratchDatabase()
  })

  afterAll(async () => {
    await scratch.drop()
  })

  test('per-collection branches and their commits survive, and workspace branch lookups do not see them', async () => {
    await scratch.migrate(50)
    const db = scratch.db
    const user = await seedUser(db)
    const { workspaceId, commitId } = await seedWorkspace(db, user.id)
    const legacyId = randomUUID()
    await db`INSERT INTO collection_branches (id, workspace_id, collection_key, name, head_commit_id, created_by) VALUES (${legacyId}, ${workspaceId}, 'users', 'login', ${commitId}, ${user.id})`
    await insertCommit(db, { id: randomUUID(), workspaceId, authorId: user.id, parentIds: [commitId], message: 'Login', snapshot: { tree: [] }, branchId: legacyId })

    await scratch.migrate()

    const [branch] = await db`SELECT collection_key AS "collectionKey" FROM collection_branches WHERE id = ${legacyId}`
    expect(branch).toEqual({ collectionKey: 'users' })
    const [{ total }] = await db`SELECT COUNT(*)::int AS total FROM commits WHERE branch_id = ${legacyId}`
    expect(total).toBe(1)
    expect(await countBranches(db, workspaceId)).toBe(0)
    expect(await listBranches(db, workspaceId)).toEqual([])
  })
})
