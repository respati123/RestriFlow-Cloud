import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import type { Role } from '@/models/workspace'
import { bundleFor, effectiveKitItems, type KitItemRow, type KitRole, WORK_ROLES, withStackPointer } from '@/models/kit-item'
import { bundleContent, contentHash, nextVersion } from '@/models/kit-version'
import { listKitRows } from '@/repositories/kit-items.repository'
import {
  clearRoleNotices,
  findLatestRoleVersion,
  findRoleChange,
  findRoleVersion,
  insertRoleVersion,
  listAllStackPicks,
  listPublishedRows,
  listRoleNotices,
  listRoleVersions,
  listStackPicks,
  noticeOverridingWorkspaces,
  type Publication,
  recordRoleChanges,
  replacePublished,
  replaceStackDrafts,
  replaceStackPublished,
} from '@/repositories/kit-publications.repository'
import { requireAccess, requireRole } from '@/services/access'
import { requireAdmin } from '@/services/admin'

const readerRoles: Role[] = ['owner', 'editor', 'viewer']

const STACK_ROLES = new Set<KitRole>(['backend', 'frontend', 'mobile'])

function stackRoleOf(role: unknown): KitRole {
  if (typeof role !== 'string' || !STACK_ROLES.has(role as KitRole)) throw new AppError('KIT_INPUT_INVALID')
  return role as KitRole
}

// Writes a new version of each role whose content, as this workspace gets it from the published kit, differs from its last version.
// A read (no userId) dates the version by the default publish that changed the role, not by the read itself.
async function refreshRoleVersions(db: SQL, workspaceId: string, userId: string | null): Promise<void> {
  const merged = effectiveKitItems(await listPublishedRows(db, null), await listPublishedRows(db, workspaceId))
  const allPicks = await listAllStackPicks(db, workspaceId, true)
  const stacks = merged.filter((item) => item.kind === 'stack')
  const items = merged.filter((item) => item.kind !== 'stack')
  for (const role of WORK_ROLES) {
    const picked = new Set(allPicks.filter((pick) => pick.role === role).map((pick) => pick.name))
    const roleStacks = stacks.filter((stack) => picked.has(stack.name) && stack.appliesTo.includes(role))
    const bundle = withStackPointer(bundleFor(items, role), role, roleStacks)
    const hash = contentHash(bundleContent(bundle, role, roleStacks))
    const previous = await findLatestRoleVersion(db, workspaceId, role)
    const next = nextVersion(previous, hash)
    if (next.version === previous?.version) continue
    const publication: Publication = userId === null ? ((await findRoleChange(db, role)) ?? { at: new Date(), by: null }) : { at: new Date(), by: userId }
    await insertRoleVersion(db, workspaceId, role, { version: next.version, hash, bundle }, publication)
  }
}

// What a workspace that has no override gets for a role from these default items, stacks included.
function defaultRoleContent(rows: KitItemRow[], role: KitRole): string {
  const stacks = rows.filter((item) => item.kind === 'stack')
  return bundleContent(withStackPointer(bundleFor(rows.filter((item) => item.kind !== 'stack'), role), role, stacks), role, stacks)
}

// No access check: the push script runs with database access, and the admin route checks before it calls this.
// Role versions are not written here: each workspace raises its version the next time it reads the kit, so a publish
// costs the same whatever the number of workspaces. The publish records which roles it changed, and when, for those reads.
export async function publishAppDefaults(db: SQL, userId: string | null = null): Promise<void> {
  const before = await listPublishedRows(db, null)
  await db.begin((tx) => replacePublished(tx, null))
  const after = await listPublishedRows(db, null)
  const changed = WORK_ROLES.filter((role) => defaultRoleContent(before, role) !== defaultRoleContent(after, role))
  await recordRoleChanges(db, changed, userId)
  await noticeOverridingWorkspaces(db, changed)
}

export async function publishDefaultKit(db: SQL, userId: string): Promise<void> {
  await requireAdmin(db, userId)
  await publishAppDefaults(db, userId)
}

// Publishes one workspace's drafts and stack picks. The owner alone publishes; the defaults stay as they were published.
export async function publishWorkspaceKit(db: SQL, workspaceId: string, userId: string): Promise<void> {
  await requireRole(db, workspaceId, userId, ['owner'])
  await db.begin(async (tx) => {
    await replacePublished(tx, workspaceId)
    await replaceStackPublished(tx, workspaceId)
  })
  await refreshRoleVersions(db, workspaceId, userId)
  await clearRoleNotices(db, workspaceId)
}

// The bundle an install of a role receives: its latest published version, with the version number.
// A read first raises the workspace's versions to what is published now, so the bundle is never older than the publish.
export async function workspaceRoleBundle(db: SQL, workspaceId: string, role: KitRole): Promise<{ version: number; items: KitItemRow[] }> {
  await refreshRoleVersions(db, workspaceId, null)
  return latestRoleBundle(db, workspaceId, role)
}

async function latestRoleBundle(db: SQL, workspaceId: string, role: KitRole): Promise<{ version: number; items: KitItemRow[] }> {
  const latest = await findLatestRoleVersion(db, workspaceId, role)
  return { version: latest?.version ?? 0, items: latest?.bundle ?? [] }
}

