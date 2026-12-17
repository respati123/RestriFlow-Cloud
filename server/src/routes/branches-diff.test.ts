import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { createBranch } from '@/services/branches'
import { applyBranchChanges } from '@/testing/branch-changes'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp } from '@/testing/http'

const TREE = [{ id: 'users', kind: 'folder', name: 'Users', children: [{ id: 'req-list', kind: 'request', name: 'List users', method: 'GET', url: '{{baseUrl}}/users', body: '' }] }]

describe.skipIf(!databaseEnabled)('the diff of a branch against main', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
  })

  afterAll(async () => {
    await db.close()
  })

  test('a member who can read the workspace sees what a branch changes, and a stranger gets 404', async () => {
    const owner = await http.signUp('diff-owner')
    const made = await http.call('POST', '/api/workspaces', { token: owner.token, body: { name: 'Diff docs', tree: TREE, variables: { globals: [], environments: [] } } })
    const workspaceId = (made.json.data as { workspace: { id: string } }).workspace.id
    await http.call('POST', `/api/workspaces/${workspaceId}/branches/enable`, { token: owner.token })
    const branch = (await createBranch(db, workspaceId, { id: owner.user.id, email: owner.user.email }, { name: 'login' })) as { id: string }
    await applyBranchChanges(db, workspaceId, { id: owner.user.id, email: owner.user.email }, {
      branchId: branch.id,
      operations: [{ action: 'create_request', parentId: 'users', request: { name: 'Login', method: 'POST', url: '{{baseUrl}}/login', body: '' } }],
    })
    const stranger = await http.signUp('diff-stranger')

    const diff = await http.call('GET', `/api/workspaces/${workspaceId}/branches/${branch.id}/diff`, { token: owner.token })
    const refused = await http.call('GET', `/api/workspaces/${workspaceId}/branches/${branch.id}/diff`, { token: stranger.token })

    expect(diff.status).toBe(200)
    expect((diff.json.data as { changes: Array<{ name: string; status: string }> }).changes).toEqual([expect.objectContaining({ name: 'Login', status: 'added' })])
    expect(refused.status).toBe(404)
  })
})
