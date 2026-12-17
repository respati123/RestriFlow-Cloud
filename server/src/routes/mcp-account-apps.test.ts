import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, testPassword, type TestAccount } from '@/testing/http'

type Body = Record<string, any>

// Own sessions, account name, and the DBDesign and Stitchkit links of a workspace, through MCP.
describe.skipIf(!databaseEnabled)('MCP tools of the account and linked apps', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let owner: TestAccount
  let dev: TestAccount
  let workspaceId: string
  const keys: Record<'owner' | 'dev', string> = { owner: '', dev: '' }

  async function keyOf(member: TestAccount, name: string) {
    const created = await http.call('POST', '/api/me/mcp-keys', { token: member.token, body: { name, validDays: 30 } })
    const secret = (created.json.data as { secret: string }).secret
    await http.mcp(secret, 'tools/call', { name: 'planning_guide', arguments: {} })
    return secret
  }
  async function call(key: string, name: string, args: Body = {}) {
    const response = await http.mcp(key, 'tools/call', { name, arguments: { workspaceId, ...args } })
    const result = response.json.result as { content: Array<{ text: string }>; isError: boolean } | undefined
    return { isError: result?.isError ?? true, value: result ? JSON.parse(result.content[0].text) : response.json.error }
  }

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    owner = await http.signUp('acct-owner')
    dev = await http.signUp('acct-dev')
    workspaceId = await http.createWorkspace(owner, 'MCP account and apps')
    await http.inviteAndAccept(owner, workspaceId, dev, 'editor')
    keys.owner = await keyOf(owner, 'owner account agent')
    keys.dev = await keyOf(dev, 'dev account agent')
  })

  afterAll(async () => {
    await db.close()
  })

  test('sessions are listed and one other session can be revoked', async () => {
    const extra = await http.call('POST', '/api/auth/login', { body: { email: owner.user.email, password: testPassword } })
    expect(extra.status).toBe(200)
    const listed = await call(keys.owner, 'sessions_list')
    expect(listed.isError).toBe(false)
    expect(listed.value.sessions.length).toBeGreaterThanOrEqual(2)
    expect(listed.value.sessions[0]).not.toHaveProperty('token')
    expect(listed.value.sessions[0]).not.toHaveProperty('tokenHash')

    const target = listed.value.sessions.at(-1)
    expect((await call(keys.owner, 'session_revoke', { sessionId: target.id })).isError).toBe(false)
    const after = await call(keys.owner, 'sessions_list')
    expect(after.value.sessions.some((session: { id: string }) => session.id === target.id)).toBe(false)
    expect((await call(keys.owner, 'session_revoke', { sessionId: '00000000-0000-4000-8000-000000000000' })).value.code).toBe('SESSION_NOT_FOUND')
  })

  test('the account name is changed by its own key', async () => {
    const changed = await call(keys.dev, 'me_name_set', { name: 'Dev Renamed' })
    expect(changed.isError).toBe(false)
    expect(changed.value.user.name).toBe('Dev Renamed')
    expect((await call(keys.dev, 'me_name_set', { name: '' })).isError).toBe(true)
  })

  test('linked apps are listed to everyone; only the owner links or unlinks them and creates the DBDesign project', async () => {
    const apps = await call(keys.dev, 'apps_list')
    expect(apps.isError).toBe(false)
    expect(apps.value.canManage).toBe(false)

    expect((await call(keys.dev, 'app_project_link', { app: 'dbdesign', appProjectId: 'anything' })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.dev, 'app_project_unlink', { linkId: '00000000-0000-4000-8000-000000000000' })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.dev, 'workspace_dbdesign_create', { name: 'Core DB' })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.dev, 'workspace_dbdesign_trash')).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.dev, 'app_projects_available', { app: 'dbdesign' })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.dev, 'app_projects_available', { app: 'stitchkit' })).value.code).toBe('APP_LINK_NOT_SUPPORTED')

    expect((await call(keys.owner, 'app_project_unlink', { linkId: '00000000-0000-4000-8000-000000000000' })).value.code).toBe('APP_LINK_NOT_FOUND')
  })
})
