import type { AppContext } from '@/context'
import type { AuthUser } from '@/models/workspace'
import { appActorOf } from '@/services/app-integrations'

// The DBDesign screens live in the portal, and their data stays in the DBDesign server. Each call is passed on with a service
// token for the signed-in member, so the browser never signs in to DBDesign again. Only the routes the editor uses are passed on.
const ID = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'
const ROUTES: Array<{ method: string; pattern: RegExp; upstream: (id: string) => string }> = [
  { method: 'GET', pattern: /^\/api\/dbdesign\/projects$/, upstream: () => '/api/projects' },
  { method: 'POST', pattern: /^\/api\/dbdesign\/projects$/, upstream: () => '/api/projects' },
  { method: 'GET', pattern: /^\/api\/dbdesign\/projects\/trash$/, upstream: () => '/api/projects/trash' },
  { method: 'GET', pattern: new RegExp(`^/api/dbdesign/projects/${ID}$`), upstream: (id) => `/api/projects/${id}` },
  { method: 'DELETE', pattern: new RegExp(`^/api/dbdesign/projects/${ID}$`), upstream: (id) => `/api/projects/${id}` },
  { method: 'POST', pattern: new RegExp(`^/api/dbdesign/projects/${ID}/restore$`), upstream: (id) => `/api/projects/${id}/restore` },
  { method: 'GET', pattern: new RegExp(`^/api/dbdesign/projects/${ID}/sql$`), upstream: (id) => `/api/projects/${id}/sql` },
  { method: 'POST', pattern: new RegExp(`^/api/dbdesign/projects/${ID}/operations$`), upstream: (id) => `/api/projects/${id}/operations` },
]

// The DBDesign server path for a portal path, or null when the portal does not pass the call on.
export function dbdesignUpstreamOf(method: string, path: string): string | null {
  for (const route of ROUTES) {
    if (route.method !== method) continue
    const match = path.match(route.pattern)
    if (match) return route.upstream(match[1] ?? '')
  }
  return null
}

export async function handleDbdesignProxy(ctx: AppContext, request: Request, method: string, path: string, user: AuthUser): Promise<Response | undefined> {
  const upstream = dbdesignUpstreamOf(method, path)
  if (!upstream) return undefined
  const body = method === 'POST' ? await request.text() : undefined
  const answer = await ctx.apps.forward('dbdesign', await appActorOf(ctx.db, user.id), method, upstream, body)
  return new Response(answer.body, { status: answer.status, headers: { 'content-type': answer.headers.get('content-type') ?? 'application/json' } })
}
