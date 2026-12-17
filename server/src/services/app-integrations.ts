import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import type { AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import { type AppLinkRow, deleteAppLink, findAppLinkById, insertAppLink, listAppLinks, listLinkedWorkspaceIds, type AppName } from '@/repositories/app-links.repository'
import { findRole } from '@/repositories/memberships.repository'
import { listUserDisciplines } from '@/repositories/planning-audience.repository'
import { findUserById, isAdminUser } from '@/repositories/users.repository'
import { appRolesOf, requireWorkspaceApp, workspaceAppAllowedFor } from '@/services/app-access'
import { syncDbdesignProject } from '@/services/dbdesign-members'
import type { OidcUser } from '@/services/oidc-keys'

export const APPS: readonly AppName[] = ['dbdesign', 'stitchkit']

export function appNameOf(value: unknown): AppName {
  if (typeof value !== 'string' || !(APPS as readonly string[]).includes(value)) throw new AppError('APP_NAME_INVALID')
  return value as AppName
}

// The member as the apps see them: the portal user id, email, and app admin flag, signed into each service token.
export async function appActorOf(db: SQL, userId: string): Promise<OidcUser> {
  const user = await findUserById(db, userId)
  if (!user) throw new AppError('ACCOUNT_NOT_FOUND')
  return { id: user.id, email: user.email, isAdmin: await isAdminUser(db, user.id), appRoles: await appRolesOf(db, user.id) }
}

// The member inside one workspace, for Stitchkit (restri-ui). Viewers never get here: they may not use Stitchkit at all.
export async function stitchkitActorOf(db: SQL, userId: string, workspaceId: string): Promise<OidcUser> {
  await requireWorkspaceApp(db, userId, workspaceId, 'stitchkit', false)
  const role = (await findRole(db, workspaceId, userId)) as string
  const uiUx = (await listUserDisciplines(db, workspaceId, userId)).includes('ui_ux')
  return { ...(await appActorOf(db, userId)), workspace: { id: workspaceId, role, uiUx } }
}

async function requireMember(db: SQL, workspaceId: string, userId: string) {
  const role = await findRole(db, workspaceId, userId)
  if (!role) throw new AppError('WORKSPACE_NOT_FOUND')
  return role
}

// Linking and unlinking change what the whole workspace sees, so only the owner does it.
async function requireOwner(db: SQL, workspaceId: string, userId: string) {
  if ((await requireMember(db, workspaceId, userId)) !== 'owner') throw new AppError('ROLE_NOT_ALLOWED')
}

// Both apps for the Design pages: whether each is set up, where it lives, and the projects linked to this workspace.
export async function listWorkspaceApps(ctx: AppContext, workspaceId: string, userId: string) {
  const role = await requireMember(ctx.db, workspaceId, userId)
  const links = await listAppLinks(ctx.db, workspaceId)
  const usable = Object.fromEntries(await Promise.all(APPS.map(async (app) => [app, await workspaceAppAllowedFor(ctx.db, userId, workspaceId, app, false)])))
  return {
    canManage: role === 'owner',
    apps: APPS.map((app) => ({
      app,
      enabled: ctx.apps.enabled(app),
      canUse: usable[app] === true,
      baseUrl: ctx.config.apps[app],
      links: links
        .filter((link) => link.app === app)
        .map((link) => ({ id: link.id, projectId: link.appProjectId, name: link.appProjectName, url: ctx.apps.openUrl(app, link.appProjectId, { workspaceId }), linkedAt: link.createdAt })),
    })),
  }
}

// Projects the owner can open in the app and has not linked yet.
export async function listAvailableAppProjects(ctx: AppContext, workspaceId: string, userId: string, app: AppName) {
  if (app === 'stitchkit') throw new AppError('APP_LINK_NOT_SUPPORTED')
  await requireOwner(ctx.db, workspaceId, userId)
  const linked = new Set((await listAppLinks(ctx.db, workspaceId, app)).map((link) => link.appProjectId))
  const projects = await ctx.apps.listProjects(app, await appActorOf(ctx.db, userId))
  return projects.filter((project) => !linked.has(project.id))
}

// The owner may link only a project their own app account can open, so a link never points at something hidden.
export async function linkAppProject(ctx: AppContext, workspaceId: string, userId: string, app: AppName, input: Record<string, unknown>) {
  if (app === 'stitchkit') throw new AppError('APP_LINK_NOT_SUPPORTED')
  await requireOwner(ctx.db, workspaceId, userId)
  const appProjectId = typeof input.appProjectId === 'string' ? input.appProjectId.trim() : ''
  if (!appProjectId || appProjectId.length > 100) throw new AppError('APP_PROJECT_NOT_FOUND')
  const project = (await ctx.apps.listProjects(app, await appActorOf(ctx.db, userId))).find((item) => item.id === appProjectId)
  if (!project) throw new AppError('APP_PROJECT_NOT_FOUND')
  // DBDesign members come from the links, so the project is synced before the link is saved. A failed sync saves nothing.
  if (app === 'dbdesign') {
    const linked = await listLinkedWorkspaceIds(ctx.db, app, appProjectId)
    await syncDbdesignProject(ctx, appProjectId, [...new Set([...linked, workspaceId])])
  }
  const id = randomUUID()
  const added = await insertAppLink(ctx.db, { id, workspaceId, app, appProjectId, appProjectName: project.name.slice(0, 200) || appProjectId, createdBy: userId })
  if (!added) throw new AppError('PLANNING_CONFLICT')
  return { id, app, projectId: appProjectId, name: project.name, url: ctx.apps.openUrl(app, appProjectId, { workspaceId }) }
}

// The workspace's members lose the project before the link is removed. A project DBDesign no longer has is unlinked anyway.
export async function unlinkAppProject(ctx: AppContext, workspaceId: string, userId: string, linkId: string) {
  await requireOwner(ctx.db, workspaceId, userId)
  const link = await findAppLinkById(ctx.db, workspaceId, linkId)
  if (!link) throw new AppError('APP_LINK_NOT_FOUND')
  if (link.app === 'dbdesign') {
    const remaining = (await listLinkedWorkspaceIds(ctx.db, link.app, link.appProjectId)).filter((id) => id !== workspaceId)
    await syncDbdesignProject(ctx, link.appProjectId, remaining).catch((error: unknown) => {
      if (!(error instanceof AppError && error.code === 'APP_PROJECT_NOT_FOUND')) throw error
    })
  }
  if (!(await deleteAppLink(ctx.db, workspaceId, linkId))) throw new AppError('APP_LINK_NOT_FOUND')
}

// A workspace has one DBDesign, which holds every database of the workspace.
async function workspaceDbdesignLink(ctx: AppContext, workspaceId: string): Promise<AppLinkRow | null> {
  return (await listAppLinks(ctx.db, workspaceId, 'dbdesign'))[0] ?? null
}

type DbdesignDatabase = { id: string; name: string; dialect: string; deletedAt?: string | null; tables?: unknown[] }

// Whether DBDesign has this project in its trash. The trash list is per account, so only the workspace owner asks.
async function isDbdesignTrashed(ctx: AppContext, actor: OidcUser, projectId: string): Promise<boolean> {
  const answer = await ctx.apps.forward('dbdesign', actor, 'GET', '/api/projects/trash')
  if (!answer.ok) return false
  return ((await answer.json()) as { projects?: Array<{ id: string }> }).projects?.some((item) => item.id === projectId) ?? false
}

// The workspace DBDesign for the Design page. Members read it with their own account, which DBDesign knows from the synced members.
export async function getWorkspaceDbdesign(ctx: AppContext, workspaceId: string, userId: string) {
  await requireWorkspaceApp(ctx.db, userId, workspaceId, 'dbdesign', false)
  const canManage = (await findRole(ctx.db, workspaceId, userId)) === 'owner'
  const link = await workspaceDbdesignLink(ctx, workspaceId)
  if (!link) return { dbdesign: null, canManage }
  const actor = await appActorOf(ctx.db, userId)
  const summary = { linkId: link.id, projectId: link.appProjectId, url: ctx.apps.openUrl('dbdesign', link.appProjectId) }
  const answer = await ctx.apps.forward('dbdesign', actor, 'GET', `/api/projects/${encodeURIComponent(link.appProjectId)}`)
  if (answer.status === 404) {
    if (canManage && (await isDbdesignTrashed(ctx, actor, link.appProjectId)))
      return { dbdesign: { ...summary, name: link.appProjectName, trashed: true, role: null, databases: [] }, canManage }
    throw new AppError('APP_PROJECT_NOT_FOUND')
  }
  if (!answer.ok) throw new AppError('APP_UNAVAILABLE')
  const { project } = (await answer.json()) as { project: { name: string; role: string; diagram_json?: { databases?: DbdesignDatabase[] } } }
  const databases = (project.diagram_json?.databases ?? []).map((db) => ({ id: db.id, name: db.name, dialect: db.dialect, tableCount: db.tables?.length ?? 0, deletedAt: db.deletedAt ?? null }))
  return { dbdesign: { ...summary, name: project.name, trashed: false, role: project.role, databases }, canManage }
}

// Creates the workspace DBDesign and links it in one call. The members are synced before the link is saved; if that fails,
// the new project goes back to the trash so nothing is left without a link.
export async function createWorkspaceDbdesign(ctx: AppContext, workspaceId: string, userId: string, input: Record<string, unknown>) {
  await requireOwner(ctx.db, workspaceId, userId)
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  if (!name || name.length > 80) throw new AppError('PROJECT_INPUT_INVALID')
  if (await workspaceDbdesignLink(ctx, workspaceId)) throw new AppError('PLANNING_CONFLICT')
  const actor = await appActorOf(ctx.db, userId)
  const answer = await ctx.apps.forward('dbdesign', actor, 'POST', '/api/projects', JSON.stringify({ name, dialect: input.dialect ?? 'postgresql' }))
  if (!answer.ok) throw new AppError('APP_UNAVAILABLE')
  const { project } = (await answer.json()) as { project: { id: string; name: string } }
  try {
    await syncDbdesignProject(ctx, project.id, [workspaceId])
  } catch (error) {
    await ctx.apps.forward('dbdesign', actor, 'DELETE', `/api/projects/${encodeURIComponent(project.id)}`).catch(() => undefined)
    throw error
  }
  const link = { id: randomUUID(), workspaceId, app: 'dbdesign' as const, appProjectId: project.id, appProjectName: project.name.slice(0, 200) || project.id, createdBy: userId }
  if (!(await insertAppLink(ctx.db, link))) throw new AppError('PLANNING_CONFLICT')
  return { project, link: { id: link.id, app: link.app, projectId: project.id, name: project.name, url: ctx.apps.openUrl('dbdesign', project.id) } }
}

// Soft delete: DBDesign keeps the project in its trash, and the link stays so restore brings everything back.
export async function trashWorkspaceDbdesign(ctx: AppContext, workspaceId: string, userId: string, restore: boolean) {
  await requireOwner(ctx.db, workspaceId, userId)
  const link = await workspaceDbdesignLink(ctx, workspaceId)
  if (!link) throw new AppError('APP_LINK_NOT_FOUND')
  const path = `/api/projects/${encodeURIComponent(link.appProjectId)}${restore ? '/restore' : ''}`
  const answer = await ctx.apps.forward('dbdesign', await appActorOf(ctx.db, userId), restore ? 'POST' : 'DELETE', path)
  if (answer.status === 404) throw new AppError('APP_PROJECT_NOT_FOUND')
  if (!answer.ok) throw new AppError('APP_UNAVAILABLE')
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// The editor's calls for the workspace DBDesign. DBDesign decides what the member may do (viewers cannot change anything).
export type EditorPart = '' | '/sql' | '/operations' | '/layout' | '/history'

// Only the ids each call reads are passed on, and only when they are UUIDs.
const FORWARDED_IDS: Record<EditorPart, string[]> = { '': [], '/operations': [], '/layout': [], '/sql': ['databaseId'], '/history': ['tableId', 'columnId'] }
function forwardedQuery(part: EditorPart, search?: URLSearchParams) {
  const kept = new URLSearchParams()
  for (const name of FORWARDED_IDS[part]) {
    const value = search?.get(name)
    if (value && UUID.test(value)) kept.set(name, value)
  }
  const query = kept.toString()
  return query ? `?${query}` : ''
}

export async function forwardWorkspaceDbdesign(ctx: AppContext, workspaceId: string, userId: string, call: { method: 'GET' | 'POST'; part: EditorPart; search?: URLSearchParams; body?: string }) {
  await requireWorkspaceApp(ctx.db, userId, workspaceId, 'dbdesign', call.method === 'POST')
  const link = await workspaceDbdesignLink(ctx, workspaceId)
  if (!link) throw new AppError('APP_LINK_NOT_FOUND')
  const query = forwardedQuery(call.part, call.search)
  return ctx.apps.forward('dbdesign', await appActorOf(ctx.db, userId), call.method, `/api/projects/${encodeURIComponent(link.appProjectId)}${call.part}${query}`, call.body)
}

// A project the member cannot open in the app shows with its error code instead of hiding every other project.
async function perLinkedProject<T>(ctx: AppContext, workspaceId: string, userId: string, app: AppName, read: (actor: OidcUser, projectId: string) => Promise<T[]>) {
  await requireMember(ctx.db, workspaceId, userId)
  const links = await listAppLinks(ctx.db, workspaceId, app)
  if (links.length === 0) return []
  const actor = await appActorOf(ctx.db, userId)
  return Promise.all(
    links.map(async (link) => {
      try {
        return { projectId: link.appProjectId, projectName: link.appProjectName, items: await read(actor, link.appProjectId), error: null as string | null }
      } catch (error) {
        if (!(error instanceof AppError)) throw error
        return { projectId: link.appProjectId, projectName: link.appProjectName, items: [] as T[], error: error.code as string }
      }
    }),
  )
}

// Screens of the workspace's Stitchkit projects, for the story design picker. restri-ui keeps each project in one
// workspace, so the list comes from it, not from links. A project it cannot read shows with its error code.
export async function listLinkedStitchkitScreens(ctx: AppContext, workspaceId: string, userId: string) {
  await requireMember(ctx.db, workspaceId, userId)
  if (!(await workspaceAppAllowedFor(ctx.db, userId, workspaceId, 'stitchkit', false))) return []
  const actor = await stitchkitActorOf(ctx.db, userId, workspaceId)
  const projects = await ctx.apps.listProjects('stitchkit', actor)
  return Promise.all(
    projects.map(async (project) => {
      try {
        const screens = await ctx.apps.stitchkitScreens(actor, project.id)
        const items = screens.map((screen) => ({ ...screen, url: ctx.apps.openUrl('stitchkit', project.id, { workspaceId, screenId: screen.id }) }))
        return { projectId: project.id, projectName: project.name, items, error: null as string | null }
      } catch (error) {
        if (!(error instanceof AppError)) throw error
        return { projectId: project.id, projectName: project.name, items: [], error: error.code as string }
      }
    }),
  )
}

// The editor's calls to restri-ui. The portal checks the member is in the workspace and may use Stitchkit; restri-ui
// applies the write rules itself from the signed workspace role (owner or UI/UX change, every member reads and comments).
const STITCHKIT_PARTS = new Set(['access', 'projects', 'pages', 'screens', 'nodes', 'components', 'comments', 'references', 'trash'])
export const STITCHKIT_MAX_BODY = 8 * 1024 * 1024

export async function forwardWorkspaceStitchkit(
  ctx: AppContext,
  workspaceId: string,
  userId: string,
  call: { method: string; rest: string; search: string; body?: ArrayBuffer; contentType?: string; signal?: AbortSignal },
) {
  if (!STITCHKIT_PARTS.has(call.rest.split('/')[0] ?? '') || call.rest.split('/').some((part) => part === '..' || part === '')) throw new AppError('ROUTE_NOT_FOUND')
  if (call.body && call.body.byteLength > STITCHKIT_MAX_BODY) throw new AppError('APP_PAYLOAD_TOO_LARGE')
  const actor = await stitchkitActorOf(ctx.db, userId, workspaceId)
  const stream = call.method === 'GET' && /^projects\/[^/]+\/events$/.test(call.rest)
  return ctx.apps.forward('stitchkit', actor, call.method, `/api/${call.rest}${call.search}`, call.body, { contentType: call.contentType, stream, signal: call.signal })
}

// The workspace is being deleted: its Stitchkit projects go to restri-ui's trash and are purged after 30 days.
export async function trashWorkspaceStitchkit(ctx: AppContext, workspaceId: string, userId: string) {
  if (!ctx.apps.enabled('stitchkit')) return
  const actor = { ...(await appActorOf(ctx.db, userId)), workspace: { id: workspaceId, role: 'owner', uiUx: false } }
  const answer = await ctx.apps.forward('stitchkit', actor, 'POST', '/api/workspace/trash')
  if (!answer.ok) throw new AppError('APP_UNAVAILABLE')
}

// Tables of the DBDesign projects linked to the workspace, for the story data model picker.
export async function listLinkedDbdesignTables(ctx: AppContext, workspaceId: string, userId: string) {
  await requireWorkspaceApp(ctx.db, userId, workspaceId, 'dbdesign', false)
  return perLinkedProject(ctx, workspaceId, userId, 'dbdesign', async (actor, projectId) => (await ctx.apps.dbdesignTables(actor, projectId)).tables)
}
