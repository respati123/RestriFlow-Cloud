import { currentRequestId } from '@/lib/request-context'
import { AppError } from '@/lib/errors/app-error'
import type { AppName } from '@/repositories/app-links.repository'
import type { OidcKeys, OidcUser } from './oidc-keys'

const TIMEOUT_MS = 10_000

export type AppProject = { id: string; name: string }
export type AppItem = { id: string; name: string }
export type RpcAnswer = { result?: unknown; error?: { code: number; message: string; data?: unknown } }

// DBDesign speaks the 2026-07-28 revision: each request carries its envelope in _meta and names its method (and, for a tool
// call, the tool) in headers. Stitchkit is still called the 2025 way until its server is checked against the new revision.
const MODERN_MCP_APPS: ReadonlySet<AppName> = new Set<AppName>(['dbdesign'])
const MODERN_REVISION = '2026-07-28'
const CLIENT_INFO = { name: 'restriflow-portal', version: '1.0.0' }
const NAMED_METHODS: ReadonlySet<string> = new Set(['tools/call', 'resources/read', 'prompts/get'])

function mcpRequest(app: AppName, method: string, params: unknown): { headers: Record<string, string>; params: unknown } {
  if (!MODERN_MCP_APPS.has(app)) return { headers: {}, params }
  const fields = (params ?? {}) as Record<string, unknown>
  const headers: Record<string, string> = { 'MCP-Protocol-Version': MODERN_REVISION, 'Mcp-Method': method }
  if (NAMED_METHODS.has(method)) headers['Mcp-Name'] = String(method === 'resources/read' ? fields.uri : fields.name)
  return {
    headers,
    params: {
      ...fields,
      _meta: {
        'io.modelcontextprotocol/protocolVersion': MODERN_REVISION,
        'io.modelcontextprotocol/clientInfo': CLIENT_INFO,
        'io.modelcontextprotocol/clientCapabilities': {},
      },
    },
  }
}

