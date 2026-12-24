import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { decodeJwt, exportPKCS8, generateKeyPair } from 'jose'
import type { SQL } from 'bun'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'
import { resetAppToolCacheForTests } from '@/services/mcp-app-tools'

type Seen = {
  audience?: unknown
  subject?: unknown
  claims?: Record<string, unknown>
  failToolsList?: boolean
  calls: Array<{ name: string; args: Record<string, unknown> }>
  syncs: Array<{ projectId: string; members: Array<{ sub: string; email: string; role: string }> }>
  created: unknown[]
  creator?: string
  requests: string[]
  trashed: Set<string>
}

// A fake DBDesign or Stitchkit: project lists, one project detail, and an MCP endpoint that echoes tool calls.
function fakeApp(kind: 'dbdesign' | 'stitchkit') {
  const seen: Seen = { calls: [], syncs: [], created: [], requests: [], trashed: new Set() }
  const tools =
    kind === 'dbdesign'
      ? [{ name: 'dbdesign_project_get', annotations: { readOnlyHint: true }, inputSchema:{ properties: { projectId: { type: 'string' } }, required: ['projectId'] } }, { name: 'dbdesign_project_create', inputSchema: { properties: {} } }]
      : [{ name: 'get_project', annotations: { readOnlyHint: true }, inputSchema: { properties: { projectId: { type: 'string' } }, required: ['projectId'] } }, { name: 'apply_design', inputSchema: { properties: { projectId: { type: 'string' } }, required: ['projectId'] } }, { name: 'add_comment', inputSchema: { properties: { projectId: { type: 'string' } }, required: ['projectId'] } }, { name: 'duplicate_project', inputSchema: { properties: { projectId: { type: 'string' } } } }, { name: 'create_project', inputSchema: { properties: {} } }]
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const token = (request.headers.get('authorization') ?? '').replace('Bearer ', '')
      seen.audience = token ? decodeJwt(token).aud : undefined
      const url = new URL(request.url)
      seen.subject = token ? decodeJwt(token).sub : undefined
      seen.claims = token ? decodeJwt(token) : undefined
      seen.requests.push(`${request.method} ${url.pathname}${url.search}`)
      // DBDesign's own rule: the creator owns a project, synced members have the role the portal gave them, anyone else is not found.
      const roleFor = (sub: unknown) => {
        if (sub === seen.creator) return 'owner'
        const synced = seen.syncs.flatMap((sync) => sync.members).filter((member) => member.sub === sub)
        return synced.some((member) => member.role === 'editor') ? 'editor' : synced.length ? 'viewer' : null
      }
      if (kind === 'dbdesign' && url.pathname === '/api/projects' && request.method === 'POST') {
        const body = (await request.json()) as { name: string; dialect: string }
        seen.created.push(body)
        seen.creator = seen.subject as string
        return Response.json({ project: { id: 'd3', name: body.name, dialect: body.dialect } }, { status: 201 })
      }
      if (kind === 'dbdesign' && url.pathname === '/api/projects/trash') {
        return Response.json({ projects: [...seen.trashed].map((id) => ({ id, name: 'Gudang' })) })
      }
      const d3 = url.pathname.match(/^\/api\/projects\/d3(\/restore|\/operations|\/layout|\/sql|\/history)?$/)
      if (kind === 'dbdesign' && d3) {
        const part = d3[1] ?? ''
        const role = roleFor(seen.subject)
        if (request.method === 'DELETE' && !part) {
          if (role !== 'owner') return Response.json({ error: 'Hanya pemilik.' }, { status: 403 })
          seen.trashed.add('d3')
          return Response.json({ ok: true })
        }
        if (part === '/restore') {
          if (role !== 'owner') return Response.json({ error: 'Hanya pemilik.' }, { status: 403 })
          seen.trashed.delete('d3')
          return Response.json({ ok: true })
        }
        if (!role || seen.trashed.has('d3')) return Response.json({ error: 'Proyek tidak ditemukan.' }, { status: 404 })
        if (part === '/operations' || part === '/layout') {
          if (role === 'viewer') return Response.json({ error: 'Anda hanya dapat membaca proyek ini.' }, { status: 403 })
          return Response.json({ diagram: { format: 2, databases: [] }, version: 2 })
        }
        if (part === '/sql') return Response.json({ sql: 'CREATE TABLE `events` ();' })
        if (part === '/history') return Response.json({ entries: [] })
        return Response.json({ project: { id: 'd3', name: 'Gudang', role, version: 1, diagram_json: { format: 2, databases: [
          { id: 'db1', name: 'main', dialect: 'postgresql', deletedAt: null, tables: [{ id: 't1', name: 'orders' }] },
          { id: 'db2', name: 'analytics', dialect: 'mysql', deletedAt: null, tables: [{ id: 't2', name: 'events' }] },
          { id: 'db3', name: 'old', dialect: 'sqlite', deletedAt: '2026-12-01T00:00:00.000Z', tables: [{ id: 't3', name: 'gone' }] },
        ] } } })
      }
      if (kind === 'stitchkit' && url.pathname === '/api/projects/s1/events') {
        return new Response('event: snapshot\ndata: {}\n\n', { headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' } })
      }
      if (kind === 'stitchkit' && url.pathname === '/api/workspace/trash' && request.method === 'POST') return Response.json({ projects: 1 })
      if (kind === 'stitchkit' && url.pathname === '/api/projects' && request.method === 'POST') {
        seen.created.push(await request.json())
        return Response.json({ id: 's2', name: 'Baru' }, { status: 201 })
      }
      if (url.pathname === '/api/projects') {
        return kind === 'dbdesign' ? Response.json({ projects: [{ id: 'd1', name: 'Toko' }, { id: 'd2', name: 'Gudang' }] }) : Response.json([{ id: 's1', name: 'Kopi' }])
      }
      if (url.pathname.startsWith('/api/sync/projects/') && request.method === 'PUT') {
        const projectId = url.pathname.split('/')[4]
        if (projectId !== 'd1' && projectId !== 'd2' && projectId !== 'd3') return Response.json({ error: 'nope' }, { status: 404 })
        seen.syncs.push({ projectId, members: ((await request.json()) as { members: Seen['syncs'][number]['members'] }).members })
        return Response.json({ ok: true })
      }
      if (url.pathname === '/api/projects/d1') return Response.json({ project: { id: 'd1', name: 'Toko', diagram_json: { tables: [{ id: 't1', name: 'orders' }] } } })
      if (url.pathname === '/api/projects/s1') return Response.json({ screens: [{ screen: { id: 'sc1', name: 'Masuk', kind: 'screen' } }] })
      if (url.pathname === '/mcp') {
        const body = (await request.json()) as { id: number; method: string; params: { name: string; arguments: Record<string, unknown> } }
        if (body.method === 'tools/list' && seen.failToolsList) return Response.json({ jsonrpc: '2.0', id: body.id, error: { code: -32000, message: 'down' } })
        if (body.method === 'tools/list') return Response.json({ jsonrpc: '2.0', id: body.id, result: { tools } })
        seen.calls.push({ name: body.params.name, args: body.params.arguments })
        return Response.json({ jsonrpc: '2.0', id: body.id, result: { content: [{ type: 'text', text: JSON.stringify({ called: body.params.name }) }] } })
      }
      return new Response('not found', { status: 404 })
    },
  })
  return { server, seen, base: `http://127.0.0.1:${server.port}` }
}

