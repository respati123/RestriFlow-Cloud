import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import {
  bundleFor,
  effectiveKitItems,
  KIT_KINDS,
  KIT_ROLES,
  KitInputError,
  type KitItemFields,
  type KitItemRow,
  type KitKind,
  type KitRole,
  MAX_KIT_ITEMS_PER_SCOPE,
  parseKitItem,
} from '@/models/kit-item'
import type { Role } from '@/models/workspace'
import { countKitRows, deleteKitRow, findKitRow, findSkillNames, listKitRows, upsertKitRow } from '@/repositories/kit-items.repository'
import { listPublishedRows } from '@/repositories/kit-publications.repository'
import { requireAccess, requireRole } from '@/services/access'
import { requireAdmin } from '@/services/admin'
import { pickedStacks, workspaceRoleBundle, workspaceRoleBundleAt } from '@/services/kit-publish'

const readerRoles: Role[] = ['owner', 'editor', 'viewer']

// Names the routes use for their own endpoints, so an item cannot take one.
const RESERVED_NAMES = new Set(['bundle', 'publish', 'versions', 'notices', 'stacks'])

// A list shows what an item is. Its files come only with a bundle or a single item.
function summaryOf({ files: _files, ...rest }: KitItemRow & { source?: string }) {
  return rest
}

export interface KitFilter {
  kind?: unknown
  role?: unknown
  view?: unknown
}

// Filters come from the query string, so each is checked against its list before it reaches the SQL.
function filterOf(filter: KitFilter): { kind?: KitKind; role?: KitRole } {
  const kind = filter.kind == null || filter.kind === '' ? undefined : filter.kind
  const role = filter.role == null || filter.role === '' ? undefined : filter.role
  if (kind !== undefined && !(KIT_KINDS as readonly unknown[]).includes(kind)) throw new AppError('KIT_INPUT_INVALID')
  if (role !== undefined && !(KIT_ROLES as readonly unknown[]).includes(role)) throw new AppError('KIT_INPUT_INVALID')
  return { kind: kind as KitKind | undefined, role: role as KitRole | undefined }
}

function matches(item: KitItemRow, filter: { kind?: KitKind; role?: KitRole }): boolean {
  return (!filter.kind || item.kind === filter.kind) && (!filter.role || item.role === filter.role)
}

function parsed(input: unknown, name: unknown): KitItemFields {
  if (typeof name !== 'string' || RESERVED_NAMES.has(name)) throw new AppError('KIT_INPUT_INVALID')
  try {
    return parseKitItem({ ...(input as object), name })
  } catch (error) {
    if (error instanceof KitInputError) throw new AppError('KIT_INPUT_INVALID')
    throw error
  }
}

// A workflow may use only skills that exist for its role where it is saved. A workspace also sees the defaults.
async function checkUses(db: SQL, scope: string | null, item: KitItemFields): Promise<void> {
  if (item.uses.length === 0) return
  const found = await findSkillNames(db, scope, item.role, item.uses)
  if (found.length !== item.uses.length) throw new AppError('KIT_INPUT_INVALID')
}

// A new item counts against the scope's limit; replacing one does not. A workspace item can only override a default of the same kind and role.
async function save(db: SQL, scope: string | null, input: unknown, name: unknown, userId: string | null): Promise<KitItemRow> {
  const item = parsed(input, name)
  await checkUses(db, scope, item)
  const existing = await findKitRow(db, scope, item.name)
  if (!existing && (await countKitRows(db, scope)) >= MAX_KIT_ITEMS_PER_SCOPE) throw new AppError('KIT_LIMIT_REACHED')
  if (scope !== null) {
    const fallback = await findKitRow(db, null, item.name)
    if (fallback && (fallback.kind !== item.kind || fallback.role !== item.role)) throw new AppError('KIT_INPUT_INVALID')
  }
  return upsertKitRow(db, scope, item, userId)
}

// What a workspace gets from the published kit: the published defaults, with its own published items replacing those of the same name.
async function publishedKit(db: SQL, workspaceId: string): Promise<Array<KitItemRow & { source: 'global' | 'override' | 'workspace' }>> {
  return effectiveKitItems(await listPublishedRows(db, null), await listPublishedRows(db, workspaceId))
}

// Members and agents read the published kit only. Drafts are never in it.
export async function listWorkspaceKit(db: SQL, workspaceId: string, userId: string, filter: KitFilter) {
  await requireAccess(db, workspaceId, userId, readerRoles)
  const wanted = filterOf(filter)
  return (await publishedKit(db, workspaceId)).filter((item) => matches(item, wanted)).map(summaryOf)
}

// The owner's view of the workspace kit: the drafts that apply there, with their files, each marked when it differs from what is published.
export async function listWorkspaceDrafts(db: SQL, workspaceId: string, userId: string, filter: KitFilter) {
  await requireRole(db, workspaceId, userId, ['owner'])
  const wanted = filterOf(filter)
  const published = new Map((await publishedKit(db, workspaceId)).map((item) => [item.name, contentKey(item)]))
  const drafts = effectiveKitItems(await listKitRows(db, null, true), await listKitRows(db, workspaceId, true))
  return drafts
    .filter((item) => matches(item, wanted))
    .map((item) => ({ ...item, pending: published.get(item.name) !== contentKey(item) }))
}