// Calls DBDesign and Stitchkit for a member. Each request carries a 60-second service token for that member and that app,
// so the app applies the member's own access. An app without an address, or a portal without OIDC keys, is not enabled.
// The Stitchkit editor lives in the portal (restri-ui has no pages), so its links open the portal's Design › UI.
export function createAppsClient(options: { apps: Record<AppName, string | null>; keys: OidcKeys | null; portalUrl?: string; fetchFn?: typeof fetch }) {
  const baseFetch = options.fetchFn ?? fetch
  // The app logs the same request id, so one search finds the lines of both servers.
  const fetchFn = (url: string, init: RequestInit & { headers: Record<string, string> }) => {
    const requestId = currentRequestId()
    return baseFetch(url, requestId ? { ...init, headers: { ...init.headers, 'x-request-id': requestId } } : init)
  }

  function baseOf(app: AppName): string {
    const base = options.apps[app]
    if (!base || !options.keys) throw new AppError('APP_NOT_CONFIGURED')
    return base
  }

  async function send(app: AppName, actor: OidcUser, path: string, init: RequestInit = {}): Promise<Response> {
    const base = baseOf(app)
    const token = await (options.keys as OidcKeys).signServiceToken({ user: actor, audience: app })
    let response: Response
    try {
      response = await fetchFn(`${base}${path}`, {
        ...init,
        headers: { authorization: `Bearer ${token}`, ...(init.headers as Record<string, string> | undefined) },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      })
    } catch {
      throw new AppError('APP_UNAVAILABLE')
    }
    if (response.status === 404) throw new AppError('APP_PROJECT_NOT_FOUND')
    if (response.status === 401 || response.status === 403) throw new AppError('APP_ACCESS_DENIED')
    if (!response.ok) throw new AppError('APP_UNAVAILABLE')
    return response
  }

  async function getJson(app: AppName, actor: OidcUser, path: string): Promise<unknown> {
    const response = await send(app, actor, path)
    try {
      return await response.json()
    } catch {
      throw new AppError('APP_UNAVAILABLE')
    }
  }

  return {
    enabled(app: AppName): boolean {
      return Boolean(options.apps[app] && options.keys)
    },

    // Passes one request to the app for a member and returns the app's own status and body. The portal adds the service token only.
    // A stream (Stitchkit's live events) has no time limit; it ends when the browser leaves (signal) or the app closes it.
    async forward(app: AppName, actor: OidcUser, method: string, path: string, body?: string | ArrayBuffer, extra: { contentType?: string; stream?: boolean; signal?: AbortSignal } = {}): Promise<Response> {
      const base = baseOf(app)
      const token = await (options.keys as OidcKeys).signServiceToken({ user: actor, audience: app })
      try {
        return await fetchFn(`${base}${path}`, {
          method,
          headers: { authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'content-type': extra.contentType ?? 'application/json' }) },
          body,
          signal: extra.stream ? extra.signal : AbortSignal.timeout(TIMEOUT_MS),
        })
      } catch {
        throw new AppError('APP_UNAVAILABLE')
      }
    },

    // Where the browser opens a project, or a screen inside a Stitchkit project (the portal's Design › UI of that workspace).
    openUrl(app: AppName, projectId: string, at: { workspaceId?: string; screenId?: string } = {}): string | null {
      const base = options.apps[app]
      if (!base) return null
      if (app === 'dbdesign') return `${base}/project/${encodeURIComponent(projectId)}`
      if (!options.portalUrl || !at.workspaceId) return null
      return `${options.portalUrl}/w/${encodeURIComponent(at.workspaceId)}/design/ui/${encodeURIComponent(projectId)}${at.screenId ? `?screen=${encodeURIComponent(at.screenId)}` : ''}`
    },

    // Projects the member can open in the app. DBDesign answers { projects }, Stitchkit a plain list.
    async listProjects(app: AppName, actor: OidcUser): Promise<AppProject[]> {
      const body = await getJson(app, actor, '/api/projects')
      const list = Array.isArray(body) ? body : (body as { projects?: unknown }).projects
      if (!Array.isArray(list)) throw new AppError('APP_UNAVAILABLE')
      return list.map((item: { id: unknown; name: unknown }) => ({ id: String(item.id), name: String(item.name) }))
    },

    // The screens of a Stitchkit project. Components are left out.
    async stitchkitScreens(actor: OidcUser, projectId: string): Promise<AppItem[]> {
      const body = (await getJson('stitchkit', actor, `/api/projects/${encodeURIComponent(projectId)}`)) as { screens?: Array<{ screen: { id: string; name: string; kind?: string } }> }
      return (body.screens ?? []).filter((entry) => (entry.screen.kind ?? 'screen') === 'screen').map((entry) => ({ id: entry.screen.id, name: entry.screen.name }))
    },

    // The tables of a DBDesign project, with the project name the app knows.
    async dbdesignTables(actor: OidcUser, projectId: string): Promise<{ projectName: string | undefined; tables: AppItem[] }> {
      type Named = { id: string; name: string }
      const body = (await getJson('dbdesign', actor, `/api/projects/${encodeURIComponent(projectId)}`)) as {
        project?: { name?: string; diagram_json?: { tables?: Named[]; databases?: Array<Named & { deletedAt?: string | null; tables?: Named[] }> } }
      }
      const diagram = body.project?.diagram_json
      // Older DBDesign servers send the tables at the top level.
      const databases = (diagram?.databases ?? [{ id: '', name: '', tables: diagram?.tables }]).filter((db) => !db.deletedAt)
      // The database name is shown only when there is more than one, so a single database reads as before.
      const tables = databases.flatMap((db) => (db.tables ?? []).map((table) => ({ id: table.id, name: databases.length > 1 ? `${db.name}.${table.name}` : table.name })))
      return { projectName: body.project?.name, tables }
    },

    // Sets the members of a DBDesign project to this list. The call carries a sync token, not a member's token.
    async syncDbdesignMembers(appProjectId: string, members: Array<{ sub: string; email: string; role: 'editor' | 'viewer' }>): Promise<void> {
      const base = baseOf('dbdesign')
      const token = await (options.keys as OidcKeys).signSyncToken({ audience: 'dbdesign' })
      let response: Response
      try {
        response = await fetchFn(`${base}/api/sync/projects/${encodeURIComponent(appProjectId)}/members`, {
          method: 'PUT',
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ members }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        })
      } catch {
        throw new AppError('APP_UNAVAILABLE')
      }
      if (response.status === 404) throw new AppError('APP_PROJECT_NOT_FOUND')
      if (!response.ok) throw new AppError('APP_UNAVAILABLE')
    },

    // One JSON-RPC call to the app's MCP endpoint. The app may answer with JSON or with server-sent events.
    async mcp(app: AppName, actor: OidcUser, method: string, params: unknown): Promise<RpcAnswer> {
      const request = mcpRequest(app, method, params)
      const response = await send(app, actor, '/mcp', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...request.headers },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: request.params }),
      })
      const text = await response.text()
      const json = (response.headers.get('content-type') ?? '').includes('text/event-stream')
        ? text.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trim()).pop()
        : text
      try {
        const answer = JSON.parse(json ?? '') as RpcAnswer
        return answer.error ? { error: answer.error } : { result: answer.result }
      } catch {
        throw new AppError('APP_UNAVAILABLE')
      }
    },
  }
}

export type AppsClient = ReturnType<typeof createAppsClient>
