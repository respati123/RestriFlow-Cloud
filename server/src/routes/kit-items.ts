import type { AppContext } from '@/context'
import { noContent, ok } from '@/lib/http'
import { bodyOf } from '@/lib/http-body'
import type { AuthUser } from '@/models/workspace'
import {
  bundleDefaultKit,
  bundleWorkspaceKit,
  deleteDefaultKitItem,
  deleteWorkspaceKitItem,
  getDefaultKitItem,
  getWorkspaceKitItem,
  listDefaultKit,
  listWorkspaceDrafts,
  listWorkspaceKit,
  saveDefaultKitItem,
  saveWorkspaceKitItem,
} from '@/services/kit-items'
import {
  defaultStacksOf,
  publishDefaultKit,
  publishWorkspaceKit,
  roleNoticesOf,
  roleVersionsOf,
  setStackPicks,
  stackPicksOf,
} from '@/services/kit-publish'

// The app defaults, for the app admin: /api/admin/kit and /api/admin/kit/<name>.
export async function handleAdminKitRoutes(ctx: AppContext, request: Request, url: URL, method: string, path: string, user: AuthUser): Promise<Response | undefined> {
  if (path === '/api/admin/kit/publish') {
    if (method !== 'POST') return undefined
    await publishDefaultKit(ctx.db, user.id)
    return ok({ published: true })
  }
  if (path === '/api/admin/kit/bundle') {
    return method === 'GET' ? ok(await bundleDefaultKit(ctx.db, user.id, url.searchParams.get('role'))) : undefined
  }
  if (path === '/api/admin/kit/stacks') {
    return method === 'GET' ? ok(await defaultStacksOf(ctx.db, user.id, url.searchParams.get('role'))) : undefined
  }
  const match = path.match(/^\/api\/admin\/kit(?:\/([^/]+))?$/)
  if (!match) return undefined
  const name = match[1]
  if (name === undefined) return method === 'GET' ? ok({ items: await listDefaultKit(ctx.db, user.id, filterFrom(url)) }) : undefined
  if (method === 'GET') return ok({ item: await getDefaultKitItem(ctx.db, user.id, name) })
  if (method === 'PUT') return ok({ item: await saveDefaultKitItem(ctx.db, user.id, name, await bodyOf(request)) })
  if (method === 'DELETE') {
    await deleteDefaultKitItem(ctx.db, user.id, name)
    return noContent()
  }
  return undefined
}

function filterFrom(url: URL) {
  return { kind: url.searchParams.get('kind'), role: url.searchParams.get('role'), view: url.searchParams.get('view') }
}

// The kit that applies in one workspace: members read the published kit, the owner writes it and sees the drafts.
// kit/bundle is one role's files for install, at its latest version or at ?version=.
export async function handleWorkspaceKitRoutes(ctx: AppContext, request: Request, url: URL, method: string, workspaceId: string, action: string, user: AuthUser): Promise<Response | undefined> {
  if (action === 'kit/bundle') {
    if (method !== 'GET') return undefined
    return ok(await bundleWorkspaceKit(ctx.db, workspaceId, user.id, url.searchParams.get('role'), versionFrom(url)))
  }
  if (action === 'kit/publish') {
    if (method !== 'POST') return undefined
    await publishWorkspaceKit(ctx.db, workspaceId, user.id)
    return ok({ published: true })
  }
  if (action === 'kit/versions') {
    return method === 'GET' ? ok(await roleVersionsOf(ctx.db, workspaceId, user.id, url.searchParams.get('role'))) : undefined
  }
  if (action === 'kit/notices') {
    return method === 'GET' ? ok(await roleNoticesOf(ctx.db, workspaceId, user.id)) : undefined
  }
  if (action === 'kit/stacks') {
    if (method === 'GET') return ok(await stackPicksOf(ctx.db, workspaceId, user.id, url.searchParams.get('role')))
    if (method === 'PUT') {
      const body = (await bodyOf(request)) as { role?: unknown; names?: unknown }
      return ok(await setStackPicks(ctx.db, workspaceId, user.id, body.role ?? url.searchParams.get('role'), body.names))
    }
    return undefined
  }
  const match = action.match(/^kit(?:\/([^/]+))?$/)
  if (!match) return undefined
  const name = match[1]
  if (name === undefined) {
    if (method !== 'GET') return undefined
    const filter = filterFrom(url)
    const items = filter.view === 'draft' ? await listWorkspaceDrafts(ctx.db, workspaceId, user.id, filter) : await listWorkspaceKit(ctx.db, workspaceId, user.id, filter)
    return ok({ items })
  }
  if (method === 'GET') return ok({ item: await getWorkspaceKitItem(ctx.db, workspaceId, user.id, name) })
  if (method === 'PUT') return ok({ item: await saveWorkspaceKitItem(ctx.db, workspaceId, user.id, name, await bodyOf(request)) })
  if (method === 'DELETE') {
    await deleteWorkspaceKitItem(ctx.db, workspaceId, user.id, name)
    return noContent()
  }
  return undefined
}

// A version is asked for as a whole number. Anything else is passed on and refused by the service.
function versionFrom(url: URL): unknown {
  const version = url.searchParams.get('version')
  return version === null ? undefined : Number(version)
}
