import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

const PAGE = { title: 'Product', summary: 'What the product is', category: 'product', body: 'A shop.' }

describe.skipIf(!databaseEnabled)('knowledge endpoints and tools', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let owner: TestAccount
  let member: TestAccount
  let workspaceId: string
  let secret: string

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    owner = await http.signUp('knowledge-owner')
    const made = await http.call('POST', '/api/workspaces', { token: owner.token, body: { name: 'Knowledge space', tree: [], variables: { globals: [], environments: [] } } })
    workspaceId = (made.json.data as { workspace: { id: string } }).workspace.id
    member = await http.signUp('knowledge-qa')
    await http.inviteAndAccept(owner, workspaceId, member, 'editor')
    // The portal creates the workspace's project on first open, which my_work needs.
    await http.call('GET', `/api/workspaces/${workspaceId}/projects`, { token: owner.token })
    const created = await http.call('POST', '/api/me/mcp-keys', { token: owner.token, body: { name: 'Laptop', validDays: 30 } })
    secret = (created.json.data as { secret: string }).secret
  })

  afterAll(async () => {
    await db.close()
  })

  const at = (path: string) => `/api/workspaces/${workspaceId}/${path}`

  async function tool(name: string, args: Record<string, unknown> = {}) {
    const response = await http.mcp(secret, 'tools/call', { name, arguments: { workspaceId, ...args } })
    const value = response.json.result as { content: Array<{ text: string }>; isError: boolean }
    return { isError: value.isError, value: JSON.parse(value.content[0].text) }
  }

  test('the portal writes, reads, exports and deletes a page', async () => {
    expect((await http.call('PUT', at('knowledge/product'), { token: owner.token, body: PAGE })).status).toBe(200)
    expect((await http.call('PUT', at('knowledge/product'), { token: owner.token, body: PAGE })).status).toBe(409)
    expect((await http.call('PUT', at('knowledge/other'), { token: member.token, body: PAGE })).status).toBe(403)

    const list = await http.call('GET', at('knowledge'), { token: member.token })
    expect(list.json.data).toMatchObject({ pages: [{ slug: 'product', version: 1 }], canWrite: { all: false, areas: [] } })
    const read = await http.call('GET', at('knowledge/product?version=1'), { token: member.token })
    expect(read.json.data).toMatchObject({ page: { body: 'A shop.' } })
    expect((await http.call('GET', at('knowledge/product?version=zero'), { token: member.token })).status).toBe(400)
    const history = await http.call('GET', at('knowledge/product/history'), { token: member.token })
    expect(history.json.data).toMatchObject({ versions: [{ version: 1 }] })
    const exported = await http.call('GET', at('knowledge-export'), { token: member.token })
    expect((exported.json.data as { files: Record<string, string> }).files['INDEX.md']).toContain('pages/product.md')

    expect((await http.call('DELETE', at('knowledge/product'), { token: owner.token })).status).toBe(204)
    expect((await http.call('GET', at('knowledge/product'), { token: owner.token })).status).toBe(404)
  })

  test('an agent saves a page after reading the guide, and my_work names the knowledge version', async () => {
    const early = await tool('knowledge_save', { slug: 'glossary', ...PAGE, category: 'glossary' })
    expect(early.isError).toBe(true)
    await http.mcp(secret, 'tools/call', { name: 'planning_guide', arguments: {} })

    const saved = await tool('knowledge_save', { slug: 'glossary', ...PAGE, category: 'glossary' })
    expect(saved).toMatchObject({ isError: false, value: { slug: 'glossary', version: 1 } })
    expect((await tool('knowledge_read')).value.pages).toHaveLength(1)
    expect((await tool('knowledge_read', { slug: 'glossary' })).value.body).toBe('A shop.')
    expect((await tool('knowledge_history', { slug: 'glossary' })).value.versions).toHaveLength(1)

    const exported = (await tool('knowledge_export')).value
    expect((await tool('my_work')).value).toMatchObject({ knowledgeVersion: exported.version })
    expect((await tool('knowledge_delete', { slug: 'glossary' })).value).toEqual({ deleted: true })
    expect((await tool('my_work')).value.knowledgeVersion).not.toBe(exported.version)
  })
})
