import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, testPassword, type TestAccount } from '@/testing/http'

type Session = { token: string; user: { id: string; email: string; name: string | null } }

describe.skipIf(!databaseEnabled)('user name', () => {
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

  // An admin invite for one email, and the token the link carries.
  async function inviteToken(email: string): Promise<string> {
    const response = await http.call('POST', '/api/admin/user-invites', { token: admin.token, body: { email } })
    return new URL((response.json.data as { inviteUrl: string }).inviteUrl).searchParams.get('token') ?? ''
  }

  function register(email: string, token: string, name?: unknown) {
    return http.call('POST', '/api/auth/register', { body: { email, password: testPassword, inviteToken: token, ...(name === undefined ? {} : { name }) } })
  }

  test('registering with a name stores it, and it comes back on /api/me', async () => {
    const email = `named-${randomUUID()}@test.dev`
    const response = await register(email, await inviteToken(email), '  Rina Putri  ')
    expect(response.status).toBe(201)
    const session = response.json.data as Session
    expect(session.user.name).toBe('Rina Putri')
    const me = await http.call('GET', '/api/me', { token: session.token })
    expect((me.json.data as { user: { name: string | null } }).user.name).toBe('Rina Putri')
  })

  test('registering without a name still works, for clients that predate the name', async () => {
    const email = `unnamed-${randomUUID()}@test.dev`
    const response = await register(email, await inviteToken(email))
    expect(response.status).toBe(201)
    expect((response.json.data as Session).user.name).toBeNull()
  })

  test('a name longer than 80 characters is refused, and the invite stays usable', async () => {
    const email = `long-${randomUUID()}@test.dev`
    const token = await inviteToken(email)
    const refused = await register(email, token, 'x'.repeat(81))
    expect(refused.status).toBe(400)
    expect(refused.json.code).toBe('NAME_INVALID')
    const accepted = await register(email, token, 'x'.repeat(80))
    expect(accepted.status).toBe(201)
  })

  test('login returns the name too', async () => {
    const account = await http.signUp('login-name')
    await http.call('PATCH', '/api/me', { token: account.token, body: { name: 'Budi Santoso' } })
    const login = await http.call('POST', '/api/auth/login', { body: { email: account.user.email, password: testPassword } })
    expect((login.json.data as Session).user.name).toBe('Budi Santoso')
  })

  test('the person can change the name, and a blank name is refused', async () => {
    const account = await http.signUp('rename')
    const renamed = await http.call('PATCH', '/api/me', { token: account.token, body: { name: '  Sari Wulandari ' } })
    expect(renamed.status).toBe(200)
    expect((renamed.json.data as Session).user.name).toBe('Sari Wulandari')
    const me = await http.call('GET', '/api/me', { token: account.token })
    expect((me.json.data as { user: { name: string } }).user.name).toBe('Sari Wulandari')

    const blank = await http.call('PATCH', '/api/me', { token: account.token, body: { name: '   ' } })
    expect(blank.status).toBe(400)
    expect(blank.json.code).toBe('NAME_INVALID')
  })

  test('changing the name needs a signed-in person', async () => {
    const response = await http.call('PATCH', '/api/me', { body: { name: 'Nobody' } })
    expect(response.status).toBe(401)
  })

  test('the name is shown next to the email in members, member options, invites, and the admin list', async () => {
    const owner = await http.signUp('name-owner')
    await http.call('PATCH', '/api/me', { token: owner.token, body: { name: 'Owner Name' } })
    const workspaceId = await http.createWorkspace(owner, 'Name space')

    const newcomer = await http.signUp('name-newcomer')
    await http.call('PATCH', '/api/me', { token: newcomer.token, body: { name: 'New Comer' } })

    const members = await http.call('GET', `/api/workspaces/${workspaceId}/members`, { token: owner.token })
    const ownerRow = (members.json.data as { members: Array<{ id: string; name: string | null }> }).members.find((row) => row.id === owner.user.id)
    expect(ownerRow?.name).toBe('Owner Name')

    const options = await http.call('GET', `/api/workspaces/${workspaceId}/member-options?q=${encodeURIComponent(newcomer.user.email)}`, { token: owner.token })
    const option = (options.json.data as { users: Array<{ id: string; name: string | null }> }).users.find((row) => row.id === newcomer.user.id)
    expect(option?.name).toBe('New Comer')

    await http.call('POST', `/api/workspaces/${workspaceId}/invites`, { token: owner.token, body: { email: `invited-${randomUUID()}@test.dev`, role: 'viewer' } })
    const invites = await http.call('GET', `/api/workspaces/${workspaceId}/invites`, { token: owner.token })
    const invite = (invites.json.data as { invites: Array<{ createdByName: string | null }> }).invites[0]
    expect(invite.createdByName).toBe('Owner Name')

    const adminList = await http.call('GET', `/api/admin/users?q=${encodeURIComponent(owner.user.email)}`, { token: admin.token })
    const adminRow = (adminList.json.data as { users: Array<{ id: string; name: string | null }> }).users.find((row) => row.id === owner.user.id)
    expect(adminRow?.name).toBe('Owner Name')
  })
})
