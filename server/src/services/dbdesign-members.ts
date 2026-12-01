import type { AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import { listLinkedProjectIds, listLinkedWorkspaceIds, listAppLinks } from '@/repositories/app-links.repository'
import { listWorkspaceTeam } from '@/repositories/memberships.repository'
import { dbdesignRoleFor, type DbdesignRole } from '@/services/app-access'

export interface DbdesignMember {
  sub: string
  email: string
  role: DbdesignRole
}

type TeamMember = { id: string; email: string; role: string; disciplines: string[] }

// The members a DBDesign project gets from the workspaces that link it. Someone in several of them gets the strongest role.
export function dbdesignMembersFrom(teams: TeamMember[][]): DbdesignMember[] {
  const byUser = new Map<string, DbdesignMember>()
  for (const member of teams.flat()) {
    const role = dbdesignRoleFor(member.role, member.disciplines)
    if (!role) continue
    if (byUser.get(member.id)?.role === 'editor') continue
    byUser.set(member.id, { sub: member.id, email: member.email, role })
  }
  return [...byUser.values()]
}

// Makes a DBDesign project's members match the workspaces that link it. Pass workspaceIds to sync a link change before it is saved.
export async function syncDbdesignProject(ctx: AppContext, appProjectId: string, workspaceIds?: string[]): Promise<void> {
  const linked = workspaceIds ?? (await listLinkedWorkspaceIds(ctx.db, 'dbdesign', appProjectId))
  const teams = await Promise.all(linked.map((workspaceId) => listWorkspaceTeam(ctx.db, workspaceId)))
  await ctx.apps.syncDbdesignMembers(appProjectId, dbdesignMembersFrom(teams))
}

// After a membership or discipline change, the workspace's DBDesign projects are synced. A failure is logged and reconcileDbdesign retries it.
export async function syncWorkspaceDbdesign(ctx: AppContext, workspaceId: string): Promise<void> {
  const links = await listAppLinks(ctx.db, workspaceId, 'dbdesign')
  for (const link of links) await syncQuietly(ctx, link.appProjectId)
}

// Syncs every linked DBDesign project. It runs at startup and on a timer, so a sync that failed earlier is repaired.
export async function reconcileDbdesign(ctx: AppContext): Promise<void> {
  for (const appProjectId of await listLinkedProjectIds(ctx.db, 'dbdesign')) await syncQuietly(ctx, appProjectId)
}

// Runs reconcileDbdesign now and then every five minutes. A failed run is logged and the next one tries again.
export function startDbdesignReconcile(ctx: AppContext, everyMs = 5 * 60_000): void {
  const run = () => reconcileDbdesign(ctx).catch((error: unknown) => ctx.logger.error('DBDesign reconcile failed', { error }))
  void run()
  setInterval(run, everyMs).unref()
}

async function syncQuietly(ctx: AppContext, appProjectId: string): Promise<void> {
  try {
    await syncDbdesignProject(ctx, appProjectId)
  } catch (error) {
    // A project in DBDesign's trash answers not found. It is synced again after a restore, so that is not an error to log.
    if (error instanceof AppError && error.code === 'APP_PROJECT_NOT_FOUND') return
    ctx.logger.error('DBDesign member sync failed', { appProjectId, error })
  }
}