// What a draft changes for agents: its kind, text, files, and the roles it applies to. Who saved it and when do not count.
function contentKey(item: KitItemRow): string {
  return JSON.stringify({ kind: item.kind, role: item.role, description: item.description, uses: item.uses, steps: item.steps, appliesTo: item.appliesTo, files: item.files })
}

// The files a role's install needs, at its latest published version, or at an older one when a version is asked for.
export async function bundleWorkspaceKit(db: SQL, workspaceId: string, userId: string, role: unknown, version?: unknown) {
  const access = await requireAccess(db, workspaceId, userId, readerRoles)
  const wanted = filterOf({ role })
  if (!wanted.role) throw new AppError('KIT_INPUT_INVALID')
  const canManage = access.role === 'owner'
  const stacks = await pickedStacks(db, workspaceId, wanted.role)
  if (version === undefined || version === null || version === '') return { ...(await workspaceRoleBundle(db, workspaceId, wanted.role)), stacks, canManage }
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) throw new AppError('KIT_INPUT_INVALID')
  return { ...(await workspaceRoleBundleAt(db, workspaceId, wanted.role, version)), stacks, canManage }
}

// One file of a stack the workspace picked for the role: its rules.md by default. Only the exact paths the stack holds are
// found, so a path such as ../ matches nothing.
export async function readPickedStack(db: SQL, workspaceId: string, userId: string, args: { role: unknown; name: unknown; path: unknown }) {
  await requireAccess(db, workspaceId, userId, readerRoles)
  const wanted = filterOf({ role: args.role })
  const path = args.path ?? 'rules.md'
  if (!wanted.role || typeof args.name !== 'string' || typeof path !== 'string') throw new AppError('KIT_INPUT_INVALID')
  const stack = (await pickedStacks(db, workspaceId, wanted.role)).find((item) => item.name === args.name)
  if (!stack || !Object.hasOwn(stack.files, path)) throw new AppError('KIT_NOT_FOUND')
  return { name: stack.name, path, text: stack.files[path] }
}

// The app defaults for one role, with their files, for the admin page. The default stacks that apply to the role come in stacks.
export async function bundleDefaultKit(db: SQL, userId: string, role: unknown) {
  await requireAdmin(db, userId)
  const wanted = filterOf({ role })
  if (!wanted.role) throw new AppError('KIT_INPUT_INVALID')
  const target = wanted.role
  const rows = await listKitRows(db, null, true)
  const stacks = rows
    .filter((item) => item.kind === 'stack' && item.appliesTo.includes(target))
    .map(({ name, files }) => ({ name, files }))
    .sort((a, b) => a.name.localeCompare(b.name))
  return { items: bundleFor(rows, target), stacks }
}

export async function getWorkspaceKitItem(db: SQL, workspaceId: string, userId: string, name: unknown) {
  await requireAccess(db, workspaceId, userId, readerRoles)
  if (typeof name !== 'string') throw new AppError('KIT_NOT_FOUND')
  const item = (await publishedKit(db, workspaceId)).find((candidate) => candidate.name === name)
  if (!item) throw new AppError('KIT_NOT_FOUND')
  return item
}

// Only the workspace owner writes the workspace's items.
export async function saveWorkspaceKitItem(db: SQL, workspaceId: string, userId: string, name: unknown, input: unknown) {
  await requireRole(db, workspaceId, userId, ['owner'])
  const saved = await save(db, workspaceId, input, name, userId)
  return { ...saved, source: (await findKitRow(db, null, saved.name)) ? 'override' : 'workspace' }
}

// Removing an override brings the default back in this workspace.
export async function deleteWorkspaceKitItem(db: SQL, workspaceId: string, userId: string, name: unknown): Promise<void> {
  await requireRole(db, workspaceId, userId, ['owner'])
  if (typeof name !== 'string' || !(await deleteKitRow(db, workspaceId, name))) throw new AppError('KIT_NOT_FOUND')
}

// The app defaults belong to the app admin.
export async function listDefaultKit(db: SQL, userId: string, filter: KitFilter) {
  await requireAdmin(db, userId)
  const wanted = filterOf(filter)
  return (await listKitRows(db, null, false)).filter((item) => matches(item, wanted)).map(summaryOf)
}

export async function getDefaultKitItem(db: SQL, userId: string, name: unknown) {
  await requireAdmin(db, userId)
  if (typeof name !== 'string') throw new AppError('KIT_NOT_FOUND')
  const item = await findKitRow(db, null, name)
  if (!item) throw new AppError('KIT_NOT_FOUND')
  return item
}

export async function saveDefaultKitItem(db: SQL, userId: string, name: unknown, input: unknown) {
  await requireAdmin(db, userId)
  return save(db, null, input, name, userId)
}

export async function deleteDefaultKitItem(db: SQL, userId: string, name: unknown): Promise<void> {
  await requireAdmin(db, userId)
  if (typeof name !== 'string' || !(await deleteKitRow(db, null, name))) throw new AppError('KIT_NOT_FOUND')
}