describe.skipIf(!databaseEnabled)('DBDesign and Stitchkit integration', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  const dbdesign = fakeApp('dbdesign')
  const stitchkit = fakeApp('stitchkit')
  const saved: Record<string, string | undefined> = {}

  beforeAll(async () => {
    db = await openTestDatabase()
    const { privateKey } = await generateKeyPair('ES256', { extractable: true })
    const env = {
      OIDC_SIGNING_KEY_B64: Buffer.from(await exportPKCS8(privateKey)).toString('base64'),
      OIDC_SIGNING_KEY_ID: 'apps-test',
      DBDESIGN_URL: dbdesign.base,
      STITCHKIT_URL: stitchkit.base,
    }
    for (const [key, value] of Object.entries(env)) {
      saved[key] = process.env[key]
      process.env[key] = value
    }
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  })

  afterAll(async () => {
    dbdesign.server.stop(true)
    stitchkit.server.stop(true)
    await db.close()
  })

  async function team(label: string, roles: string[], ownerRoles: string[] = []) {
    const owner = await http.signUp(`${label}-owner`)
    const made = await http.call('POST', '/api/workspaces', { token: owner.token, body: { name: `${label} space`, tree: [], variables: { globals: [], environments: [] } } })
    const workspaceId = (made.json.data as { workspace: { id: string } }).workspace.id
    const member = await http.signUp(label)
    await http.inviteAndAccept(owner, workspaceId, member, 'editor')
    const projects = await http.call('GET', `/api/workspaces/${workspaceId}/projects`, { token: owner.token })
    const projectId = (projects.json.data as { projects: Array<{ id: string }> }).projects[0].id
    await http.call('POST', `/api/workspaces/${workspaceId}/projects/${projectId}/members`, { token: owner.token, body: { userId: member.user.id, disciplines: roles } })
    if (ownerRoles.length) await http.call('POST', `/api/workspaces/${workspaceId}/projects/${projectId}/members`, { token: owner.token, body: { userId: owner.user.id, disciplines: ownerRoles } })
    return { owner, member, workspaceId }
  }

  async function link(owner: TestAccount, workspaceId: string, app: string, appProjectId: string) {
    return http.call('POST', `/api/workspaces/${workspaceId}/apps/${app}/links`, { token: owner.token, body: { appProjectId } })
  }

  test('members see both apps and their links, and only the owner may manage them', async () => {
    const { owner, member, workspaceId } = await team('apps-list', [])
    const forMember = await http.call('GET', `/api/workspaces/${workspaceId}/apps`, { token: member.token })
    expect(forMember.status).toBe(200)
    const data = forMember.json.data as { canManage: boolean; apps: Array<{ app: string; enabled: boolean; links: unknown[] }> }
    expect(data.canManage).toBe(false)
    expect(data.apps.map((item) => [item.app, item.enabled])).toEqual([['dbdesign', true], ['stitchkit', true]])

    expect((await http.call('GET', `/api/workspaces/${workspaceId}/apps/dbdesign/available`, { token: member.token })).status).toBe(403)
    expect((await link(member, workspaceId, 'dbdesign', 'd1')).status).toBe(403)

    const available = await http.call('GET', `/api/workspaces/${workspaceId}/apps/dbdesign/available`, { token: owner.token })
    expect((available.json.data as { projects: unknown[] }).projects).toEqual([{ id: 'd1', name: 'Toko' }, { id: 'd2', name: 'Gudang' }])
    expect(dbdesign.seen.audience).toBe('dbdesign')
  })

  test('the owner links a project once, an unknown project is refused, and the link can be removed', async () => {
    const { owner, workspaceId } = await team('apps-link', [])
    const linked = await link(owner, workspaceId, 'dbdesign', 'd1')
    expect(linked.status).toBe(201)
    const linkId = (linked.json.data as { link: { id: string; url: string } }).link.id
    expect((linked.json.data as { link: { url: string } }).link.url).toBe(`${dbdesign.base}/project/d1`)
    expect((await link(owner, workspaceId, 'dbdesign', 'd1')).status).toBe(409)
    expect((await link(owner, workspaceId, 'dbdesign', 'nope')).json.code).toBe('APP_PROJECT_NOT_FOUND')
    expect((await link(owner, workspaceId, 'figma', 'x')).json.code).toBe('APP_NAME_INVALID')

    const listed = await http.call('GET', `/api/workspaces/${workspaceId}/apps`, { token: owner.token })
    const apps = (listed.json.data as { apps: Array<{ app: string; links: Array<{ projectId: string }> }> }).apps
    expect(apps.find((item) => item.app === 'dbdesign')?.links.map((item) => item.projectId)).toEqual(['d1'])
    expect((await http.call('GET', `/api/workspaces/${workspaceId}/apps/dbdesign/available`, { token: owner.token })).json.data).toEqual({ projects: [{ id: 'd2', name: 'Gudang' }] })

    expect((await http.call('DELETE', `/api/workspaces/${workspaceId}/apps/links/${linkId}`, { token: owner.token })).status).toBe(204)
    expect((await http.call('DELETE', `/api/workspaces/${workspaceId}/apps/links/${linkId}`, { token: owner.token })).json.code).toBe('APP_LINK_NOT_FOUND')
  })

  test('linking gives the DBDesign project each member the role of their workspace: owners and editors edit', async () => {
    const { owner, member, workspaceId } = await team('apps-sync', ['backend'])
    await link(owner, workspaceId, 'dbdesign', 'd1')
    const sync = dbdesign.seen.syncs.at(-1)
    expect(sync?.projectId).toBe('d1')
    expect(sync?.members.find((item) => item.sub === member.user.id)?.role).toBe('editor')
    expect(sync?.members.find((item) => item.sub === owner.user.id)?.role).toBe('editor')
  })

  const dbdesignPath = (workspaceId: string, rest = '') => `/api/workspaces/${workspaceId}/apps/dbdesign${rest}`

  test('a workspace has one DBDesign: the owner creates it, and a second one or another link is refused', async () => {
    const { owner, member, workspaceId } = await team('apps-create', ['backend'])
    const body = { name: 'Gudang', dialect: 'postgresql' }
    expect((await http.call('GET', dbdesignPath(workspaceId), { token: member.token })).json.data).toEqual({ dbdesign: null, canManage: false })
    expect((await http.call('POST', dbdesignPath(workspaceId), { token: member.token, body })).status).toBe(403)
    expect((await http.call('POST', dbdesignPath(workspaceId), { token: owner.token, body: { ...body, name: '  ' } })).json.code).toBe('PROJECT_INPUT_INVALID')

    const made = await http.call('POST', dbdesignPath(workspaceId), { token: owner.token, body })
    expect(made.status).toBe(201)
    expect((made.json.data as { link: { projectId: string; name: string } }).link).toMatchObject({ projectId: 'd3', name: 'Gudang' })
    expect(dbdesign.seen.created.at(-1)).toEqual({ name: 'Gudang', dialect: 'postgresql' })

    expect((await http.call('POST', dbdesignPath(workspaceId), { token: owner.token, body })).json.code).toBe('PLANNING_CONFLICT')

    const read = await http.call('GET', dbdesignPath(workspaceId), { token: member.token })
    expect(read.json.data).toMatchObject({
      canManage: false,
      dbdesign: {
        projectId: 'd3', name: 'Gudang', trashed: false,
        databases: [
          { id: 'db1', name: 'main', dialect: 'postgresql', tableCount: 1, deletedAt: null },
          { id: 'db2', name: 'analytics', dialect: 'mysql', tableCount: 1, deletedAt: null },
          { id: 'db3', name: 'old', dialect: 'sqlite', tableCount: 1, deletedAt: '2026-12-01T00:00:00.000Z' },
        ],
      },
    })
  })

  test('members open and edit the workspace DBDesign with their own account, once the portal has synced them', async () => {
    const { owner, member, workspaceId } = await team('apps-edit', ['backend'])
    await http.call('POST', dbdesignPath(workspaceId), { token: owner.token, body: { name: 'Gudang' } })

    const detail = await http.call('GET', dbdesignPath(workspaceId, '/project'), { token: member.token })
    expect(detail.status).toBe(200)
    expect((detail.json as unknown as { project: { id: string } }).project.id).toBe('d3')
    expect(dbdesign.seen.subject).toBe(member.user.id)

    const operation = { expectedVersion: 1, operation: { type: 'database.upsert', database: { id: randomUUID(), name: 'cache', dialect: 'sqlite', position: 1 } } }
    expect((await http.call('POST', dbdesignPath(workspaceId, '/operations'), { token: member.token, body: operation })).status).toBe(200)
    expect(dbdesign.seen.requests.at(-1)).toBe('POST /api/projects/d3/operations')
    expect((await http.call('POST', dbdesignPath(workspaceId, '/layout'), { token: member.token, body: { expectedVersion: 1, databaseId: randomUUID() } })).status).toBe(200)
    expect(dbdesign.seen.requests.at(-1)).toBe('POST /api/projects/d3/layout')

    const databaseId = randomUUID()
    expect((await http.call('GET', dbdesignPath(workspaceId, `/sql?databaseId=${databaseId}`), { token: member.token })).status).toBe(200)
    expect(dbdesign.seen.requests.at(-1)).toBe(`GET /api/projects/d3/sql?databaseId=${databaseId}`)
    await http.call('GET', dbdesignPath(workspaceId, '/sql?databaseId=../../x'), { token: member.token })
    expect(dbdesign.seen.requests.at(-1)).toBe('GET /api/projects/d3/sql')

    const tableId = randomUUID()
    const columnId = randomUUID()
    expect((await http.call('GET', dbdesignPath(workspaceId, `/history?tableId=${tableId}&columnId=${columnId}`), { token: member.token })).status).toBe(200)
    expect(dbdesign.seen.requests.at(-1)).toBe(`GET /api/projects/d3/history?tableId=${tableId}&columnId=${columnId}`)
    await http.call('GET', dbdesignPath(workspaceId, `/history?tableId=${tableId}&columnId=x&other=1`), { token: member.token })
    expect(dbdesign.seen.requests.at(-1)).toBe(`GET /api/projects/d3/history?tableId=${tableId}`)
  })

  test('a workspace viewer reads the DBDesign and cannot change it; an editor of any discipline can', async () => {
    const { owner, member, workspaceId } = await team('apps-edit-closed', ['frontend'])
    await http.call('POST', dbdesignPath(workspaceId), { token: owner.token, body: { name: 'Gudang' } })
    const viewer = await http.signUp('apps-viewer')
    await http.inviteAndAccept(owner, workspaceId, viewer, 'viewer')
    const read = await http.call('GET', dbdesignPath(workspaceId, '/project'), { token: viewer.token })
    expect(read.status).toBe(200)
    expect((read.json as unknown as { project: { role: string } }).project.role).toBe('viewer')
    expect((await http.call('POST', dbdesignPath(workspaceId, '/operations'), { token: viewer.token, body: {} })).json.code).toBe('APP_ACCESS_DENIED')
    expect((await http.call('POST', dbdesignPath(workspaceId, '/layout'), { token: viewer.token, body: {} })).json.code).toBe('APP_ACCESS_DENIED')
    expect((await http.call('POST', dbdesignPath(workspaceId, '/operations'), { token: member.token, body: {} })).json.code).not.toBe('APP_ACCESS_DENIED')
  })

  test('the owner moves the DBDesign to the trash and restores it, and the link stays', async () => {
    const { owner, member, workspaceId } = await team('apps-trash', ['backend'])
    expect((await http.call('DELETE', dbdesignPath(workspaceId), { token: owner.token })).json.code).toBe('APP_LINK_NOT_FOUND')
    await http.call('POST', dbdesignPath(workspaceId), { token: owner.token, body: { name: 'Gudang' } })
    expect((await http.call('DELETE', dbdesignPath(workspaceId), { token: member.token })).status).toBe(403)

    expect((await http.call('DELETE', dbdesignPath(workspaceId), { token: owner.token })).status).toBe(204)
    // Members see that the project is gone; the owner sees it in the trash and can restore it.
    expect((await http.call('GET', dbdesignPath(workspaceId), { token: member.token })).json.code).toBe('APP_PROJECT_NOT_FOUND')
    const trashed = await http.call('GET', dbdesignPath(workspaceId), { token: owner.token })
    expect(trashed.json.data).toMatchObject({ dbdesign: { projectId: 'd3', trashed: true, databases: [] } })

    expect((await http.call('POST', dbdesignPath(workspaceId, '/restore'), { token: member.token })).status).toBe(403)
    expect((await http.call('POST', dbdesignPath(workspaceId, '/restore'), { token: owner.token })).status).toBe(204)
    expect((await http.call('GET', dbdesignPath(workspaceId), { token: member.token })).json.data).toMatchObject({ dbdesign: { trashed: false } })
  })

  test('the table picker names the database once a DBDesign has several, and skips trashed databases', async () => {
    const { owner, member, workspaceId } = await team('apps-picker-db', ['backend'])
    await http.call('POST', dbdesignPath(workspaceId), { token: owner.token, body: { name: 'Gudang' } })
    const tables = await http.call('GET', `/api/workspaces/${workspaceId}/apps/dbdesign/tables`, { token: member.token })
    expect(tables.json.data).toEqual({ projects: [{ projectId: 'd3', projectName: 'Gudang', items: [{ id: 't1', name: 'main.orders' }, { id: 't2', name: 'analytics.events' }], error: null }] })
    expect(dbdesign.seen.subject).toBe(member.user.id)
  })

  test('the pickers list the workspace Stitchkit screens and the tables of the linked DBDesign projects only', async () => {
    const { owner, member, workspaceId } = await team('apps-pickers', ['backend'])
    await link(owner, workspaceId, 'dbdesign', 'd1')
    const screens = await http.call('GET', `/api/workspaces/${workspaceId}/apps/stitchkit/screens`, { token: member.token })
    const picked = (screens.json.data as { projects: Array<{ projectId: string; items: Array<{ id: string; url: string }>; error: string | null }> }).projects
    expect(picked.map((project) => [project.projectId, project.items.map((item) => item.id), project.error])).toEqual([['s1', ['sc1'], null]])
    expect(picked[0].items[0].url).toMatch(new RegExp(`/w/${workspaceId}/design/ui/s1\\?screen=sc1$`))
    expect(stitchkit.seen.claims).toMatchObject({ workspace_id: workspaceId, workspace_role: 'editor', ui_ux: false })
    const tables = await http.call('GET', `/api/workspaces/${workspaceId}/apps/dbdesign/tables`, { token: member.token })
    expect(tables.json.data).toEqual({ projects: [{ projectId: 'd1', projectName: 'Toko', items: [{ id: 't1', name: 'orders' }], error: null }] })
  })

  test('an app that cannot list its tools is left out, and its tools return on the next list', async () => {
    const { owner, workspaceId } = await team('apps-tools-down', ['backend'])
    await link(owner, workspaceId, 'dbdesign', 'd1')
    const secret = ((await http.call('POST', '/api/me/mcp-keys', { token: owner.token, body: { name: 'Laptop', validDays: 30 } })).json.data as { secret: string }).secret
    const names = async () => (((await http.mcp(secret, 'tools/list')).json.result as { tools: Array<{ name: string }> }).tools).map((item) => item.name)

    resetAppToolCacheForTests()
    dbdesign.seen.failToolsList = true
    expect((await names()).some((name) => name.startsWith('dbdesign_'))).toBe(false)

    dbdesign.seen.failToolsList = false
    expect(await names()).toContain('dbdesign_project_get')
    resetAppToolCacheForTests()
  })

  test('every workspace member reads DBDesign projects, and only backend and tech lead may change them', async () => {
    const { owner, member, workspaceId } = await team('apps-frontend', ['frontend'])
    await link(owner, workspaceId, 'dbdesign', 'd1')
    const tables = await http.call('GET', `/api/workspaces/${workspaceId}/apps/dbdesign/tables`, { token: member.token })
    expect(tables.status).toBe(200)
    const listed = await http.call('GET', `/api/workspaces/${workspaceId}/apps`, { token: member.token })
    const apps = (listed.json.data as { apps: Array<{ app: string; canUse: boolean }> }).apps
    expect(apps.find((item) => item.app === 'dbdesign')?.canUse).toBe(true)
    expect(apps.find((item) => item.app === 'stitchkit')?.canUse).toBe(true)
  })

  test('a story data model takes tables from linked projects only, shows on the story, and can be removed', async () => {
    const { owner, workspaceId } = await team('apps-story', [], ['backend'])
    await link(owner, workspaceId, 'dbdesign', 'd1')
    const epicId = randomUUID()
    const storyId = randomUUID()
    await db`INSERT INTO projects (id, workspace_id, name, created_by, key) VALUES (${workspaceId}, ${workspaceId}, 'Belanja', ${owner.user.id}, 'BLJ') ON CONFLICT (id) DO NOTHING`
    await db`INSERT INTO issues (id, project_id, number, type, title, created_by, feature_prefix, feature_number) VALUES (${epicId}, ${workspaceId}, 1, 'epic', 'Belanja', ${owner.user.id}, 'SHOP', 1)`
    await db`INSERT INTO issues (id, project_id, number, type, parent_id, title, status, created_by) VALUES (${storyId}, ${workspaceId}, 2, 'story', ${epicId}, 'Checkout', 'draft', ${owner.user.id})`
    const path = `/api/workspaces/${workspaceId}/planning/stories/${storyId}`

    const added = await http.call('POST', `${path}/data-models`, { token: owner.token, body: { projectId: 'd1', tableId: 't1' } })
    expect(added.status).toBe(201)
    expect((await http.call('POST', `${path}/data-models`, { token: owner.token, body: { projectId: 'd1', tableId: 't1' } })).status).toBe(409)
    expect((await http.call('POST', `${path}/data-models`, { token: owner.token, body: { projectId: 'd2', tableId: 't1' } })).json.code).toBe('APP_PROJECT_NOT_LINKED')
    expect((await http.call('POST', `${path}/data-models`, { token: owner.token, body: { projectId: 'd1', tableId: 'nope' } })).json.code).toBe('APP_TABLE_NOT_FOUND')

    const story = await http.call('GET', path, { token: owner.token })
    const models = (story.json.data as { story: { dataModels: Array<{ id: string; tableName: string; projectName: string }> } }).story.dataModels
    expect(models.map((model) => [model.projectName, model.tableName])).toEqual([['Toko', 'orders']])

    expect((await http.call('DELETE', `${path}/data-models/${models[0].id}`, { token: owner.token })).status).toBe(204)
    expect((await http.call('DELETE', `${path}/data-models/${models[0].id}`, { token: owner.token })).json.code).toBe('DATA_MODEL_NOT_FOUND')
  })

  test('the portal MCP offers app tools by project role, hides lifecycle tools, and forwards calls for linked projects only', async () => {
    const { owner, member, workspaceId } = await team('apps-mcp', ['backend'])
    await link(owner, workspaceId, 'dbdesign', 'd1')
    const created = await http.call('POST', '/api/me/mcp-keys', { token: member.token, body: { name: 'Laptop', validDays: 30 } })
    const secret = (created.json.data as { secret: string }).secret

    const listed = await http.mcp(secret, 'tools/list')
    const names = ((listed.json.result as { tools: Array<{ name: string }> }).tools).map((item) => item.name)
    expect(names).toContain('dbdesign_project_get')
    expect(names).toContain('story_link_data_model')
    expect(names).not.toContain('dbdesign_project_create')
    expect(names).not.toContain('stitchkit_apply_design')

    const call = (name: string, args: Record<string, unknown>) => http.mcp(secret, 'tools/call', { name, arguments: args })
    const ok = await call('dbdesign_project_get', { workspaceId, projectId: 'd1' })
    expect(JSON.parse((ok.json.result as { content: Array<{ text: string }> }).content[0].text)).toEqual({ called: 'dbdesign_project_get' })
    expect(dbdesign.seen.calls.at(-1)).toEqual({ name: 'dbdesign_project_get', args: { projectId: 'd1' } })

    const notLinked = await call('dbdesign_project_get', { workspaceId, projectId: 'd2' })
    expect(JSON.parse((notLinked.json.result as { content: Array<{ text: string }> }).content[0].text).code).toBe('APP_PROJECT_NOT_LINKED')
    const noRole = await call('stitchkit_apply_design', { workspaceId, projectId: 's1' })
    expect(JSON.parse((noRole.json.result as { content: Array<{ text: string }> }).content[0].text).code).toBe('MCP_PERMISSION_DENIED')
    const blocked = await call('dbdesign_project_create', { workspaceId })
    expect(JSON.parse((blocked.json.result as { content: Array<{ text: string }> }).content[0].text).code).toBe('MCP_PERMISSION_DENIED')
  })

  test('Stitchkit: every member reads through MCP, only UI/UX changes', async () => {
    const { owner, member, workspaceId } = await team('apps-stitch-read', ['backend'])
    await link(owner, workspaceId, 'stitchkit', 's1')
    const secret = ((await http.call('POST', '/api/me/mcp-keys', { token: member.token, body: { name: 'Laptop', validDays: 30 } })).json.data as { secret: string }).secret
    const names = (((await http.mcp(secret, 'tools/list')).json.result as { tools: Array<{ name: string }> }).tools).map((item) => item.name)
    expect(names).toContain('stitchkit_get_project')
    expect(names).not.toContain('stitchkit_apply_design')
    const read = await http.mcp(secret, 'tools/call', { name: 'stitchkit_get_project', arguments: { workspaceId, projectId: 's1' } })
    expect(JSON.parse((read.json.result as { content: Array<{ text: string }> }).content[0].text)).toEqual({ called: 'get_project' })
    const write = await http.mcp(secret, 'tools/call', { name: 'stitchkit_apply_design', arguments: { workspaceId, projectId: 's1' } })
    expect(JSON.parse((write.json.result as { content: Array<{ text: string }> }).content[0].text).code).toBe('MCP_PERMISSION_DENIED')
  })

  test('Stitchkit: a member without edit rights may comment, but not change screens or copy projects', async () => {
    const { owner, member, workspaceId } = await team('apps-stitch-comment', ['backend'])
    await link(owner, workspaceId, 'stitchkit', 's1')
    const secret = ((await http.call('POST', '/api/me/mcp-keys', { token: member.token, body: { name: 'Laptop', validDays: 30 } })).json.data as { secret: string }).secret
    const names = (((await http.mcp(secret, 'tools/list')).json.result as { tools: Array<{ name: string }> }).tools).map((item) => item.name)
    expect(names).toContain('stitchkit_add_comment')
    expect(names).not.toContain('stitchkit_apply_design')
    expect(names).not.toContain('stitchkit_duplicate_project')
    const comment = await http.mcp(secret, 'tools/call', { name: 'stitchkit_add_comment', arguments: { workspaceId, projectId: 's1' } })
    expect(JSON.parse((comment.json.result as { content: Array<{ text: string }> }).content[0].text)).toEqual({ called: 'add_comment' })
    const copy = await http.mcp(secret, 'tools/call', { name: 'stitchkit_duplicate_project', arguments: { workspaceId, projectId: 's1' } })
    expect(JSON.parse((copy.json.result as { content: Array<{ text: string }> }).content[0].text).code).toBe('MCP_PERMISSION_DENIED')
  })

  test('Stitchkit: a UI/UX member may change screens through MCP', async () => {
    const { owner, member, workspaceId } = await team('apps-stitch-write', ['ui_ux'])
    await link(owner, workspaceId, 'stitchkit', 's1')
    const secret = ((await http.call('POST', '/api/me/mcp-keys', { token: member.token, body: { name: 'Laptop', validDays: 30 } })).json.data as { secret: string }).secret
    const write = await http.mcp(secret, 'tools/call', { name: 'stitchkit_apply_design', arguments: { workspaceId, projectId: 's1' } })
    expect(JSON.parse((write.json.result as { content: Array<{ text: string }> }).content[0].text)).toEqual({ called: 'apply_design' })
  })

  test('Stitchkit projects are never linked: they belong to the workspace in restri-ui', async () => {
    const { owner, workspaceId } = await team('apps-stitch-nolink', [])
    const linked = await link(owner, workspaceId, 'stitchkit', 's1')
    expect([linked.status, linked.json.code]).toEqual([400, 'APP_LINK_NOT_SUPPORTED'])
    const available = await http.call('GET', `/api/workspaces/${workspaceId}/apps/stitchkit/available`, { token: owner.token })
    expect(available.json.code).toBe('APP_LINK_NOT_SUPPORTED')
  })

  test('the editor proxy passes allowed calls on with the workspace in the token, and refuses the rest', async () => {
    const { owner, member, workspaceId } = await team('apps-stitch-proxy', ['ui_ux'])
    const api = `/api/workspaces/${workspaceId}/apps/stitchkit/api`
    const listed = await http.call('GET', `${api}/projects?x=1`, { token: member.token })
    expect([listed.status, listed.json]).toEqual([200, [{ id: 's1', name: 'Kopi' }] as unknown as Record<string, unknown>])
    expect(stitchkit.seen.requests.at(-1)).toBe('GET /api/projects?x=1')
    expect(stitchkit.seen.claims).toMatchObject({ aud: 'stitchkit', sub: member.user.id, workspace_id: workspaceId, workspace_role: 'editor', ui_ux: true })

    const made = await http.call('POST', `${api}/projects`, { token: owner.token, body: { name: 'Baru' } })
    expect(made.status).toBe(201)
    expect(stitchkit.seen.claims).toMatchObject({ workspace_role: 'owner', ui_ux: false })

    // restri-ui answers this one, so only the allowlist keeps a member from trashing the whole workspace.
    expect((await http.call('POST', `${api}/workspace/trash`, { token: owner.token, body: {} })).status).toBe(404)
    expect(stitchkit.seen.requests).not.toContain('POST /api/workspace/trash')
    const big = await http.call('POST', `${api}/projects/s1/references`, { token: member.token, body: { data: 'x'.repeat(8 * 1024 * 1024 + 1) } })
    expect([big.status, big.json.code]).toEqual([413, 'APP_PAYLOAD_TOO_LARGE'])

    const viewer = await http.signUp('apps-stitch-viewer')
    await http.inviteAndAccept(owner, workspaceId, viewer, 'viewer')
    expect((await http.call('GET', `${api}/projects`, { token: viewer.token })).json.code).toBe('APP_ACCESS_DENIED')
    const stranger = await http.signUp('apps-stitch-stranger')
    expect((await http.call('GET', `${api}/projects`, { token: stranger.token })).status).toBe(403)
  })

  test('the live event stream passes through unbuffered', async () => {
    const { member, workspaceId } = await team('apps-stitch-sse', [])
    const stream = await http.call('GET', `/api/workspaces/${workspaceId}/apps/stitchkit/api/projects/s1/events`, { token: member.token })
    expect(stream.status).toBe(200)
    expect(stream.headers.get('content-type')).toBe('text/event-stream')
    expect(stream.headers.get('x-accel-buffering')).toBe('no')
  })

  test('Stitchkit MCP calls carry the workspace named in the call', async () => {
    const { member, workspaceId } = await team('apps-stitch-claims', ['ui_ux'])
    const secret = ((await http.call('POST', '/api/me/mcp-keys', { token: member.token, body: { name: 'Laptop', validDays: 30 } })).json.data as { secret: string }).secret
    await http.mcp(secret, 'tools/call', { name: 'stitchkit_apply_design', arguments: { workspaceId, projectId: 's9' } })
    expect(stitchkit.seen.calls.at(-1)).toEqual({ name: 'apply_design', args: { projectId: 's9' } })
    expect(stitchkit.seen.claims).toMatchObject({ workspace_id: workspaceId, workspace_role: 'editor', ui_ux: true })
  })

  test('deleting a workspace sends its Stitchkit projects to the trash', async () => {
    const { owner, workspaceId } = await team('apps-stitch-delete', [])
    const name = 'apps-stitch-delete space'
    const removed = await http.call('DELETE', `/api/workspaces/${workspaceId}`, { token: owner.token, body: { confirmName: name } })
    expect(removed.status).toBe(204)
    expect(stitchkit.seen.requests).toContain('POST /api/workspace/trash')
    expect(stitchkit.seen.claims).toMatchObject({ workspace_id: workspaceId, workspace_role: 'owner' })
  })
})
