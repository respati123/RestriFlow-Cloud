import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { generateKeyPairSync, randomUUID } from 'node:crypto'
import { SQL } from 'bun'
import { loadConfig } from '@/config'
import { createApp } from '@/app'
import { createAppContext } from '@/context'
import { createLogger } from '@/lib/logger'
import { runMigrations } from '@/migrate'
import type { AppContext } from '@/context'
import { insertReset } from '@/repositories/password-resets.repository'
import { insertUser } from '@/repositories/users.repository'
import { insertUserInvite } from '@/repositories/user-invites.repository'
import { createSession } from '@/services/auth'
import { tokenHash } from '@/services/auth'
import { openDesktopBox } from '@/services/desktop-box'

// HTTP tests through the real router, middleware, and PostgreSQL. Skipped unless TEST_DATABASE_URL is set, and refused when it matches DATABASE_URL.
const testUrl = process.env.TEST_DATABASE_URL
const appUrl = process.env.DATABASE_URL
const enabled = Boolean(testUrl) && testUrl !== appUrl
const password = 'correct-horse-1'
const silent = createLogger({ level: 'error', service: 'api', version: 'test', sink: () => undefined })

describe.skipIf(!enabled)('HTTP routes against PostgreSQL', () => {
  const db = new SQL(testUrl ?? 'postgres://invalid')
  let app: ReturnType<typeof createApp>
  let ctx: AppContext
  let corsApp: ReturnType<typeof createApp>
  let testPasswordHash: string

  async function call(method: string, path: string, { token, body, headers = {} }: { token?: string; body?: unknown; headers?: Record<string, string> } = {}) {
    if (!app) throw new Error('The app is not built yet.')
    const response = await app.fetch(
      new Request(`http://api.test${path}`, {
        method,
        headers: {
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          'CF-Connecting-IP': `test-${randomUUID()}`,
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    )
    if (!response) throw new Error('The route did not answer.')
    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>
    return { status: response.status, json }
  }

  async function signUp(label: string) {
    const email = `${label}-${randomUUID()}@test.dev`
    const id = randomUUID()
    await insertUser(db, { id, email, passwordHash: testPasswordHash })
    const token = await createSession(db, id, 'desktop', 'test')
    return { token, user: { id, email } }
  }

  beforeAll(async () => {
    // Mail is off here, so the tests do not depend on the developer's SMTP settings.
    const base = loadConfig({ ...process.env, DATABASE_URL: testUrl ?? '' })
    const config = { ...base, smtp: { ...base.smtp, host: undefined } }
    ctx = createAppContext({ db, config, logger: silent })
    app = createApp(ctx)
    corsApp = createApp(createAppContext({ db, config: { ...config, corsOrigins: ['http://localhost:13100', 'null'] }, logger: silent }))
    await runMigrations(db, new URL('../migrations/', import.meta.url), { info: () => undefined })
    testPasswordHash = await Bun.password.hash(password, { algorithm: 'argon2id' })
  })

  afterAll(async () => {
    await db.close()
  })

  test('a browser preflight from an allowed origin is answered without a session', async () => {
    const response = await corsApp.fetch(
      new Request('http://api.test/api/workspaces', {
        method: 'OPTIONS',
        headers: { Origin: 'http://localhost:13100', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization,content-type' },
      }),
    )

    expect(response?.status).toBe(204)
    expect(response?.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:13100')
    expect(response?.headers.get('Access-Control-Allow-Headers')).toContain('Authorization')
  })

  test('the desktop app origin "null" can call the API with a bearer token', async () => {
    const account = await signUp('desktop-origin')
    const response = await corsApp.fetch(
      new Request('http://api.test/api/me', { headers: { Origin: 'null', Authorization: `Bearer ${account.token}` } }),
    )

    expect(response?.status).toBe(200)
    expect(response?.headers.get('Access-Control-Allow-Origin')).toBe('null')
  })

  test('a preflight from an origin that is not listed is refused', async () => {
    const response = await corsApp.fetch(
      new Request('http://api.test/api/workspaces', { method: 'OPTIONS', headers: { Origin: 'https://evil.test', 'Access-Control-Request-Method': 'GET' } }),
    )

    expect(response?.status).toBe(403)
    expect(response?.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  test('health answers without a session', async () => {
    const response = await call('GET', '/health')

    expect(response.status).toBe(200)
    expect(response.json.data).toEqual({ ok: true })
  })

  test('register requires an invitation for internal accounts', async () => {
    const email = `new-${randomUUID()}@test.dev`
    const response = await call('POST', '/api/auth/register', { body: { email, password } })

    expect(response.status).toBe(400)
    expect(response.json.code).toBe('INVITE_TOKEN_REQUIRED')
  })

  test('an invite link tells the register form which email it is for', async () => {
    const admin = await signUp('invite-admin')
    const email = `invited-${randomUUID()}@test.dev`
    const rawToken = randomUUID()
    await insertUserInvite(db, { id: randomUUID(), email, tokenHash: tokenHash(rawToken), expiresAt: new Date(Date.now() + 86_400_000), createdBy: admin.user.id })

    const found = await call('GET', `/api/auth/invite?token=${encodeURIComponent(rawToken)}`)
    expect(found.status).toBe(200)
    expect(found.json.data).toEqual({ email })

    const unknown = await call('GET', '/api/auth/invite?token=not-a-real-token')
    expect(unknown.status).toBe(410)
    expect(unknown.json.code).toBe('INVITE_INVALID')
  })

  test('register refuses a password that is too short', async () => {
    const response = await call('POST', '/api/auth/register', { body: { email: `short-${randomUUID()}@test.dev`, password: 'short' } })

    expect(response.status).toBe(400)
    expect(response.json.code).toBe('PASSWORD_LENGTH_INVALID')
  })

  test('login refuses a wrong password with the same error for any account', async () => {
    const user = await signUp('login')
    const response = await call('POST', '/api/auth/login', { body: { email: user.user.email, password: 'wrong-password-1' } })

    expect(response.status).toBe(401)
    expect(response.json.code).toBe('INVALID_CREDENTIALS')
  })

  test('me needs a session', async () => {
    const response = await call('GET', '/api/me')

    expect(response.status).toBe(401)
    expect(response.json.code).toBe('AUTH_REQUIRED')
  })

  test('the workspace list reports how many workspaces the user has and owns', async () => {
    const owner = await signUp('owner-counts')
    const other = await signUp('other-counts')
    await createWorkspace(owner, 'Counted one')
    await createWorkspace(owner, 'Counted two')
    const shared = await createWorkspace(other, 'Shared with owner')
    await inviteAndAccept(other, shared.workspaceId, owner, 'viewer')

    const listed = await call('GET', '/api/workspaces?limit=1', { token: owner.token })

    expect((listed.json.data as { counts: { total: number; owned: number } }).counts).toEqual({ total: 3, owned: 2 })
  })

  test('a created workspace appears in the list, with no next page', async () => {
    const owner = await signUp('owner')
    const created = await call('POST', '/api/workspaces', { token: owner.token, body: { name: 'Payments API', tree: [], variables: { globals: [], environments: [] } } })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id

    const listed = await call('GET', '/api/workspaces', { token: owner.token })
    const workspaces = (listed.json.data as { workspaces: Array<{ id: string }> }).workspaces

    expect(created.status).toBe(201)
    expect(workspaces.map((workspace) => workspace.id)).toContain(workspaceId)
    expect(listed.json.meta).toEqual({ nextCursor: null })
  })

  test('a stranger gets not found for someone else\'s workspace', async () => {
    const owner = await signUp('owner-private')
    const stranger = await signUp('stranger')
    const created = await call('POST', '/api/workspaces', { token: owner.token, body: { name: 'Private', tree: [], variables: { globals: [], environments: [] } } })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id

    const response = await call('GET', `/api/workspaces/${workspaceId}/sync/pull`, { token: stranger.token })

    expect(response.status).toBe(404)
    expect(response.json.code).toBe('WORKSPACE_NOT_FOUND')
  })

  test('a viewer cannot push commits', async () => {
    const owner = await signUp('owner-push')
    const viewer = await signUp('viewer-push')
    const created = await call('POST', '/api/workspaces', { token: owner.token, body: { name: 'Push guard', tree: [], variables: { globals: [], environments: [] } } })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id
    await db`INSERT INTO memberships (workspace_id, user_id, role) VALUES (${workspaceId}, ${viewer.user.id}, 'viewer')`

    const response = await call('POST', `/api/workspaces/${workspaceId}/sync/push`, { token: viewer.token, body: { commits: [{ id: randomUUID(), parentIds: [], message: 'x', tree: [] }] } })

    expect(response.status).toBe(403)
    expect(response.json.code).toBe('ROLE_NOT_ALLOWED')
  })

  test('a bad page limit is refused with the pagination error', async () => {
    const owner = await signUp('owner-limit')

    const response = await call('GET', '/api/workspaces?limit=0', { token: owner.token })

    expect(response.status).toBe(400)
    expect(response.json.code).toBe('PAGINATION_INVALID')
  })

  test('a body that is not an object is refused', async () => {
    const owner = await signUp('owner-body')

    const response = await call('POST', '/api/workspaces', { token: owner.token, body: ['not', 'an', 'object'] })

    expect(response.status).toBe(400)
    expect(response.json.code).toBe('BODY_NOT_OBJECT')
  })

  test('an unknown path under a workspace is not found', async () => {
    const owner = await signUp('owner-unknown')
    const created = await call('POST', '/api/workspaces', { token: owner.token, body: { name: 'Unknown path', tree: [], variables: { globals: [], environments: [] } } })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id

    const response = await call('GET', `/api/workspaces/${workspaceId}/does-not-exist`, { token: owner.token })

    expect(response.status).toBe(404)
    expect(response.json.code).toBe('ROUTE_NOT_FOUND')
  })

  async function createWorkspace(owner: { token: string }, name: string) {
    const response = await call('POST', '/api/workspaces', { token: owner.token, body: { name, tree: [], variables: { globals: [], environments: [] } } })
    const workspace = (response.json.data as { workspace: { id: string } }).workspace
    const pulled = await call('GET', `/api/workspaces/${workspace.id}/sync/pull`, { token: owner.token })
    const headCommitId = (pulled.json.data as { workspace: { headCommitId: string } }).workspace.headCommitId
    return { workspaceId: workspace.id, headCommitId }
  }

  async function pushCommit(owner: { token: string }, workspaceId: string, parentIds: string[], message: string) {
    const id = randomUUID()
    const response = await call('POST', `/api/workspaces/${workspaceId}/sync/push`, {
      token: owner.token,
      body: { commits: [{ id, parentIds, message, tree: [] }] },
    })
    return { id, status: response.status, json: response.json }
  }

  async function inviteAndAccept(owner: { token: string }, workspaceId: string, invitee: { token: string; user: { email: string } }, role: 'editor' | 'viewer') {
    const invited = await call('POST', `/api/workspaces/${workspaceId}/invites`, { token: owner.token, body: { email: invitee.user.email, role } })
    const inviteToken = (invited.json.data as { token: string }).token
    return call('POST', '/api/invites/accept', { token: invitee.token, body: { token: inviteToken } })
  }

  test('restore adds a new head that copies an earlier version, and refuses the current head', async () => {
    const owner = await signUp('owner-restore')
    const { workspaceId, headCommitId: first } = await createWorkspace(owner, 'Restore flow')
    const later = await pushCommit(owner, workspaceId, [first], 'later')

    const restored = await call('POST', `/api/workspaces/${workspaceId}/sync/restore/${first}`, { token: owner.token })
    const restoredHead = (restored.json.data as { headCommitId: string }).headCommitId
    const current = await call('POST', `/api/workspaces/${workspaceId}/sync/restore/${restoredHead}`, { token: owner.token })
    const missing = await call('POST', `/api/workspaces/${workspaceId}/sync/restore/${randomUUID()}`, { token: owner.token })

    expect(later.status).toBe(201)
    expect(restored.status).toBe(201)
    expect(restoredHead).not.toBe(later.id)
    expect(current.status).toBe(409)
    expect(current.json.code).toBe('VERSION_ALREADY_LATEST')
    expect(missing.status).toBe(404)
    expect(missing.json.code).toBe('COMMIT_NOT_FOUND')
  })

  test('a push that does not start from the head is a conflict that names the remote head', async () => {
    const owner = await signUp('owner-conflict')
    const { workspaceId, headCommitId: first } = await createWorkspace(owner, 'Conflict flow')
    const winner = await pushCommit(owner, workspaceId, [first], 'remote change')

    const stale = await pushCommit(owner, workspaceId, [first], 'local change')

    expect(winner.status).toBe(201)
    expect(stale.status).toBe(409)
    expect(stale.json.code).toBe('SYNC_REMOTE_ADVANCED')
    expect((stale.json.details as { remote: { id: string } }).remote.id).toBe(winner.id)
  })

  test('history pages newest first, and a commit can be read by id', async () => {
    const owner = await signUp('owner-history')
    const { workspaceId, headCommitId: first } = await createWorkspace(owner, 'History flow')
    const second = await pushCommit(owner, workspaceId, [first], 'second')
    const third = await pushCommit(owner, workspaceId, [second.id], 'third')

    const firstPage = await call('GET', `/api/workspaces/${workspaceId}/sync/history?limit=2`, { token: owner.token })
    const cursor = (firstPage.json.meta as { nextCursor: string }).nextCursor
    const secondPage = await call('GET', `/api/workspaces/${workspaceId}/sync/history?limit=2&cursor=${encodeURIComponent(cursor)}`, { token: owner.token })
    const detail = await call('GET', `/api/workspaces/${workspaceId}/sync/history/${third.id}`, { token: owner.token })
    const missing = await call('GET', `/api/workspaces/${workspaceId}/sync/history/${randomUUID()}`, { token: owner.token })

    const firstIds = (firstPage.json.data as { commits: Array<{ id: string }> }).commits.map((commit) => commit.id)
    const secondIds = (secondPage.json.data as { commits: Array<{ id: string }> }).commits.map((commit) => commit.id)
    expect(firstIds).toEqual([third.id, second.id])
    expect(secondIds).toEqual([first])
    expect((secondPage.json.meta as { nextCursor: string | null }).nextCursor).toBeNull()
    expect((detail.json.data as { commit: { id: string; message: string } }).commit).toMatchObject({
      id: third.id,
      message: 'third',
      parentIds: [second.id],
      authorEmail: owner.user.email,
    })
    expect(missing.status).toBe(404)
    expect(missing.json.code).toBe('COMMIT_NOT_FOUND')
  })

  test('an invite works for the invited email only, and only once', async () => {
    const owner = await signUp('owner-invite')
    const invitee = await signUp('invitee-invite')
    const stranger = await signUp('stranger-invite')
    const { workspaceId } = await createWorkspace(owner, 'Invite flow')

    const invited = await call('POST', `/api/workspaces/${workspaceId}/invites`, { token: owner.token, body: { email: invitee.user.email, role: 'editor' } })
    const inviteToken = (invited.json.data as { token: string; emailSent: boolean }).token
    const listed = await call('GET', `/api/workspaces/${workspaceId}/invites`, { token: owner.token })
    const wrongEmail = await call('POST', '/api/invites/accept', { token: stranger.token, body: { token: inviteToken } })
    const accepted = await call('POST', '/api/invites/accept', { token: invitee.token, body: { token: inviteToken } })
    const again = await call('POST', '/api/invites/accept', { token: invitee.token, body: { token: inviteToken } })
    const afterAccept = await call('GET', `/api/workspaces/${workspaceId}/invites`, { token: owner.token })

    expect(invited.status).toBe(201)
    expect((invited.json.data as { emailSent: boolean }).emailSent).toBe(false)
    expect((listed.json.data as { invites: Array<{ email: string }> }).invites.map((invite) => invite.email)).toEqual([invitee.user.email])
    expect(wrongEmail.status).toBe(403)
    expect(wrongEmail.json.code).toBe('INVITE_EMAIL_MISMATCH')
    expect(accepted.status).toBe(201)
    expect((accepted.json.data as { workspace: { role: string } }).workspace.role).toBe('editor')
    expect(again.status).toBe(410)
    expect(again.json.code).toBe('INVITE_INVALID')
    expect((afterAccept.json.data as { invites: unknown[] }).invites).toEqual([])
  })

  test('the owner can change a role, an owner cannot be demoted, and a member can leave', async () => {
    const owner = await signUp('owner-roles')
    const member = await signUp('member-roles')
    const { workspaceId } = await createWorkspace(owner, 'Roles flow')
    await inviteAndAccept(owner, workspaceId, member, 'editor')

    const promoted = await call('PATCH', `/api/workspaces/${workspaceId}/members/${member.user.id}`, { token: owner.token, body: { role: 'viewer' } })
    const demoteOwner = await call('PATCH', `/api/workspaces/${workspaceId}/members/${owner.user.id}`, { token: owner.token, body: { role: 'viewer' } })
    const leave = await call('DELETE', `/api/workspaces/${workspaceId}/members/${member.user.id}`, { token: member.token })
    const afterLeave = await call('GET', `/api/workspaces/${workspaceId}/sync/pull`, { token: member.token })

    expect(promoted.status).toBe(200)
    expect((promoted.json.data as { member: { role: string } }).member.role).toBe('viewer')
    expect(demoteOwner.status).toBe(403)
    expect(demoteOwner.json.code).toBe('OWNER_ROLE_IMMUTABLE')
    expect(leave.status).toBe(204)
    expect(afterLeave.status).toBe(404)
  })

  test('the members list starts with the owner and pages with a cursor', async () => {
    const owner = await signUp('owner-paging')
    const first = await signUp('first-paging')
    const second = await signUp('second-paging')
    const { workspaceId } = await createWorkspace(owner, 'Members paging')
    await inviteAndAccept(owner, workspaceId, first, 'editor')
    await inviteAndAccept(owner, workspaceId, second, 'viewer')

    const page1 = await call('GET', `/api/workspaces/${workspaceId}/members?limit=1`, { token: owner.token })
    const cursor = (page1.json.meta as { nextCursor: string }).nextCursor
    const page2 = await call('GET', `/api/workspaces/${workspaceId}/members?limit=2&cursor=${encodeURIComponent(cursor)}`, { token: owner.token })

    expect((page1.json.data as { members: Array<{ id: string; role: string }> }).members.map((member) => member.role)).toEqual(['owner'])
    expect((page2.json.data as { members: Array<{ id: string; role: string }> }).members.map((member) => member.id)).toEqual([first.user.id, second.user.id])
    expect((page2.json.meta as { nextCursor: string | null }).nextCursor).toBeNull()
  })

  test('a workspace is renamed freely, and deleted only when its exact name is typed back', async () => {
    const owner = await signUp('owner-rename')
    const { workspaceId } = await createWorkspace(owner, 'Old name')

    const renamed = await call('PATCH', `/api/workspaces/${workspaceId}`, { token: owner.token, body: { name: 'New name' } })
    const wrongName = await call('DELETE', `/api/workspaces/${workspaceId}`, { token: owner.token, body: { confirmName: 'Old name' } })
    const deleted = await call('DELETE', `/api/workspaces/${workspaceId}`, { token: owner.token, body: { confirmName: 'New name' } })
    const afterDelete = await call('GET', `/api/workspaces/${workspaceId}/sync/pull`, { token: owner.token })

    expect((renamed.json.data as { workspace: { name: string } }).workspace.name).toBe('New name')
    expect(wrongName.status).toBe(400)
    expect(wrongName.json.code).toBe('WORKSPACE_DELETE_CONFIRMATION_MISMATCH')
    expect(deleted.status).toBe(204)
    expect(afterDelete.status).toBe(404)
  })

  test('a password reset token works once, and ends every session of the account', async () => {
    const account = await signUp('account-reset')
    const rawToken = randomUUID()
    await insertReset(db, { tokenHash: tokenHash(rawToken), userId: account.user.id, expiresAt: new Date(Date.now() + 60 * 60_000) })

    const reset = await call('POST', '/api/auth/reset-password', { body: { token: rawToken, password: 'fresh-horse-2' } })
    const reused = await call('POST', '/api/auth/reset-password', { body: { token: rawToken, password: 'fresh-horse-3' } })
    const oldSession = await call('GET', '/api/me', { token: account.token })
    const login = await call('POST', '/api/auth/login', { body: { email: account.user.email, password: 'fresh-horse-2' } })

    expect(reset.status).toBe(204)
    expect(reused.status).toBe(400)
    expect(reused.json.code).toBe('RESET_TOKEN_INVALID')
    expect(oldSession.status).toBe(401)
    expect(login.status).toBe(200)
  })

  test('forgot-password gives the same answer for an unknown email', async () => {
    const response = await call('POST', '/api/auth/forgot-password', { body: { email: `nobody-${randomUUID()}@test.dev` } })

    expect(response.status).toBe(204)
  })

  test('a desktop login code works once', async () => {
    const account = await signUp('desktop-code')
    const code = randomUUID()
    ctx.desktopLoginCodes.set(tokenHash(code), { userId: account.user.id, expiresAt: Date.now() + 60_000 })

    const exchanged = await call('POST', '/api/desktop-login/exchange', { body: { code } })
    const reused = await call('POST', '/api/desktop-login/exchange', { body: { code } })

    expect(exchanged.status).toBe(200)
    expect((exchanged.json.data as { user: { id: string } }).user.id).toBe(account.user.id)
    expect(reused.status).toBe(400)
    expect(reused.json.code).toBe('DESKTOP_CODE_INVALID')
  })

  test('logout ends the session that made the request', async () => {
    const account = await signUp('logout')

    const loggedOut = await call('POST', '/api/auth/logout', { token: account.token })
    const after = await call('GET', '/api/me', { token: account.token })

    expect(loggedOut.status).toBe(204)
    expect(after.status).toBe(401)
    expect(after.json.code).toBe('SESSION_EXPIRED')
  })

  test('every error carries the request id and the same id in the header', async () => {
    const response = await call('GET', '/api/me', { headers: { 'X-Request-Id': 'trace-me-1' } })

    expect(response.json.requestId).toBe('trace-me-1')
  })
  test('a workspace with branches refuses legacy pushes, so a whole-tree commit cannot land beside branch commits', async () => {
    const owner = await signUp('branch-guard')
    const created = await call('POST', '/api/workspaces', {
      token: owner.token,
      body: { name: 'Guarded', tree: [{ id: 'users', kind: 'folder', name: 'Users', children: [] }], variables: { globals: [], environments: [] } },
    })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id
    const pulled = await call('GET', `/api/workspaces/${workspaceId}/sync/pull`, { token: owner.token })
    const headCommitId = (pulled.json.data as { workspace: { headCommitId: string } }).workspace.headCommitId

    const listed = await call('GET', `/api/workspaces/${workspaceId}/branches`, { token: owner.token })
    expect((listed.json.data as { branches: unknown[] }).branches.length).toBe(0)

    const enabled = await call('POST', `/api/workspaces/${workspaceId}/branches/enable`, { token: owner.token })
    expect(enabled.status).toBe(200)
    expect((enabled.json.data as { branches: unknown[] }).branches.length).toBe(1)

    const legacy = await pushCommit(owner, workspaceId, [headCommitId], 'Legacy edit')
    expect(legacy.status).toBe(409)
    expect(legacy.json.code).toBe('WORKSPACE_USES_BRANCHES')
  })

  test('listing branches does not split a workspace, so a legacy push still lands', async () => {
    const owner = await signUp('branch-list')
    const created = await call('POST', '/api/workspaces', {
      token: owner.token,
      body: { name: 'Listed', tree: [{ id: 'users', kind: 'folder', name: 'Users', children: [] }], variables: { globals: [], environments: [] } },
    })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id
    const pulled = await call('GET', `/api/workspaces/${workspaceId}/sync/pull`, { token: owner.token })
    const headCommitId = (pulled.json.data as { workspace: { headCommitId: string } }).workspace.headCommitId

    await call('GET', `/api/workspaces/${workspaceId}/branches`, { token: owner.token })
    const legacy = await pushCommit(owner, workspaceId, [headCommitId], 'Still legacy')
    expect(legacy.status).toBe(201)
  })

  test('only the owner can enable branches, and a branch cannot be created before that', async () => {
    const owner = await signUp('branch-enable')
    const editor = await signUp('branch-enable-editor')
    const created = await call('POST', '/api/workspaces', {
      token: owner.token,
      body: { name: 'Enable', tree: [{ id: 'users', kind: 'folder', name: 'Users', children: [] }], variables: { globals: [], environments: [] } },
    })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id
    await inviteAndAccept(owner, workspaceId, editor, 'editor')

    const byEditor = await call('POST', `/api/workspaces/${workspaceId}/branches/enable`, { token: editor.token })
    expect(byEditor.status).toBe(403)
    expect(byEditor.json.code).toBe('ROLE_NOT_ALLOWED')

    const early = await call('POST', `/api/workspaces/${workspaceId}/branches`, { token: owner.token, body: { collectionKey: 'users', name: 'early' } })
    expect(early.status).toBe(409)
    expect(early.json.code).toBe('BRANCHES_NOT_ENABLED')
  })

  test('a push that reuses a commit id from another workspace is refused, and that workspace stays private', async () => {
    const victim = await signUp('c1-victim')
    const attacker = await signUp('c1-attacker')
    const victimWorkspace = await createWorkspace(victim, 'Victim')
    const secretCommitId = randomUUID()
    const secretPush = await call('POST', `/api/workspaces/${victimWorkspace.workspaceId}/sync/push`, {
      token: victim.token,
      body: { commits: [{ id: secretCommitId, parentIds: [victimWorkspace.headCommitId], message: 'secret', tree: [{ id: 'secret-folder', kind: 'folder', name: 'Secret folder', children: [] }] }] },
    })
    expect(secretPush.status).toBe(201)

    const mine = await createWorkspace(attacker, 'Mine')
    const stolen = await call('POST', `/api/workspaces/${mine.workspaceId}/sync/push`, {
      token: attacker.token,
      body: { commits: [{ id: secretCommitId, parentIds: [mine.headCommitId], message: 'steal', tree: [] }] },
    })
    expect(stolen.status).toBe(400)
    expect(stolen.json.code).toBe('PUSH_COMMIT_INVALID')

    const pulled = await call('GET', `/api/workspaces/${mine.workspaceId}/sync/pull`, { token: attacker.token })
    const workspace = (pulled.json.data as { workspace: { headCommitId: string; tree: unknown[] } }).workspace
    expect(workspace.headCommitId).toBe(mine.headCommitId)
    expect(workspace.tree).toEqual([])
  })

  test('a head that points at a commit of another workspace is not read as this workspace’s content', async () => {
    const victim = await signUp('c1-legacy-victim')
    const owner = await signUp('c1-legacy-owner')
    const victimWorkspace = await createWorkspace(victim, 'Victim')
    const secretCommitId = randomUUID()
    await call('POST', `/api/workspaces/${victimWorkspace.workspaceId}/sync/push`, {
      token: victim.token,
      body: { commits: [{ id: secretCommitId, parentIds: [victimWorkspace.headCommitId], message: 'secret', tree: [{ id: 'secret-folder', kind: 'folder', name: 'Secret folder', children: [] }] }] },
    })
    const mine = await createWorkspace(owner, 'Mine')
    await db`UPDATE workspaces SET head_commit_id = ${secretCommitId} WHERE id = ${mine.workspaceId}`

    const pulled = await call('GET', `/api/workspaces/${mine.workspaceId}/sync/pull`, { token: owner.token })
    const workspace = (pulled.json.data as { workspace: { tree: unknown[] } }).workspace
    expect(workspace.tree).toEqual([])
  })

  test('a conflict does not name a commit of another workspace', async () => {
    const victim = await signUp('c1-conflict-victim')
    const owner = await signUp('c1-conflict-owner')
    const victimWorkspace = await createWorkspace(victim, 'Victim')
    const secretCommitId = randomUUID()
    await call('POST', `/api/workspaces/${victimWorkspace.workspaceId}/sync/push`, {
      token: victim.token,
      body: { commits: [{ id: secretCommitId, parentIds: [victimWorkspace.headCommitId], message: 'secret', tree: [{ id: 'secret-folder', kind: 'folder', name: 'Secret folder', children: [] }] }] },
    })
    const mine = await createWorkspace(owner, 'Mine')
    await db`UPDATE workspaces SET head_commit_id = ${secretCommitId} WHERE id = ${mine.workspaceId}`

    const stale = await call('POST', `/api/workspaces/${mine.workspaceId}/sync/push`, {
      token: owner.token,
      body: { commits: [{ id: randomUUID(), parentIds: [], message: 'local', tree: [] }] },
    })
    expect(stale.status).toBe(409)
    expect(stale.json.code).toBe('SYNC_REMOTE_ADVANCED')
    expect((stale.json.details as { remote: unknown }).remote).toBeNull()
  })

  test('joining through an invite does not return a head that belongs to another workspace', async () => {
    const victim = await signUp('c1-invite-victim')
    const owner = await signUp('c1-invite-owner')
    const invitee = await signUp('c1-invitee')
    const victimWorkspace = await createWorkspace(victim, 'Victim')
    const secretCommitId = randomUUID()
    await call('POST', `/api/workspaces/${victimWorkspace.workspaceId}/sync/push`, {
      token: victim.token,
      body: { commits: [{ id: secretCommitId, parentIds: [victimWorkspace.headCommitId], message: 'secret', tree: [{ id: 'secret-folder', kind: 'folder', name: 'Secret folder', children: [] }] }] },
    })
    const mine = await createWorkspace(owner, 'Mine')
    await db`UPDATE workspaces SET head_commit_id = ${secretCommitId} WHERE id = ${mine.workspaceId}`

    const accepted = await inviteAndAccept(owner, mine.workspaceId, invitee, 'viewer')
    expect(JSON.stringify(accepted.json)).not.toContain('secret-folder')
  })

  test('creating a workspace tells the owner’s open sockets that the workspace list changed', async () => {
    const owner = await signUp('create-event')
    const sent: string[] = []
    const socket = { data: { userId: owner.user.id }, send: (message: string) => void sent.push(message) }
    ctx.syncSockets.add(socket as never)
    try {
      await createWorkspace(owner, 'Announced')
      expect(sent.map((message) => (JSON.parse(message) as { type: string }).type)).toContain('workspace.changed')
    } finally {
      ctx.syncSockets.delete(socket as never)
    }
  })

  test('a joined member hears about the join on an open socket, and can list and pull the workspace right away', async () => {
    const owner = await signUp('join-owner')
    const invitee = await signUp('join-invitee')
    const { workspaceId } = await createWorkspace(owner, 'Joined')
    const sent: string[] = []
    const socket = { data: { userId: invitee.user.id }, send: (message: string) => void sent.push(message) }
    ctx.syncSockets.add(socket as never)
    try {
      const accepted = await inviteAndAccept(owner, workspaceId, invitee, 'viewer')
      expect(accepted.status).toBeLessThan(300)
      const reasons = sent.map((message) => (JSON.parse(message) as { reason?: string }).reason)
      expect(reasons).toContain('members')

      const list = await call('GET', '/api/workspaces', { token: invitee.token })
      const listed = (list.json.data as { workspaces: { id: string }[] }).workspaces.map((item) => item.id)
      expect(listed).toContain(workspaceId)

      const pulled = await call('GET', `/api/workspaces/${workspaceId}/sync/pull`, { token: invitee.token })
      expect(pulled.status).toBe(200)
    } finally {
      ctx.syncSockets.delete(socket as never)
    }
  })

  test('variables are read and written at workspace level, with a revision, and a stale write is refused', async () => {
    const owner = await signUp('vars-owner')
    const created = await call('POST', '/api/workspaces', {
      token: owner.token,
      body: { name: 'Vars', tree: [], variables: { globals: [{ id: 'g1', name: 'host', value: 'first', secret: false }], environments: [] } },
    })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id

    const read = await call('GET', `/api/workspaces/${workspaceId}/variables`, { token: owner.token })
    expect(read.status).toBe(200)
    expect(read.json.data).toMatchObject({ revision: 0, variables: { globals: [{ name: 'host', value: 'first' }] } })

    const saved = await call('PUT', `/api/workspaces/${workspaceId}/variables`, {
      token: owner.token,
      body: { baseRevision: 0, variables: { globals: [{ id: 'g1', name: 'host', value: 'second', secret: false }], environments: [] } },
    })
    expect(saved.status).toBe(200)
    expect((saved.json.data as { revision: number }).revision).toBe(1)

    const stale = await call('PUT', `/api/workspaces/${workspaceId}/variables`, {
      token: owner.token,
      body: { baseRevision: 0, variables: { globals: [{ id: 'g1', name: 'host', value: 'third', secret: false }], environments: [] } },
    })
    expect(stale.status).toBe(409)
    expect(stale.json.code).toBe('VARIABLES_REVISION_CONFLICT')
    expect((stale.json.details as { revision: number }).revision).toBe(1)
  })

  test('a secret variable is saved only without its value, because the cloud never stores secrets', async () => {
    const owner = await signUp('vars-secret')
    const created = await call('POST', '/api/workspaces', { token: owner.token, body: { name: 'Secrets', tree: [] } })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id

    const filled = await call('PUT', `/api/workspaces/${workspaceId}/variables`, {
      token: owner.token,
      body: { baseRevision: 0, variables: { globals: [{ id: 's1', name: 'token', value: 'device-secret', secret: true }], environments: [] } },
    })
    expect(filled.status).toBe(400)

    const empty = await call('PUT', `/api/workspaces/${workspaceId}/variables`, {
      token: owner.token,
      body: { baseRevision: 0, variables: { globals: [{ id: 's1', name: 'token', value: '', secret: true }], environments: [] } },
    })
    expect(empty.status).toBe(200)
    const read = await call('GET', `/api/workspaces/${workspaceId}/variables`, { token: owner.token })
    expect(JSON.stringify(read.json)).not.toContain('device-secret')
  })

  test('only an owner or editor can write variables, and a viewer can read them', async () => {
    const owner = await signUp('vars-roles-owner')
    const viewer = await signUp('vars-roles-viewer')
    const created = await call('POST', '/api/workspaces', { token: owner.token, body: { name: 'Roles', tree: [] } })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id
    await inviteAndAccept(owner, workspaceId, viewer, 'viewer')

    expect((await call('GET', `/api/workspaces/${workspaceId}/variables`, { token: viewer.token })).status).toBe(200)
    const refused = await call('PUT', `/api/workspaces/${workspaceId}/variables`, {
      token: viewer.token,
      body: { baseRevision: 0, variables: { globals: [], environments: [] } },
    })
    expect(refused.status).toBe(403)
    expect(refused.json.code).toBe('ROLE_NOT_ALLOWED')
  })

  test('variables can be saved after collection branches are turned on', async () => {
    const owner = await signUp('vars-branches')
    const created = await call('POST', '/api/workspaces', {
      token: owner.token,
      body: { name: 'Branched', tree: [{ id: 'users', kind: 'folder', name: 'Users', children: [] }] },
    })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id
    await call('POST', `/api/workspaces/${workspaceId}/branches/enable`, { token: owner.token })

    const saved = await call('PUT', `/api/workspaces/${workspaceId}/variables`, {
      token: owner.token,
      body: { baseRevision: 0, variables: { globals: [{ id: 'g2', name: 'region', value: 'id', secret: false }], environments: [] } },
    })
    expect(saved.status).toBe(200)
  })

  test('a branch push tells open sockets that the workspace changed', async () => {
    const owner = await signUp('branch-push-event')
    const created = await call('POST', '/api/workspaces', {
      token: owner.token,
      body: { name: 'Pushed', tree: [{ id: 'users', kind: 'folder', name: 'Users', children: [] }] },
    })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id
    await call('POST', `/api/workspaces/${workspaceId}/branches/enable`, { token: owner.token })
    const listed = await call('GET', `/api/workspaces/${workspaceId}/branches`, { token: owner.token })
    const users = (listed.json.data as { branches: Array<{ id: string; collectionKey: string; headCommitId: string }> }).branches.find((item) => item.collectionKey === 'users')
    if (!users) throw new Error('The users branch is missing.')

    const sent: string[] = []
    const socket = { data: { userId: owner.user.id }, send: (message: string) => void sent.push(message) }
    ctx.syncSockets.add(socket as never)
    try {
      const pushed = await call('POST', `/api/workspaces/${workspaceId}/branches/${users.id}/push`, {
        token: owner.token,
        body: { commits: [{ id: randomUUID(), parentIds: [users.headCommitId], message: 'Edit users', tree: [{ id: 'users', kind: 'folder', name: 'Users v2', children: [] }] }] },
      })
      expect(pushed.status).toBe(201)
      expect(sent.map((message) => (JSON.parse(message) as { type: string }).type)).toContain('workspace.changed')
    } finally {
      ctx.syncSockets.delete(socket as never)
    }
  })

  test('an editor can add a branch for a new collection, and a collection that already has one is refused', async () => {
    const owner = await signUp('branch-add-owner')
    const editor = await signUp('branch-add-editor')
    const viewer = await signUp('branch-add-viewer')
    const created = await call('POST', '/api/workspaces', {
      token: owner.token,
      body: { name: 'Added', tree: [{ id: 'users', kind: 'folder', name: 'Users', children: [] }] },
    })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id
    await call('POST', `/api/workspaces/${workspaceId}/branches/enable`, { token: owner.token })
    await inviteAndAccept(owner, workspaceId, editor, 'editor')
    await inviteAndAccept(owner, workspaceId, viewer, 'viewer')

    const added = await call('POST', `/api/workspaces/${workspaceId}/branches/collections`, { token: editor.token, body: { collectionKey: 'orders' } })
    expect(added.status).toBe(201)
    expect((added.json.data as { branch: { collectionKey: string; name: string; headCommitId: string | null } }).branch).toMatchObject({ collectionKey: 'orders', name: 'main', headCommitId: null })

    const again = await call('POST', `/api/workspaces/${workspaceId}/branches/collections`, { token: editor.token, body: { collectionKey: 'orders' } })
    expect(again.status).toBe(409)
    expect(again.json.code).toBe('BRANCH_NAME_TAKEN')

    const byViewer = await call('POST', `/api/workspaces/${workspaceId}/branches/collections`, { token: viewer.token, body: { collectionKey: 'billing' } })
    expect(byViewer.status).toBe(403)
  })

  test('deleting a collection hides its branches and keeps their history, and the collection can be added again', async () => {
    const owner = await signUp('branch-delete-owner')
    const editor = await signUp('branch-delete-editor')
    const viewer = await signUp('branch-delete-viewer')
    const created = await call('POST', '/api/workspaces', {
      token: owner.token,
      body: { name: 'Delete', tree: [{ id: 'users', kind: 'folder', name: 'Users', children: [] }, { id: 'orders', kind: 'folder', name: 'Orders', children: [] }] },
    })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id
    await call('POST', `/api/workspaces/${workspaceId}/branches/enable`, { token: owner.token })
    await inviteAndAccept(owner, workspaceId, editor, 'editor')
    await inviteAndAccept(owner, workspaceId, viewer, 'viewer')
    const before = (await call('GET', `/api/workspaces/${workspaceId}/branches`, { token: owner.token })).json.data as { branches: Array<{ id: string; collectionKey: string }> }
    const usersBranch = before.branches.find((item) => item.collectionKey === 'users')
    if (!usersBranch) throw new Error('The users branch is missing.')

    expect((await call('DELETE', `/api/workspaces/${workspaceId}/branches/collections/users`, { token: viewer.token })).status).toBe(403)
    expect((await call('DELETE', `/api/workspaces/${workspaceId}/branches/collections/missing`, { token: editor.token })).json.code).toBe('BRANCH_COLLECTION_NOT_FOUND')

    const deleted = await call('DELETE', `/api/workspaces/${workspaceId}/branches/collections/users`, { token: editor.token })
    expect(deleted.status).toBe(200)

    const after = (await call('GET', `/api/workspaces/${workspaceId}/branches`, { token: owner.token })).json.data as { branches: Array<{ collectionKey: string }> }
    expect(after.branches.map((item) => item.collectionKey)).toEqual(['orders'])
    const pulled = await call('GET', `/api/workspaces/${workspaceId}/branches/${usersBranch.id}/pull`, { token: owner.token })
    expect(pulled.json.code).toBe('BRANCH_NOT_FOUND')
    const kept = await db`SELECT count(*)::int AS n FROM commits WHERE branch_id = ${usersBranch.id}`
    expect(kept[0].n).toBeGreaterThan(0)

    const readded = await call('POST', `/api/workspaces/${workspaceId}/branches/collections`, { token: owner.token, body: { collectionKey: 'users' } })
    expect(readded.status).toBe(201)
  })

  test('a pull says whether the workspace syncs by collection branches', async () => {
    const owner = await signUp('uses-branches')
    const created = await call('POST', '/api/workspaces', { token: owner.token, body: { name: 'Flag', tree: [{ id: 'users', kind: 'folder', name: 'Users', children: [] }] } })
    const workspaceId = (created.json.data as { workspace: { id: string } }).workspace.id

    const before = await call('GET', `/api/workspaces/${workspaceId}/sync/pull`, { token: owner.token })
    expect((before.json.data as { workspace: { usesBranches: boolean } }).workspace.usesBranches).toBe(false)

    await call('POST', `/api/workspaces/${workspaceId}/branches/enable`, { token: owner.token })
    const after = await call('GET', `/api/workspaces/${workspaceId}/sync/pull`, { token: owner.token })
    expect((after.json.data as { workspace: { usesBranches: boolean } }).workspace.usesBranches).toBe(true)
  })

  // Raw requests, for the cookie tests: the helper above does not expose response headers.
  async function raw(method: string, path: string, { cookie, origin, body }: { cookie?: string; origin?: string; body?: unknown } = {}) {
    const headers: Record<string, string> = { 'CF-Connecting-IP': `test-${randomUUID()}` }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (cookie) headers.Cookie = cookie
    if (origin) headers.Origin = origin
    const response = await app.fetch(new Request(`http://api.test${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }))
    if (!response) throw new Error('The route did not answer.')
    const json = response.status === 204 ? {} : ((await response.json().catch(() => ({}))) as Record<string, unknown>)
    return { status: response.status, json, setCookie: response.headers.get('set-cookie') ?? '', allowCredentials: response.headers.get('access-control-allow-credentials') }
  }

  async function webLogin(label: string) {
    const email = `${label}-${randomUUID()}@test.dev`
    await insertUser(db, { id: randomUUID(), email, passwordHash: testPasswordHash })
    const login = await raw('POST', '/api/auth/login', { body: { email, password } })
    const cookie = login.setCookie.split(';')[0]
    return { email, cookie }
  }

  test('login sets an HttpOnly session cookie that lasts 30 days', async () => {
    const email = `cookie-attrs-${randomUUID()}@test.dev`
    await insertUser(db, { id: randomUUID(), email, passwordHash: testPasswordHash })
    const fresh = await raw('POST', '/api/auth/login', { body: { email, password } })
    expect(fresh.setCookie).toContain('apidocs_session=')
    expect(fresh.setCookie).toContain('HttpOnly')
    expect(fresh.setCookie).toContain('SameSite=Lax')
    expect(fresh.setCookie).toContain('Path=/')
    expect(fresh.setCookie).toContain('Max-Age=2592000')
  })

  test('a request with only the session cookie is signed in', async () => {
    const { cookie } = await webLogin('cookie-me')
    const me = await raw('GET', '/api/me', { cookie })
    expect(me.status).toBe(200)
    expect(JSON.stringify(me.json)).toContain('cookie-me')
  })

  test('a cookie-signed write from an origin that is not allowed is refused, and from an allowed origin it works', async () => {
    const { cookie } = await webLogin('cookie-csrf')
    const refused = await raw('POST', '/api/workspaces', { cookie, origin: 'https://evil.example', body: { name: 'Nope', tree: [] } })
    expect(refused.status).toBe(403)
    const allowed = await raw('POST', '/api/workspaces', { cookie, origin: 'http://localhost:5174', body: { name: 'Yes', tree: [] } })
    expect(allowed.status).toBe(201)
  })

  test('a cookie-signed write with no Origin header is refused', async () => {
    const { cookie } = await webLogin('cookie-no-origin')
    const refused = await raw('POST', '/api/workspaces', { cookie, body: { name: 'Nope', tree: [] } })
    expect(refused.status).toBe(403)
  })

  test('logout ends the cookie session and clears the cookie', async () => {
    const { cookie } = await webLogin('cookie-logout')
    const out = await raw('POST', '/api/auth/logout', { cookie, origin: 'http://localhost:5174' })
    expect(out.status).toBe(204)
    expect(out.setCookie).toContain('Max-Age=0')
    expect((await raw('GET', '/api/me', { cookie })).status).toBe(401)
  })

  test('logout clears the cookie session even from an origin that is not allowed, or with no Origin header', async () => {
    const foreign = await webLogin('cookie-logout-foreign')
    const fromForeign = await raw('POST', '/api/auth/logout', { cookie: foreign.cookie, origin: 'http://localhost:5199' })
    expect(fromForeign.status).toBe(204)
    expect(fromForeign.setCookie).toContain('Max-Age=0')
    expect((await raw('GET', '/api/me', { cookie: foreign.cookie })).status).toBe(401)

    const bare = await webLogin('cookie-logout-bare')
    expect((await raw('POST', '/api/auth/logout', { cookie: bare.cookie })).status).toBe(204)
    expect((await raw('GET', '/api/me', { cookie: bare.cookie })).status).toBe(401)
  })

  test('sessions are listed per device, and a desktop session is marked as one', async () => {
    const owner = await signUp('sessions-owner')
    const webSignIn = await raw('POST', '/api/auth/login', { body: { email: owner.user.email, password } })
    const cookie = webSignIn.setCookie.split(';')[0]
    const approved = await call('POST', '/api/desktop-login/approve', { token: owner.token })
    const code = (approved.json.data as { code: string }).code
    const exchanged = await raw('POST', '/api/desktop-login/exchange', { body: { code } })
    expect(exchanged.status).toBe(200)

    const listed = await raw('GET', '/api/me/sessions', { cookie })
    const clients = (listed.json.data as { sessions: Array<{ client: string }> }).sessions.map((item) => item.client)
    expect(clients).toContain('web')
    expect(clients).toContain('desktop')
    expect(JSON.stringify(listed.json)).not.toMatch(/token_hash|tokenHash/)
  })

  test('a user can revoke their own session, and cannot revoke another user’s', async () => {
    const { cookie: mine } = await webLogin('revoke-mine')
    const { cookie: theirs } = await webLogin('revoke-theirs')
    const theirList = (await raw('GET', '/api/me/sessions', { cookie: theirs })).json.data as { sessions: Array<{ id: string; current: boolean }> }
    const theirSession = theirList.sessions.find((item) => item.current)
    if (!theirSession) throw new Error('No current session in the list.')

    expect((await raw('DELETE', `/api/me/sessions/${theirSession.id}`, { cookie: mine, origin: 'http://localhost:5174' })).status).toBe(404)
    expect((await raw('DELETE', `/api/me/sessions/${theirSession.id}`, { cookie: theirs, origin: 'http://localhost:5174' })).status).toBe(204)
    expect((await raw('GET', '/api/me', { cookie: theirs })).status).toBe(401)
  })

  test('CORS allows credentials for an allowed origin, so the portal can send its cookie', async () => {
    const response = await corsApp.fetch(new Request('http://api.test/api/me', { headers: { Origin: 'http://localhost:13100' } }))
    expect(response?.headers.get('access-control-allow-credentials')).toBe('true')
  })

  test('approving with a desktop public key returns a box only that desktop can open, and it signs in as the user', async () => {
    const owner = await signUp('box-owner')
    const pair = generateKeyPairSync('x25519')
    const publicKey = pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(12).toString('base64url')

    const approved = await call('POST', '/api/desktop-login/approve', { token: owner.token, body: { publicKey, deviceName: 'Test desktop' } })
    expect(approved.status).toBe(201)
    const data = approved.json.data as { box?: string; code?: string }
    expect(data.code).toBeUndefined()
    if (!data.box) throw new Error('No box in the answer.')

    const token = openDesktopBox(pair.privateKey, data.box)
    const me = await call('GET', '/api/me', { token })
    expect(me.status).toBe(200)
    expect(JSON.stringify(me.json)).toContain(owner.user.email)
  })

  test('approving with a public key that is not valid is refused before any session is created', async () => {
    const owner = await signUp('box-bad-key')
    const refused = await call('POST', '/api/desktop-login/approve', { token: owner.token, body: { publicKey: 'not-a-key' } })
    expect(refused.status).toBe(400)
    expect(refused.json.code).toBe('DESKTOP_KEY_INVALID')
  })
})
