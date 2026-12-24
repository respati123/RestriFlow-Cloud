import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { listMcpCatalog, MCP_DESCRIPTION_MAX, replaceMcpCatalog, type McpCatalogRow } from '@/repositories/mcp-catalog.repository'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'
import { catalogForAdmin, categoryFor, MCP_CATEGORIES } from '@/services/mcp-tool-catalog'
import { DBDESIGN_TOOL_NAMES } from '@/services/dbdesign-tool-names'
import type { McpTool } from '@/models/mcp'

const row = (app: string, name: string, category = 'issues'): McpCatalogRow => ({
  app,
  name,
  title: `${name} title`,
  description: `${name} description`,
  category,
  inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  annotations: { readOnlyHint: true },
  roles: ['backend'],
})

describe('every write tool announces itself', () => {
  test('a tool that is not a read is in MCP_WRITES, or is listed as not project data', async () => {
    const { MCP_WRITES, NOT_PLANNING_WRITES, portalToolCatalog } = await import('@/routes/mcp-tools')
    const { isReadTool } = await import('@/models/mcp')
    const names = portalToolCatalog().map((tool) => tool.name as McpTool)
    expect(names.filter((name) => !isReadTool(name) && !(name in MCP_WRITES) && !NOT_PLANNING_WRITES.has(name))).toEqual([])
    expect([...NOT_PLANNING_WRITES].filter((name) => name in MCP_WRITES || isReadTool(name) || !names.includes(name))).toEqual([])
  })
})

describe('the tables beside the tool definitions agree with them', () => {
  test('a tool that takes a clientRequestId is replayable, and only such a tool is', async () => {
    const { portalToolCatalog, REPLAYABLE } = await import('@/routes/mcp-tools')
    const catalog = portalToolCatalog()
    const takesId = catalog.filter((tool) => 'clientRequestId' in ((tool.inputSchema as { properties?: object }).properties ?? {})).map((tool) => tool.name)
    expect(takesId.filter((name) => !REPLAYABLE.has(name as McpTool))).toEqual([])
    expect([...REPLAYABLE].filter((name) => !takesId.includes(name))).toEqual([])
  })

  test('a read tool is never marked destructive or replayable', async () => {
    const { portalToolCatalog, REPLAYABLE } = await import('@/routes/mcp-tools')
    const { isReadTool } = await import('@/models/mcp')
    const reads = portalToolCatalog().filter((tool) => isReadTool(tool.name as McpTool))
    expect(reads.filter((tool) => REPLAYABLE.has(tool.name as McpTool) || (tool.annotations as { destructiveHint?: boolean }).destructiveHint)).toEqual([])
  })
})

describe('every tool has a group the catalog page can show', () => {
  test('no portal or DBDesign tool falls into "other"', async () => {
    const { portalToolCatalog } = await import('@/routes/mcp-tools')
    const names = portalToolCatalog().map((tool) => tool.name)
    const { BLOCKED_APP_TOOLS } = await import('@/services/mcp-app-tools')
    expect(names.filter((name) => categoryFor(name) === 'other')).toEqual([])
    expect(DBDESIGN_TOOL_NAMES.filter((name) => !BLOCKED_APP_TOOLS.has(name) && categoryFor(name) === 'other')).toEqual([])
    // Where the DBDesign repository sits next to this one, its catalog must match the list, so a new tool cannot skip the check.
    const live = await Bun.file(new URL('../../../../../dbdesign/apps/mcp/catalog.json', import.meta.url)).json().catch(() => null) as { tools: Array<{ name: string }> } | null
    if (live) expect(live.tools.map((tool) => tool.name).sort()).toEqual([...DBDESIGN_TOOL_NAMES].sort())
  })

  test('the group ids are unique', () => {
    const ids = MCP_CATEGORIES.map((category) => category.id)
    expect(new Set(ids).size).toBe(ids.length)
  })
})

describe.skipIf(!databaseEnabled)('MCP tool catalog table', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let admin: TestAccount

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    admin = await http.signInAdmin()
  })

  afterAll(async () => {
    await db.close()
  })

  test('a sync inserts, updates, and removes tools for the app it names, and leaves other apps alone', async () => {
    await db`DELETE FROM mcp_tools`
    await replaceMcpCatalog(db, [row('restriflow', 'issue_read'), row('restriflow', 'issue_update'), row('dbdesign', 'dbdesign_project_get', 'dbdesign-projects')])

    await replaceMcpCatalog(db, [{ ...row('restriflow', 'issue_read'), title: 'Read an issue, changed' }])

    const rows = await listMcpCatalog(db)
    expect(rows.map((item) => `${item.app}:${item.name}`)).toEqual(['dbdesign:dbdesign_project_get', 'restriflow:issue_read'])
    expect(rows.find((item) => item.name === 'issue_read')).toMatchObject({ title: 'Read an issue, changed', roles: ['backend'], inputSchema: { required: ['id'] } })
  })

  test('a description over the limit stops the sync and leaves the table as it was', async () => {
    await db`DELETE FROM mcp_tools`
    await replaceMcpCatalog(db, [row('restriflow', 'issue_read')])
    const tooLong = { ...row('restriflow', 'issue_update'), description: 'x'.repeat(MCP_DESCRIPTION_MAX + 1) }

    await expect(replaceMcpCatalog(db, [tooLong])).rejects.toThrow(`restriflow:issue_update has a description of ${MCP_DESCRIPTION_MAX + 1} characters`)
    expect((await listMcpCatalog(db)).map((item) => item.name)).toEqual(['issue_read'])
  })

  test('the catalog is refused to an ordinary account and shown to the admin', async () => {
    await db`DELETE FROM mcp_tools`
    await replaceMcpCatalog(db, [row('restriflow', 'issue_read')])
    const member = await http.signUp('catalog-member')

    const refused = await http.call('GET', '/api/admin/mcp-catalog', { token: member.token })
    expect(refused.status).toBe(403)
    expect(refused.json.code).toBe('ADMIN_REQUIRED')

    const shown = await http.call('GET', '/api/admin/mcp-catalog', { token: admin.token })
    expect(shown.status).toBe(200)
    const body = shown.json.data as { apps: Array<{ id: string }>; categories: Array<{ id: string }>; tools: Array<{ name: string; category: string }> }
    expect(body.apps.map((app) => app.id)).toEqual(['restriflow', 'dbdesign'])
    expect(body.categories.length).toBe(MCP_CATEGORIES.length)
    expect(body.tools.map((tool) => tool.name)).toEqual(['issue_read'])
    expect(await catalogForAdmin(db, admin.user.id)).toMatchObject({ tools: [expect.objectContaining({ name: 'issue_read' })] })
  })
})
