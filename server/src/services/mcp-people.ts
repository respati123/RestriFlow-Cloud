import type { SQL } from 'bun'
import type { AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import { decodeCursor } from '@/lib/pagination'
import type { McpPrincipal, McpTool } from '@/models/mcp'
import type { AuthUser } from '@/models/workspace'
import { findUserById } from '@/repositories/users.repository'
import { requireTool, requireWorkspace } from '@/services/mcp-access'
import { requireRole } from '@/services/access'
import { assignUserRoles, createUserRole, cancelUserInvite, inviteUser, listUserInvitesForAdmin, listUserRoleMaster, listUsersForAdmin, removeUserRole, setAppAdminStatus } from '@/services/admin-users'
import { listWorkspacesForAdmin } from '@/services/admin-workspaces'
import { listAllMcpKeysPage, revokeMcpKeyAsAdmin } from '@/services/mcp-keys'
import { addExistingMember, changeMemberRole, removeMember } from '@/services/members'
import { cancelInvite, createInvite } from '@/services/invites'
import { readAllNotifications } from '@/services/notifications'
import { resolvePlanningComment } from '@/services/planning'

// The web app's people tools, run with the key's own user and roles. Every service still checks the role it needs.
// An invite's token is a secret that joins the workspace, so the answer leaves it out: the email carries it.

const INVITE_ROLES = ['editor', 'viewer'] as const
const EMAIL = /^\S+@\S+\.\S+$/

async function actorOf(db: SQL, principal: McpPrincipal): Promise<AuthUser> {
  const user = await findUserById(db, principal.userId)
  if (!user) throw new AppError('ACCOUNT_NOT_FOUND')
  return user
}

function withoutSecrets<T extends Record<string, unknown>>(value: T): Omit<T, 'token' | 'inviteUrl'> {
  const { token: _token, inviteUrl: _inviteUrl, ...rest } = value
  return rest
}

function memberRole(value: unknown): 'editor' | 'viewer' {
  if (value === 'editor' || value === 'viewer') return value
  throw new AppError('MEMBER_ROLE_INVALID')
}

function email(value: unknown): string {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (!EMAIL.test(text) || text.length > 254) throw new AppError('INVITE_EMAIL_INVALID')
  return text
}

function limitOf(value: unknown): number {
  const number = Number(value)
  return Number.isInteger(number) && number >= 1 && number <= 100 ? number : 50
}

function gated(principal: McpPrincipal, tool: McpTool) {
  requireTool(principal, tool)
}

export async function markMcpNotificationsRead(db: SQL, principal: McpPrincipal, workspaceId: unknown) {
  await requireWorkspace(db, principal, 'notifications_mark_all_read', workspaceId)
  await readAllNotifications(db, principal.userId)
  return { markedAll: true }
}

export async function resolveMcpPlanningComment(db: SQL, principal: McpPrincipal, workspaceId: unknown, commentId: unknown) {
  const id = await requireWorkspace(db, principal, 'planning_comment_resolve', workspaceId)
  if (typeof commentId !== 'string') throw new AppError('PLANNING_NOT_FOUND')
  await resolvePlanningComment(db, id, principal.userId, commentId)
  return { resolved: true, commentId }
}

export async function addMcpMember(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(ctx.db, principal, 'member_add', workspaceId)
  await requireRole(ctx.db, id, principal.userId, ['owner'])
  if (typeof args.userId !== 'string' || args.userId.trim() === '') throw new AppError('MEMBER_INPUT_INVALID')
  const role = memberRole(args.role)
  await addExistingMember(ctx, id, args.userId.trim(), role)
  return { member: { userId: args.userId.trim(), role } }
}

export async function changeMcpMemberRole(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(ctx.db, principal, 'member_role_set', workspaceId)
  await requireRole(ctx.db, id, principal.userId, ['owner'])
  if (typeof args.userId !== 'string') throw new AppError('MEMBER_INPUT_INVALID')
  const role = memberRole(args.role)
  await changeMemberRole(ctx, id, args.userId, role)
  return { member: { userId: args.userId, role } }
}

// A member may remove themselves; removing someone else is the owner's.
export async function removeMcpMember(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(ctx.db, principal, 'member_remove', workspaceId)
  if (typeof args.userId !== 'string') throw new AppError('MEMBER_INPUT_INVALID')
  const actorRole = await requireRole(ctx.db, id, principal.userId, ['owner', 'editor', 'viewer'])
  await removeMember(ctx, id, await actorOf(ctx.db, principal), actorRole, args.userId)
  return { removed: true, userId: args.userId }
}

export async function createMcpInvite(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(ctx.db, principal, 'invite_create', workspaceId)
  await requireRole(ctx.db, id, principal.userId, ['owner'])
  const role = INVITE_ROLES.includes(args.role as never) ? (args.role as 'editor' | 'viewer') : null
  if (!role) throw new AppError('INVITE_ROLE_INVALID')
  const created = await createInvite(ctx, id, await actorOf(ctx.db, principal), email(args.email), role)
  return withoutSecrets(created)
}

export async function cancelMcpInvite(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, inviteId: unknown) {
  const id = await requireWorkspace(ctx.db, principal, 'invite_cancel', workspaceId)
  await requireRole(ctx.db, id, principal.userId, ['owner'])
  if (typeof inviteId !== 'string') throw new AppError('INVITE_INVALID')
  await cancelInvite(ctx, id, inviteId)
  return { cancelled: true, inviteId }
}

// The app admin tools do not name a workspace.
export async function listMcpAdminUsers(db: SQL, principal: McpPrincipal, args: Record<string, unknown>) {
  gated(principal, 'admin_users_list')
  const page = await listUsersForAdmin(db, principal.userId, typeof args.search === 'string' ? args.search : '', limitOf(args.limit), decodeCursor(typeof args.cursor === 'string' ? args.cursor : null))
  return { users: page.items, nextCursor: page.nextCursor }
}

export async function setMcpAppAdmin(db: SQL, principal: McpPrincipal, args: Record<string, unknown>) {
  gated(principal, 'admin_user_set_app_admin')
  if (typeof args.userId !== 'string' || typeof args.isAdmin !== 'boolean') throw new AppError('APP_ADMIN_INPUT_INVALID')
  await setAppAdminStatus(db, principal.userId, args.userId, args.isAdmin)
  return { userId: args.userId, isAdmin: args.isAdmin }
}

export async function setMcpUserRoles(db: SQL, principal: McpPrincipal, args: Record<string, unknown>) {
  gated(principal, 'admin_user_roles_set')
  if (typeof args.userId !== 'string' || !Array.isArray(args.roles) || args.roles.some((role) => typeof role !== 'string')) throw new AppError('APP_ADMIN_INPUT_INVALID')
  await assignUserRoles(db, principal.userId, args.userId, args.roles as string[])
  return { userId: args.userId, roles: args.roles }
}

export async function inviteMcpUser(ctx: AppContext, principal: McpPrincipal, args: Record<string, unknown>) {
  gated(principal, 'admin_user_invite')
  const created = await inviteUser(ctx, await actorOf(ctx.db, principal), email(args.email))
  return withoutSecrets(created)
}

export async function cancelMcpUserInvite(db: SQL, principal: McpPrincipal, args: Record<string, unknown>) {
  gated(principal, 'admin_user_invite_cancel')
  if (typeof args.inviteId !== 'string') throw new AppError('APP_ADMIN_INPUT_INVALID')
  await cancelUserInvite(db, principal.userId, args.inviteId)
  return { cancelled: true, inviteId: args.inviteId }
}

export async function listMcpUserInvites(db: SQL, principal: McpPrincipal, args: Record<string, unknown>) {
  gated(principal, 'admin_user_invites_list')
  const page = await listUserInvitesForAdmin(db, principal.userId, limitOf(args.limit), decodeCursor(typeof args.cursor === 'string' ? args.cursor : null))
  return { invites: page.items, nextCursor: page.nextCursor }
}

export async function listMcpUserRoles(db: SQL, principal: McpPrincipal) {
  gated(principal, 'admin_roles_list')
  return { roles: await listUserRoleMaster(db, principal.userId) }
}

export async function createMcpUserRole(db: SQL, principal: McpPrincipal, args: Record<string, unknown>) {
  gated(principal, 'admin_role_create')
  if (typeof args.name !== 'string') throw new AppError('USER_ROLE_NAME_INVALID')
  return { role: await createUserRole(db, principal.userId, args.name) }
}

export async function deleteMcpUserRole(db: SQL, principal: McpPrincipal, args: Record<string, unknown>) {
  gated(principal, 'admin_role_delete')
  if (typeof args.roleId !== 'string') throw new AppError('USER_ROLE_NOT_FOUND')
  await removeUserRole(db, principal.userId, args.roleId)
  return { deleted: true, roleId: args.roleId }
}

export async function listMcpAdminWorkspaces(db: SQL, principal: McpPrincipal, args: Record<string, unknown>) {
  gated(principal, 'admin_workspaces_list')
  const page = await listWorkspacesForAdmin(db, principal.userId, typeof args.search === 'string' ? args.search : '', limitOf(args.limit), decodeCursor(typeof args.cursor === 'string' ? args.cursor : null))
  return { workspaces: page.items, nextCursor: page.nextCursor }
}

export async function listMcpAdminKeys(db: SQL, principal: McpPrincipal, args: Record<string, unknown>) {
  gated(principal, 'admin_mcp_keys_list')
  const page = await listAllMcpKeysPage(db, principal.userId, typeof args.q === 'string' ? args.q : '', limitOf(args.limit), decodeCursor(typeof args.cursor === 'string' ? args.cursor : null))
  return { keys: page.items, nextCursor: page.nextCursor }
}

export async function revokeMcpAdminKey(db: SQL, principal: McpPrincipal, args: Record<string, unknown>) {
  gated(principal, 'admin_mcp_key_revoke')
  if (typeof args.keyId !== 'string') throw new AppError('MCP_KEY_NOT_FOUND')
  await revokeMcpKeyAsAdmin(db, principal.userId, args.keyId)
  return { revoked: true, keyId: args.keyId }
}
