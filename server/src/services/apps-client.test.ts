import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { exportPKCS8, generateKeyPair, importJWK, jwtVerify } from 'jose'
import { createOidcKeys } from './oidc-keys'
import { runWithRequest } from '@/lib/request-context'
import { createAppsClient } from './apps-client'

const issuer = 'https://docs.example.test/api/oidc'
const actor = { id: 'user-1', email: 'ana@example.test', isAdmin: false }

// A fake app: project lists in both app shapes, one project detail each, and an MCP endpoint that answers over SSE.
function startFakeApp() {
  const seen: {
    requestId?: string | null
    authorization?: string
    mcp?: { headers: Headers; body: { method: string; params: Record<string, unknown> } }
    sync?: { authorization?: string; body: unknown }
  } = {}
  const server = Bun.serve({
    port: 0,
    async fetch(request) {
      const url = new URL(request.url)
      seen.authorization = request.headers.get('authorization') ?? undefined
      seen.requestId = request.headers.get('x-request-id')
      if (url.pathname === '/api/sync/projects/d1/members' && request.method === 'PUT') {
        seen.sync = { authorization: seen.authorization, body: await request.json() }
        return Response.json({ ok: true })
      }
      if (url.pathname === '/api/sync/projects/missing/members') return Response.json({ error: 'nope' }, { status: 404 })
      if (url.pathname === '/api/projects' && url.searchParams.get('shape') === 'dbdesign') return Response.json({ projects: [{ id: 'd1', name: 'Toko' }] })
      if (url.pathname === '/api/projects') return Response.json([{ id: 's1', name: 'Aplikasi kopi' }])
      if (url.pathname === '/api/projects/s1') return Response.json({ project: { id: 's1' }, screens: [{ screen: { id: 'sc1', name: 'Masuk', kind: 'screen' } }, { screen: { id: 'c1', name: 'Tombol', kind: 'component' } }] })
      if (url.pathname === '/api/projects/d1') return Response.json({ project: { id: 'd1', diagram_json: { tables: [{ id: 't1', name: 'orders' }] } } })
      if (url.pathname === '/api/projects/missing') return Response.json({ error: 'nope' }, { status: 404 })
      if (url.pathname === '/mcp') {
        const body = (await request.json()) as { id: number; method: string; params: Record<string, unknown> }
        seen.mcp = { headers: request.headers, body }
        const payload = JSON.stringify({ jsonrpc: '2.0', id: body.id, result: { method: body.method } })
        return new Response(`event: message\ndata: ${payload}\n\n`, { headers: { 'content-type': 'text/event-stream' } })
      }
      return new Response('not found', { status: 404 })
    },
  })
  return { server, seen, base: `http://127.0.0.1:${server.port}` }
}

