import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { createBranch } from '@/services/branches'
import { applyBranchChanges } from '@/testing/branch-changes'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp } from '@/testing/http'

const TREE = [{ id: 'users', kind: 'folder', name: 'Users', children: [{ id: 'req-list', kind: 'request', name: 'List users', method: 'GET', url: '{{baseUrl}}/users', body: '' }] }]

describe.skipIf(!databaseEnabled)('merging a branch from the app', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
  })

  afterAll(async () => {
    await db.close()
  })

  test('the owner previews and applies a merge, and a stranger gets 404', async () => {
    const owner = await http.signUp('merge-owner')
    const made = await http.call('POST', '/api/workspaces', { token: owner.token, body: { name: 'Merge docs', tree: TREE, variables: { globals: [], environments: [] } } })
    const workspaceId = (made.json.data as { workspace: { id: string } }).workspace.id
    await http.call('POST', `/api/workspaces/${workspaceId}/branches/enable`, { token: owner.token })
    const actor = { id: owner.user.id, email: owner.user.email }
    const branch = (await createBranch(db, workspaceId, actor, { name: 'login' })) as { id: string }
    await applyBranchChanges(db, workspaceId, actor, {
      branchId: branch.id,
      operations: [{ action: 'create_request', parentId: 'users', request: { name: 'Login', method: 'POST', url: '{{baseUrl}}/login', body: '' } }],
    })
    const stranger = await http.signUp('merge-stranger')
    const base = `/api/workspaces/${workspaceId}/branches/${branch.id}/merge`

    const preview = await http.call('GET', base, { token: owner.token })
    const refused = await http.call('GET', base, { token: stranger.token })
    expect(preview.status).toBe(200)
    expect(refused.status).toBe(404)
    const heads = preview.json.data as { mainHeadCommitId: string | null; branchHeadCommitId: string | null; canMerge: boolean }
    expect(heads.canMerge).toBe(true)

    const applied = await http.call('POST', base, {
      token: owner.token,
      body: { mainHeadCommitId: heads.mainHeadCommitId, branchHeadCommitId: heads.branchHeadCommitId },
    })
    expect(applied.status).toBe(200)
    expect((applied.json.data as { headCommitId: string }).headCommitId).toEqual(expect.any(String))
  })

  test('a merge from heads that have moved on is refused with the current heads', async () => {
    const owner = await http.signUp('merge-stale')
    const made = await http.call('POST', '/api/workspaces', { token: owner.token, body: { name: 'Stale docs', tree: TREE, variables: { globals: [], environments: [] } } })
    const workspaceId = (made.json.data as { workspace: { id: string } }).workspace.id
    await http.call('POST', `/api/workspaces/${workspaceId}/branches/enable`, { token: owner.token })
    const branch = (await createBranch(db, workspaceId, { id: owner.user.id, email: owner.user.email }, { name: 'stale' })) as { id: string }
    const base = `/api/workspaces/${workspaceId}/branches/${branch.id}/merge`
    const refused = await http.call('POST', base, { token: owner.token, body: { mainHeadCommitId: 'not-the-head', branchHeadCommitId: null } })
    expect(refused.status).toBe(409)
  })
})