// One published version of a role, as an install of that version receives it.
export async function workspaceRoleBundleAt(db: SQL, workspaceId: string, role: KitRole, version: number): Promise<{ version: number; items: KitItemRow[] }> {
  const stored = await findRoleVersion(db, workspaceId, role, version)
  if (!stored) throw new AppError('KIT_NOT_FOUND')
  return { version, items: stored.bundle }
}

// The stacks the workspace picked for one role, with their own files. They are not merged into the role's rules,
// so an install can write them apart. shortcut: read at request time, not pinned per role version, upgrade when versions store them.
export async function pickedStacks(db: SQL, workspaceId: string, role: KitRole): Promise<Array<{ name: string; files: Record<string, string> }>> {
  return stackFilesOf(db, workspaceId, role, await listStackPicks(db, workspaceId, role, true), true)
}

// The files of one role's picked stacks: from the published kit, or from the drafts when the owner reads the draft picks.
async function stackFilesOf(db: SQL, workspaceId: string, role: KitRole, picks: string[], published: boolean) {
  const rows = published
    ? effectiveKitItems(await listPublishedRows(db, null), await listPublishedRows(db, workspaceId))
    : effectiveKitItems(await listKitRows(db, null, true), await listKitRows(db, workspaceId, true))
  const picked = new Set(picks)
  return rows
    .filter((item) => item.kind === 'stack' && picked.has(item.name) && item.appliesTo.includes(role))
    .map(({ name, files }) => ({ name, files }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

// The stacks available for one role (backend, frontend, or mobile) and the workspace's picks for it, with the files of the picks.
// Owners see draft picks; other members see the published picks.
export async function stackPicksOf(db: SQL, workspaceId: string, userId: string, role: unknown) {
  const access = await requireAccess(db, workspaceId, userId, readerRoles)
  const targetRole = stackRoleOf(role)
  const published = access.role !== 'owner'
  const stacks = [...(await listKitRows(db, null, false)), ...(await listKitRows(db, workspaceId, false))].filter(
    (item) => item.kind === 'stack' && item.appliesTo.includes(targetRole),
  )
  const picks = await listStackPicks(db, workspaceId, targetRole, published)
  return {
    picks,
    stacks: [...new Set(stacks.map((item) => item.name))].sort(),
    pickedStacks: await stackFilesOf(db, workspaceId, targetRole, picks, published),
    canManage: access.role === 'owner',
  }
}

export async function defaultStacksOf(db: SQL, userId: string, role: unknown) {
  await requireAdmin(db, userId)
  const targetRole = stackRoleOf(role)
  const stacks = (await listKitRows(db, null, false)).filter((item) => item.kind === 'stack' && item.appliesTo.includes(targetRole))
  return {
    picks: [] as string[],
    stacks: [...new Set(stacks.map((item) => item.name))].sort(),
    canManage: false,
  }
}

// Saves the owner's stack picks for one role as drafts. They reach agents with the workspace's next publish.
export async function setStackPicks(db: SQL, workspaceId: string, userId: string, role: unknown, names: unknown) {
  await requireRole(db, workspaceId, userId, ['owner'])
  const targetRole = stackRoleOf(role)
  // A role takes one stack or none.
  if (!Array.isArray(names) || names.length > 1 || names.some((name) => typeof name !== 'string') || new Set(names).size !== names.length) {
    throw new AppError('KIT_INPUT_INVALID')
  }
  const known = new Set(
    [...(await listKitRows(db, null, false)), ...(await listKitRows(db, workspaceId, false))]
      .filter((item) => item.kind === 'stack' && item.appliesTo.includes(targetRole))
      .map((item) => item.name),
  )
  if (names.some((name) => !known.has(name))) throw new AppError('KIT_INPUT_INVALID')
  await replaceStackDrafts(db, workspaceId, targetRole, names)
  return { picks: await listStackPicks(db, workspaceId, targetRole, false) }
}

export async function roleNoticesOf(db: SQL, workspaceId: string, userId: string) {
  await requireRole(db, workspaceId, userId, ['owner'])
  return { roles: await listRoleNotices(db, workspaceId) }
}

function workRoleOf(role: unknown): KitRole {
  if (!(WORK_ROLES as readonly unknown[]).includes(role)) throw new AppError('KIT_INPUT_INVALID')
  return role as KitRole
}

// The published versions of one role, newest first.
export async function roleVersionsOf(db: SQL, workspaceId: string, userId: string, role: unknown) {
  await requireAccess(db, workspaceId, userId, readerRoles)
  await refreshRoleVersions(db, workspaceId, null)
  return { versions: await listRoleVersions(db, workspaceId, workRoleOf(role)) }
}

// For each role the caller has installed, the latest version the workspace publishes and whether an update is due.
export async function kitVersionCheck(db: SQL, workspaceId: string, userId: string, installed: Record<string, number>) {
  await requireAccess(db, workspaceId, userId, readerRoles)
  await refreshRoleVersions(db, workspaceId, null)
  const roles = WORK_ROLES.filter((role) => Object.keys(installed).length === 0 || installed[role] !== undefined)
  const checked = []
  for (const role of roles) {
    const latest = (await latestRoleBundle(db, workspaceId, role)).version
    const current = installed[role] ?? null
    checked.push({ role, installed: current, latest, updateAvailable: current !== null && current < latest })
  }
  return { roles: checked }
}
