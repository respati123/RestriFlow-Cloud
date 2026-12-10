import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

type Body = Record<string, any>

// Workspace members and invites, notifications, planning comments, and the app admin areas, through MCP.
describe.skipIf(!databaseEnabled)('MCP tools of members, invites, notifications and admin', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let owner: TestAccount
  let pm: TestAccount
  let dev: TestAccount
  let joiner: TestAccount
  let workspaceId: string
  const keys: Record<'owner' | 'pm' | 'dev', string> = { owner: '', pm: '', dev: '' }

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
  // Admin tools do not take a workspace, so the call leaves it out.
  async function adminCall(key: string, name: string, args: Body = {}) {
    const response = await http.mcp(key, 'tools/call', { name, arguments: { workspaceId, ...args } })
    const result = response.json.result as { content: Array<{ text: string }>; isError: boolean } | undefined
    return { isError: result?.isError ?? true, value: result ? JSON.parse(result.content[0].text) : response.json.error }
  }

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    owner = await http.signUp('mad-owner')
    pm = await http.signUp('mad-pm')
    dev = await http.signUp('mad-dev')
    joiner = await http.signUp('mad-joiner')
    workspaceId = await http.createWorkspace(owner, 'MCP members and admin')
    for (const who of [pm, dev]) await http.inviteAndAccept(owner, workspaceId, who, 'editor')
    keys.owner = await keyOf(owner, 'owner agent')
    keys.pm = await keyOf(pm, 'pm agent')
    keys.dev = await keyOf(dev, 'dev agent')
    await db`UPDATE users SET is_admin = true WHERE id = ${pm.user.id}`
  })

  afterAll(async () => {
    await db.close()
  })

  test('the owner key invites, adds, changes and removes members; an editor key cannot', async () => {
    const invite = await call(keys.owner, 'invite_create', { email: 'new.person@example.com', role: 'editor' })
    expect(invite.isError).toBe(false)
    expect(invite.value.email).toBe('new.person@example.com')
    expect(invite.value).not.toHaveProperty('token')
    expect(invite.value).not.toHaveProperty('inviteUrl')
    expect((await call(keys.owner, 'invite_cancel', { inviteId: invite.value.id })).isError).toBe(false)

    expect((await call(keys.dev, 'invite_create', { email: 'other@example.com', role: 'editor' })).value.code).toBe('ROLE_NOT_ALLOWED')

    expect((await call(keys.owner, 'member_add', { userId: joiner.user.id, role: 'viewer' })).isError).toBe(false)
    expect((await call(keys.owner, 'member_role_set', { userId: joiner.user.id, role: 'editor' })).value.member).toEqual({ userId: joiner.user.id, role: 'editor' })
    expect((await call(keys.dev, 'member_role_set', { userId: joiner.user.id, role: 'viewer' })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.owner, 'member_remove', { userId: joiner.user.id })).isError).toBe(false)
  })

  test('a person can leave by their own key; the owner cannot be removed or changed', async () => {
    // Leaving the last workspace revokes the person's keys, so this uses an account of its own.
    const leaver = await http.signUp('mad-leaver')
    const leaverKey = await keyOf(leaver, 'leaver agent')
    expect((await call(keys.owner, 'member_add', { userId: leaver.user.id, role: 'viewer' })).isError).toBe(false)
    expect((await call(leaverKey, 'member_remove', { userId: leaver.user.id })).isError).toBe(false)
    expect((await call(keys.owner, 'member_role_set', { userId: owner.user.id, role: 'viewer' })).value.code).toBe('OWNER_ROLE_IMMUTABLE')
  })

  test('notifications are marked read at once, and an unknown planning comment is not found', async () => {
    expect((await call(keys.owner, 'notifications_mark_all_read')).isError).toBe(false)
    expect((await call(keys.owner, 'planning_comment_resolve', { commentId: '00000000-0000-4000-8000-000000000000' })).value.code).toBe('PLANNING_NOT_FOUND')
  })

  test('an app admin key manages users, roles, workspaces and keys; a plain key is refused', async () => {
    expect((await adminCall(keys.dev, 'admin_users_list')).value.code).toBe('ADMIN_REQUIRED')
    expect((await adminCall(keys.pm, 'admin_users_list')).isError).toBe(false)

    const invited = await adminCall(keys.pm, 'admin_user_invite', { email: 'app.new@example.com' })
    expect(invited.isError).toBe(false)
    expect(invited.value).not.toHaveProperty('token')
    expect(invited.value).not.toHaveProperty('inviteUrl')
    expect((await adminCall(keys.pm, 'admin_user_invite_cancel', { inviteId: invited.value.id })).isError).toBe(false)

    expect((await adminCall(keys.pm, 'admin_user_set_app_admin', { userId: pm.user.id, isAdmin: false })).value.code).toBe('APP_ADMIN_SELF_CHANGE_FORBIDDEN')
    expect((await adminCall(keys.pm, 'admin_user_roles_set', { userId: dev.user.id, roles: [] })).isError).toBe(false)

    const role = await adminCall(keys.pm, 'admin_role_create', { name: `Auditor ${Date.now()}` })
    expect(role.isError).toBe(false)
    expect((await adminCall(keys.pm, 'admin_roles_list')).value.roles).toEqual(expect.any(Array))
    expect((await adminCall(keys.pm, 'admin_role_delete', { roleId: role.value.role.id })).isError).toBe(false)

    expect((await adminCall(keys.pm, 'admin_workspaces_list')).value.workspaces).toEqual(expect.any(Array))
    expect((await adminCall(keys.pm, 'admin_mcp_keys_list')).value.keys).toEqual(expect.any(Array))
    expect((await adminCall(keys.dev, 'admin_mcp_key_revoke', { keyId: '00000000-0000-4000-8000-000000000000' })).value.code).toBe('ADMIN_REQUIRED')
  })
})
