import type { SQL } from 'bun'
import type { AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import type { McpPrincipal } from '@/models/mcp'
import { changeMyName } from '@/services/accounts'
import { createWorkspaceDbdesign, linkAppProject, listAvailableAppProjects, listWorkspaceApps, trashWorkspaceDbdesign, unlinkAppProject, appNameOf } from '@/services/app-integrations'
import { requireWorkspace } from '@/services/mcp-access'
import { deleteSessionById, listLiveSessions } from '@/repositories/sessions.repository'

// The web app's account and app-link actions, run with the key's own user. The services keep their owner checks.

export async function listMcpSessions(db: SQL, principal: McpPrincipal) {
  const sessions = await listLiveSessions(db, principal.userId)
  return {
    sessions: sessions.map((item) => ({ id: item.id, client: item.client, device: item.device, createdAt: item.createdAt.toISOString(), lastUsedAt: item.lastUsedAt.toISOString() })),
  }
}

export async function revokeMcpSession(db: SQL, principal: McpPrincipal, sessionId: unknown) {
  if (typeof sessionId !== 'string' || !(await deleteSessionById(db, principal.userId, sessionId))) throw new AppError('SESSION_NOT_FOUND')
  return { revoked: true, sessionId }
}

export async function setMcpMyName(db: SQL, principal: McpPrincipal, name: unknown) {
  const saved = await changeMyName(db, principal.userId, name)
  return { user: { id: principal.userId, name: saved } }
}

export async function listMcpLinkedApps(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown) {
  const id = await requireWorkspace(ctx.db, principal, 'apps_list', workspaceId)
  return listWorkspaceApps(ctx, id, principal.userId)
}

export async function listMcpAvailableAppProjects(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, app: unknown) {
  const id = await requireWorkspace(ctx.db, principal, 'app_projects_available', workspaceId)
  return { projects: await listAvailableAppProjects(ctx, id, principal.userId, appNameOf(app)) }
}

export async function linkMcpAppProject(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(ctx.db, principal, 'app_project_link', workspaceId)
  return { link: await linkAppProject(ctx, id, principal.userId, appNameOf(args.app), { appProjectId: args.appProjectId }) }
}

export async function unlinkMcpAppProject(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, linkId: unknown) {
  const id = await requireWorkspace(ctx.db, principal, 'app_project_unlink', workspaceId)
  if (typeof linkId !== 'string') throw new AppError('APP_LINK_NOT_FOUND')
  await unlinkAppProject(ctx, id, principal.userId, linkId)
  return { unlinked: true, linkId }
}

export async function createMcpDbdesignWorkspace(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, name: unknown) {
  const id = await requireWorkspace(ctx.db, principal, 'workspace_dbdesign_create', workspaceId)
  return createWorkspaceDbdesign(ctx, id, principal.userId, { name })
}

export async function setMcpDbdesignWorkspaceTrashed(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, tool: 'workspace_dbdesign_trash' | 'workspace_dbdesign_restore') {
  const id = await requireWorkspace(ctx.db, principal, tool, workspaceId)
  await trashWorkspaceDbdesign(ctx, id, principal.userId, tool === 'workspace_dbdesign_restore')
  return { trashed: tool === 'workspace_dbdesign_trash' }
}