describe('apps client', () => {
  let fake: ReturnType<typeof startFakeApp>
  let keys: ReturnType<typeof createOidcKeys>

  beforeAll(async () => {
    fake = startFakeApp()
    const { privateKey } = await generateKeyPair('ES256', { extractable: true })
    keys = createOidcKeys({ signingKeyPem: await exportPKCS8(privateKey), keyId: 'k1', issuer })
  })

  afterAll(() => {
    fake.server.stop(true)
  })

  test('passes the request id on, so the log lines of both servers can be joined', async () => {
    const client = createAppsClient({ apps: { dbdesign: fake.base, stitchkit: null }, keys })
    await runWithRequest({ requestId: 'req-join-1' }, () => client.syncDbdesignMembers('d1', []))
    expect(fake.seen.requestId).toBe('req-join-1')
    await client.syncDbdesignMembers('d1', [])
    expect(fake.seen.requestId).toBeNull()
  })

  test('an app without an address or without OIDC keys is not enabled', () => {
    expect(createAppsClient({ apps: { dbdesign: null, stitchkit: null }, keys }).enabled('dbdesign')).toBe(false)
    expect(createAppsClient({ apps: { dbdesign: fake.base, stitchkit: null }, keys: null }).enabled('dbdesign')).toBe(false)
    expect(createAppsClient({ apps: { dbdesign: fake.base, stitchkit: null }, keys }).enabled('dbdesign')).toBe(true)
  })

  test('calls the app with a service token for the member and this app', async () => {
    const client = createAppsClient({ apps: { dbdesign: null, stitchkit: fake.base }, keys })
    expect(await client.listProjects('stitchkit', actor)).toEqual([{ id: 's1', name: 'Aplikasi kopi' }])
    const token = (fake.seen.authorization ?? '').replace('Bearer ', '')
    const key = await importJWK((await keys.publicJwks()).keys[0]!, 'ES256')
    const { payload } = await jwtVerify(token, key, { issuer, audience: 'stitchkit' })
    expect(payload).toMatchObject({ sub: 'user-1', token_use: 'service' })
  })

  test('reads screens, skipping components, and DBDesign tables', async () => {
    const client = createAppsClient({ apps: { dbdesign: fake.base, stitchkit: fake.base }, keys })
    expect(await client.stitchkitScreens(actor, 's1')).toEqual([{ id: 'sc1', name: 'Masuk' }])
    expect(await client.dbdesignTables(actor, 'd1')).toEqual({ projectName: undefined, tables: [{ id: 't1', name: 'orders' }] })
  })

  test('a missing project and an unreachable app become portal errors', async () => {
    const client = createAppsClient({ apps: { dbdesign: fake.base, stitchkit: 'http://127.0.0.1:9' }, keys })
    await expect(client.dbdesignTables(actor, 'missing')).rejects.toMatchObject({ code: 'APP_PROJECT_NOT_FOUND' })
    await expect(client.listProjects('stitchkit', actor)).rejects.toMatchObject({ code: 'APP_UNAVAILABLE' })
    await expect(createAppsClient({ apps: { dbdesign: null, stitchkit: null }, keys }).listProjects('dbdesign', actor)).rejects.toMatchObject({ code: 'APP_NOT_CONFIGURED' })
  })

  test('member sync sends the member list with a sync token, which names no user', async () => {
    const client = createAppsClient({ apps: { dbdesign: fake.base, stitchkit: null }, keys })
    const members = [{ sub: 'user-1', email: 'ana@example.test', role: 'editor' as const }]
    await client.syncDbdesignMembers('d1', members)
    expect(fake.seen.sync?.body).toEqual({ members })
    const token = (fake.seen.sync?.authorization ?? '').replace('Bearer ', '')
    const key = await importJWK((await keys.publicJwks()).keys[0]!, 'ES256')
    const { payload } = await jwtVerify(token, key, { issuer, audience: 'dbdesign' })
    expect(payload).toMatchObject({ token_use: 'sync' })
    expect(payload).not.toHaveProperty('email')
  })

  test('a sync the app refuses or cannot take becomes a portal error', async () => {
    const client = createAppsClient({ apps: { dbdesign: fake.base, stitchkit: null }, keys })
    await expect(client.syncDbdesignMembers('missing', [])).rejects.toMatchObject({ code: 'APP_PROJECT_NOT_FOUND' })
    const unreachable = createAppsClient({ apps: { dbdesign: 'http://127.0.0.1:9', stitchkit: null }, keys })
    await expect(unreachable.syncDbdesignMembers('d1', [])).rejects.toMatchObject({ code: 'APP_UNAVAILABLE' })
  })

  test('an MCP call reads a JSON-RPC answer sent as server-sent events', async () => {
    const client = createAppsClient({ apps: { dbdesign: null, stitchkit: fake.base }, keys })
    expect(await client.mcp('stitchkit', actor, 'tools/list', {})).toEqual({ result: { method: 'tools/list' } })
  })

  test('a DBDesign tool call uses the 2026-07-28 envelope and routing headers', async () => {
    const client = createAppsClient({ apps: { dbdesign: fake.base, stitchkit: null }, keys })
    await client.mcp('dbdesign', actor, 'tools/call', { name: 'dbdesign_projects_list', arguments: {} })
    const sent = fake.seen.mcp!
    expect(sent.headers.get('MCP-Protocol-Version')).toBe('2026-07-28')
    expect(sent.headers.get('Mcp-Method')).toBe('tools/call')
    expect(sent.headers.get('Mcp-Name')).toBe('dbdesign_projects_list')
    expect(sent.body.params._meta).toMatchObject({
      'io.modelcontextprotocol/protocolVersion': '2026-07-28',
      'io.modelcontextprotocol/clientCapabilities': {},
    })
    expect(sent.body.params.arguments).toEqual({})
  })

  test('a DBDesign tool listing names its method and needs no Mcp-Name', async () => {
    const client = createAppsClient({ apps: { dbdesign: fake.base, stitchkit: null }, keys })
    await client.mcp('dbdesign', actor, 'tools/list', {})
    const sent = fake.seen.mcp!
    expect(sent.headers.get('Mcp-Method')).toBe('tools/list')
    expect(sent.headers.get('Mcp-Name')).toBeNull()
  })

  test('Stitchkit keeps the 2025-era call until its server is checked against the new revision', async () => {
    const client = createAppsClient({ apps: { dbdesign: null, stitchkit: fake.base }, keys })
    await client.mcp('stitchkit', actor, 'tools/call', { name: 'screens_list', arguments: {} })
    const sent = fake.seen.mcp!
    expect(sent.headers.get('MCP-Protocol-Version')).toBeNull()
    expect(sent.headers.get('Mcp-Method')).toBeNull()
    expect(sent.body.params._meta).toBeUndefined()
  })
})
