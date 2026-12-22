import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

const TREE = [
  { id: 'users', kind: 'folder', name: 'Users', children: [{ id: 'req-list', kind: 'request', name: 'List users', method: 'GET', url: '{{baseUrl}}/users', body: '', headers: [{ id: 'h-auth', name: 'Authorization', value: 'Bearer eyJstoredtoken', enabled: true }] }] },
  { id: 'orders', kind: 'folder', name: 'Orders', children: [] },
]

type ToolResult = { content: Array<{ text: string }>; isError: boolean }

describe.skipIf(!databaseEnabled)('API docs branches through MCP', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
  })

  afterAll(async () => {
    await db.close()
  })

  async function keyFor(account: TestAccount) {
    const created = await http.call('POST', '/api/me/mcp-keys', { token: account.token, body: { name: 'Laptop', validDays: 30 } })
    const { secret } = created.json.data as { secret: string }
    await http.mcp(secret, 'tools/call', { name: 'planning_guide', arguments: {} })
    return secret
  }

  // A workspace with two collections, an owner, and an editor with the backend discipline.
  async function workspace(label: string, tree: unknown = TREE) {
    const owner = await http.signUp(`${label}-owner`)
    const made = await http.call('POST', '/api/workspaces', { token: owner.token, body: { name: `${label} docs`, tree, variables: { globals: [], environments: [] } } })
    const workspaceId = (made.json.data as { workspace: { id: string } }).workspace.id
    const backend = await http.signUp(`${label}-backend`)
    await http.inviteAndAccept(owner, workspaceId, backend, 'editor')
    const projects = await http.call('GET', `/api/workspaces/${workspaceId}/projects`, { token: owner.token })
    const projectId = (projects.json.data as { projects: Array<{ id: string }> }).projects[0].id
    await http.call('POST', `/api/workspaces/${workspaceId}/projects/${projectId}/members`, { token: owner.token, body: { userId: backend.user.id, disciplines: ['backend'] } })
    return { owner, backend, workspaceId, ownerSecret: await keyFor(owner), backendSecret: await keyFor(backend) }
  }

  function tool(secret: string, name: string, args: Record<string, unknown> = {}) {
    return http.mcp(secret, 'tools/call', { name, arguments: args })
  }

  function result(response: { json: Record<string, unknown> }) {
    const value = response.json.result as ToolResult
    return { isError: value.isError, value: JSON.parse(value.content[0].text) as Record<string, unknown> }
  }

  test('turning branches on needs the owner and an explicit confirm', async () => {
    const { workspaceId, ownerSecret, backendSecret } = await workspace('enable')

    expect(result(await tool(ownerSecret, 'api_branch_enable', { workspaceId })).value.code).toBe('BRANCH_CONFIRM_REQUIRED')
    expect(result(await tool(backendSecret, 'api_branch_enable', { workspaceId, confirm: true })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect(result(await tool(ownerSecret, 'api_branch_enable', { workspaceId, confirm: true })).isError).toBe(false)
  })

  test('an agent opens a branch, changes it, merges it, and main shows the change', async () => {
    const { workspaceId, ownerSecret, backendSecret } = await workspace('flow')
    expect(result(await tool(ownerSecret, 'api_branch_enable', { workspaceId, confirm: true })).isError).toBe(false)

    const created = result(await tool(backendSecret, 'api_branch_create', { workspaceId, name: 'login', description: 'Login endpoint' }))
    expect(created.isError).toBe(false)
    const branchId = (created.value.branch as { id: string }).id
    const head = (created.value.branch as { headCommitId: string | null }).headCommitId
    const operations = [{ action: 'create_request', parentId: 'users', request: { name: 'Login', method: 'POST', url: '{{baseUrl}}/login', body: '' } }]

    const preview = result(await tool(backendSecret, 'api_changes_preview', { workspaceId, branchId, operations }))
    expect(preview.value.changes).toEqual([expect.objectContaining({ name: 'Login', status: 'added' })])
    const applied = result(await tool(backendSecret, 'api_changes_apply', { workspaceId, branchId, operations, expectedHeadCommitId: head }))
    expect(applied.isError).toBe(false)
    expect(result(await tool(backendSecret, 'api_branch_pull', { workspaceId, branchId })).value.pending).toHaveLength(1)
    expect(result(await tool(backendSecret, 'api_branch_push', { workspaceId, branchId, expectedHeadCommitId: head })).isError).toBe(false)

    const mergePreview = result(await tool(backendSecret, 'api_merge_preview', { workspaceId, branchId }))
    expect(mergePreview.value.canMerge).toBe(true)
    const merged = result(
      await tool(backendSecret, 'api_merge_apply', {
        workspaceId,
        branchId,
        mainHeadCommitId: mergePreview.value.mainHeadCommitId,
        branchHeadCommitId: mergePreview.value.branchHeadCommitId,
      }),
    )
    expect(merged.isError).toBe(false)

    const found = result(await tool(backendSecret, 'api_requests_search', { workspaceId, query: 'login' }))
    expect((found.value as unknown as Array<{ name: string }>).map((row) => row.name)).toEqual(['Login'])
  })

  test('a member without the backend discipline can preview but cannot apply', async () => {
    const { owner, workspaceId, ownerSecret } = await workspace('frontend')
    expect(result(await tool(ownerSecret, 'api_branch_enable', { workspaceId, confirm: true })).isError).toBe(false)
    const frontend = await http.signUp('frontend-only')
    await http.inviteAndAccept(owner, workspaceId, frontend, 'editor')
    const frontendSecret = await keyFor(frontend)
    const branchId = (result(await tool(ownerSecret, 'api_branch_create', { workspaceId, name: 'refunds' })).value.branch as { id: string }).id
    const operations = [{ action: 'create_folder', parentId: 'orders', name: 'Refunds' }]

    expect(result(await tool(frontendSecret, 'api_changes_preview', { workspaceId, branchId, operations })).isError).toBe(false)
    expect(result(await tool(frontendSecret, 'api_changes_apply', { workspaceId, branchId, operations })).value.code).toBe('MCP_PERMISSION_DENIED')
  })

  test('changes wait as one bundle until a commit is asked for, and a folder and its request commit together', async () => {
    const { workspaceId, ownerSecret, backendSecret } = await workspace('bundle')
    expect(result(await tool(ownerSecret, 'api_branch_enable', { workspaceId, confirm: true })).isError).toBe(false)
    const branchId = (result(await tool(backendSecret, 'api_branch_create', { workspaceId, name: 'orders' })).value.branch as { id: string }).id
    const head = result(await tool(backendSecret, 'api_branch_pull', { workspaceId, branchId })).value.headCommitId as string | null

    const operations = [
      { action: 'create_folder', parentId: 'users', name: 'Orders', ref: 'orders' },
      { action: 'create_request', parentId: 'orders', request: { name: 'List orders', method: 'GET', url: '{{baseUrl}}/orders', body: '' } },
    ]
    expect(result(await tool(backendSecret, 'api_changes_apply', { workspaceId, branchId, operations, expectedHeadCommitId: head })).isError).toBe(false)

    const waiting = result(await tool(backendSecret, 'api_branch_pull', { workspaceId, branchId })).value
    expect(waiting.headCommitId).toBe(head)
    expect(waiting.pending).toHaveLength(1)
    expect(JSON.stringify(waiting.tree)).not.toContain('List orders')

    expect(result(await tool(backendSecret, 'api_branch_push', { workspaceId, branchId, expectedHeadCommitId: head })).isError).toBe(false)
    const committed = result(await tool(backendSecret, 'api_branch_pull', { workspaceId, branchId })).value
    expect(committed.pending).toEqual([])
    expect(committed.headCommitId).not.toBe(head)
    expect(JSON.stringify(committed.tree)).toContain('List orders')

    expect(result(await tool(backendSecret, 'api_changes_apply', { workspaceId, branchId, operations, expectedHeadCommitId: head })).isError).toBe(true)
  })

  test('a folder created on a branch waits there until a commit is asked for', async () => {
    const { workspaceId, ownerSecret, backendSecret } = await workspace('folder-wait')
    expect(result(await tool(ownerSecret, 'api_branch_enable', { workspaceId, confirm: true })).isError).toBe(false)
    const branchId = (result(await tool(backendSecret, 'api_branch_create', { workspaceId, name: 'billing' })).value.branch as { id: string }).id
    const head = result(await tool(backendSecret, 'api_branch_pull', { workspaceId, branchId })).value.headCommitId

    const folder = result(await tool(backendSecret, 'api_folder_create', { workspaceId, branchId, name: 'Billing' }))
    expect(folder.isError).toBe(false)
    expect(folder.value.pendingId).toEqual(expect.any(String))
    const waiting = result(await tool(backendSecret, 'api_branch_pull', { workspaceId, branchId })).value
    expect(waiting.headCommitId).toBe(head)
    expect(waiting.pending).toHaveLength(1)
  })

  test('a stored secret is read back masked, and an agent cannot write a literal one', async () => {
    const { workspaceId, ownerSecret, backendSecret } = await workspace('secret')
    expect(result(await tool(ownerSecret, 'api_branch_enable', { workspaceId, confirm: true })).isError).toBe(false)

    const read = result(await tool(backendSecret, 'api_request_read', { workspaceId, requestId: 'req-list' })).value as { headers: Array<{ value: string }> }
    expect(read.headers[0].value).toBe('<redacted>')

    const branchId = (result(await tool(backendSecret, 'api_branch_create', { workspaceId, name: 'auth' })).value.branch as { id: string }).id
    const refused = result(
      await tool(backendSecret, 'api_changes_apply', {
        workspaceId,
        branchId,
        operations: [{ action: 'create_request', parentId: 'users', request: { name: 'Login', method: 'POST', url: '/login', body: '', auth: { type: 'bearer', token: 'eyJliteral' } } }],
      }),
    )
    expect(refused.value.code).toBe('BRANCH_SECRET_NOT_ALLOWED')
  })

  test('a literal token in a URL stays hidden in the request search, a branch pull, and a merge preview', async () => {
    const tree = [{ id: 'users', kind: 'folder', name: 'Users', children: [{ id: 'req-url', kind: 'request', name: 'Export', method: 'GET', url: '{{baseUrl}}/export?token=sample-literal', body: '' }] }]
    const { workspaceId, ownerSecret, backendSecret } = await workspace('url', tree)
    expect(result(await tool(ownerSecret, 'api_branch_enable', { workspaceId, confirm: true })).isError).toBe(false)

    const search = result(await tool(backendSecret, 'api_requests_search', { workspaceId, query: 'export' }))
    expect(JSON.stringify(search.value)).not.toContain('sample-literal')
    expect(JSON.stringify(search.value)).toContain('?token=<redacted>')

    const branchId = (result(await tool(backendSecret, 'api_branch_create', { workspaceId, name: 'rename' })).value.branch as { id: string }).id
    const pulled = result(await tool(backendSecret, 'api_branch_pull', { workspaceId, branchId }))
    expect(JSON.stringify(pulled.value)).not.toContain('sample-literal')
    const mainId = (result(await tool(backendSecret, 'api_branch_list', { workspaceId })).value.branches as Array<{ id: string; name: string }>).find((branch) => branch.name === 'main')?.id
    for (const [id, name] of [[branchId, 'On the branch'], [mainId, 'On main']]) {
      await tool(backendSecret, 'api_changes_apply', { workspaceId, branchId: id, operations: [{ action: 'update_request', requestId: 'req-url', patch: { name } }] })
      expect(result(await tool(backendSecret, 'api_branch_push', { workspaceId, branchId: id })).isError).toBe(false)
    }
    const preview = result(await tool(backendSecret, 'api_merge_preview', { workspaceId, branchId }))
    expect(preview.value.conflicts).toHaveLength(1)
    expect(JSON.stringify(preview.value)).not.toContain('sample-literal')
  })

  test('api_folder_create writes to the branch once branches are on, and needs the branch id', async () => {
    const { workspaceId, ownerSecret, backendSecret } = await workspace('folder')
    expect(result(await tool(ownerSecret, 'api_branch_enable', { workspaceId, confirm: true })).isError).toBe(false)

    expect(result(await tool(backendSecret, 'api_folder_create', { workspaceId, name: 'Billing' })).value.code).toBe('BRANCH_NOT_FOUND')
    const branchId = (result(await tool(backendSecret, 'api_branch_create', { workspaceId, name: 'billing' })).value.branch as { id: string }).id
    const created = result(await tool(backendSecret, 'api_folder_create', { workspaceId, name: 'Billing', parentId: 'orders', branchId }))

    expect(created.isError).toBe(false)
    expect(created.value.folder).toMatchObject({ name: 'Billing', parentId: 'orders' })
    const search = result(await tool(backendSecret, 'api_requests_search', { workspaceId, query: 'billing' }))
    expect(search.value as unknown).toEqual([])
  })
})
