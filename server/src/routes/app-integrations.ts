import type { AppContext } from '@/context'
import { bodyOf } from '@/lib/http-body'
import { AppError } from '@/lib/errors/app-error'
import { created, noContent, ok } from '@/lib/http'
import type { AuthUser } from '@/models/workspace'
import {
  appNameOf,
  createWorkspaceDbdesign,
  forwardWorkspaceDbdesign,
  getWorkspaceDbdesign,
  linkAppProject,
  listAvailableAppProjects,
  listLinkedDbdesignTables,
  listLinkedStitchkitScreens,
  listWorkspaceApps,
  forwardWorkspaceStitchkit,
  STITCHKIT_MAX_BODY,
  trashWorkspaceDbdesign,
  type EditorPart,
  unlinkAppProject,
} from '@/services/app-integrations'

// The editor reads DBDesign's own response shape, so these answers pass through unchanged, as in the account-level proxy.
const EDITOR_CALLS: Record<string, { method: 'GET' | 'POST'; part: EditorPart }> = {
  'GET apps/dbdesign/project': { method: 'GET', part: '' },
  'GET apps/dbdesign/sql': { method: 'GET', part: '/sql' },
  'POST apps/dbdesign/operations': { method: 'POST', part: '/operations' },
  'POST apps/dbdesign/layout': { method: 'POST', part: '/layout' },
  'GET apps/dbdesign/history': { method: 'GET', part: '/history' },
}

function passThrough(answer: Response): Response {
  return new Response(answer.body, { status: answer.status, headers: { 'content-type': answer.headers.get('content-type') ?? 'application/json' } })
}

// Stitchkit answers pass through with the headers the editor needs: downloads (zip, images) and the live event stream.
const STITCHKIT_HEADERS = ['content-type', 'content-disposition', 'cache-control', 'etag']
function stitchkitPassThrough(answer: Response): Response {
  const headers = new Headers()
  for (const name of STITCHKIT_HEADERS) {
    const value = answer.headers.get(name)
    if (value) headers.set(name, value)
  }
  if ((headers.get('content-type') ?? '').startsWith('text/event-stream')) headers.set('x-accel-buffering', 'no')
  return new Response(answer.body, { status: answer.status, headers })
}

async function stitchkitBody(request: Request): Promise<ArrayBuffer | undefined> {
  if (request.method === 'GET' || request.method === 'HEAD') return undefined
  if (Number(request.headers.get('content-length') ?? 0) > STITCHKIT_MAX_BODY) throw new AppError('APP_PAYLOAD_TOO_LARGE')
  return request.arrayBuffer()
}

// Workspace routes for DBDesign and Stitchkit: the Design pages, linking, and the pickers used on stories.
export async function handleAppRoutes(ctx: AppContext, request: Request, method: string, workspaceId: string, action: string, user: AuthUser): Promise<Response | undefined> {
  if (action === 'apps' && method === 'GET') return ok(await listWorkspaceApps(ctx, workspaceId, user.id))
  if (action === 'apps/stitchkit/screens' && method === 'GET') return ok({ projects: await listLinkedStitchkitScreens(ctx, workspaceId, user.id) })
  if (action === 'apps/dbdesign/tables' && method === 'GET') return ok({ projects: await listLinkedDbdesignTables(ctx, workspaceId, user.id) })
  const availableMatch = action.match(/^apps\/([\w-]+)\/available$/)
  if (availableMatch && method === 'GET') return ok({ projects: await listAvailableAppProjects(ctx, workspaceId, user.id, appNameOf(availableMatch[1])) })
  if (action === 'apps/dbdesign' && method === 'GET') return ok(await getWorkspaceDbdesign(ctx, workspaceId, user.id))
  if (action === 'apps/dbdesign' && method === 'POST') return created(await createWorkspaceDbdesign(ctx, workspaceId, user.id, await bodyOf(request)))
  if ((action === 'apps/dbdesign' && method === 'DELETE') || (action === 'apps/dbdesign/restore' && method === 'POST')) {
    await trashWorkspaceDbdesign(ctx, workspaceId, user.id, method === 'POST')
    return noContent()
  }
  const stitchkitMatch = action.match(/^apps\/stitchkit\/api\/(.+)$/)
  if (stitchkitMatch) {
    const answer = await forwardWorkspaceStitchkit(ctx, workspaceId, user.id, {
      method,
      rest: stitchkitMatch[1],
      search: new URL(request.url).search,
      body: await stitchkitBody(request),
      contentType: request.headers.get('content-type') ?? undefined,
      signal: request.signal,
    })
    return stitchkitPassThrough(answer)
  }
  const editorCall = EDITOR_CALLS[`${method} ${action}`]
  if (editorCall) {
    const body = editorCall.method === 'POST' ? await request.text() : undefined
    const search = new URL(request.url).searchParams
    return passThrough(await forwardWorkspaceDbdesign(ctx, workspaceId, user.id, { ...editorCall, search, body }))
  }
  const linksMatch = action.match(/^apps\/([\w-]+)\/links$/)
  if (linksMatch && method === 'POST') return created({ link: await linkAppProject(ctx, workspaceId, user.id, appNameOf(linksMatch[1]), await bodyOf(request)) })
  const unlinkMatch = action.match(/^apps\/links\/([\w-]+)$/)
  if (unlinkMatch && method === 'DELETE') {
    await unlinkAppProject(ctx, workspaceId, user.id, unlinkMatch[1])
    return noContent()
  }
  return undefined
}
