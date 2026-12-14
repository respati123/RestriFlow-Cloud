import type { SQL } from 'bun'
import type { KitItemRow, KitRole } from '@/models/kit-item'
import { textArray } from '@/repositories/kit-items.repository'

// A scope is a workspace id, or null for the app defaults.
type Scope = string | null

export interface StoredRoleVersion {
  version: number
  hash: string
  bundle: KitItemRow[]
}

// Replaces a scope's published items with its drafts. Runs inside the transaction the caller opened.
export async function replacePublished(tx: SQL, scope: Scope): Promise<void> {
  await tx`DELETE FROM kit_published_items WHERE workspace_id IS NOT DISTINCT FROM ${scope}`
  await tx`INSERT INTO kit_published_items (workspace_id, kind, role, name, description, uses, steps, applies_to, files)
    SELECT workspace_id, kind, role, name, description, uses, steps, applies_to, files FROM kit_items WHERE workspace_id IS NOT DISTINCT FROM ${scope}`
}

export async function listPublishedRows(db: SQL, scope: Scope): Promise<KitItemRow[]> {
  return db`SELECT kind, role, name, description, uses, steps, applies_to AS "appliesTo", files, published_at AS "updatedAt", NULL::text AS "updatedBy"
    FROM kit_published_items WHERE workspace_id IS NOT DISTINCT FROM ${scope}`
}

export async function findLatestRoleVersion(db: SQL, workspaceId: string, role: KitRole): Promise<StoredRoleVersion | undefined> {
  const [row] = await db`SELECT version, content_hash AS hash, bundle FROM kit_role_versions
    WHERE workspace_id = ${workspaceId} AND role = ${role} ORDER BY version DESC LIMIT 1`
  return row
}

export async function findRoleVersion(db: SQL, workspaceId: string, role: KitRole, version: number): Promise<StoredRoleVersion | undefined> {
  const [row] = await db`SELECT version, content_hash AS hash, bundle FROM kit_role_versions
    WHERE workspace_id = ${workspaceId} AND role = ${role} AND version = ${version}`
  return row
}

// The versions of one role, newest first, with when each was published.
export async function listRoleVersions(db: SQL, workspaceId: string, role: KitRole): Promise<Array<{ version: number; publishedAt: Date }>> {
  return db`SELECT version, published_at AS "publishedAt" FROM kit_role_versions WHERE workspace_id = ${workspaceId} AND role = ${role} ORDER BY version DESC`
}

export interface Publication {
  at: Date
  by: string | null
}

// Two reads can compute the same new version at once; the first insert wins and the other one is a no-op.
export async function insertRoleVersion(db: SQL, workspaceId: string, role: KitRole, stored: StoredRoleVersion, publication: Publication): Promise<void> {
  const bundle = JSON.stringify(stored.bundle)
  await db`INSERT INTO kit_role_versions (workspace_id, role, version, content_hash, bundle, published_at, published_by)
    VALUES (${workspaceId}, ${role}, ${stored.version}, ${stored.hash}, (${bundle}::text)::jsonb, ${publication.at}, ${publication.by})
    ON CONFLICT (workspace_id, role, version) DO NOTHING`
}

// The default publish that changed each of these roles, now. Roles it did not change keep their earlier time.
export async function recordRoleChanges(db: SQL, roles: KitRole[], userId: string | null): Promise<void> {
  if (roles.length === 0) return
  await db`INSERT INTO kit_role_changes (role, changed_at, changed_by)
    SELECT role, now(), ${userId} FROM unnest((${textArray(roles)}::text)::text[]) AS role
    ON CONFLICT (role) DO UPDATE SET changed_at = excluded.changed_at, changed_by = excluded.changed_by`
}

export async function findRoleChange(db: SQL, role: KitRole): Promise<Publication | undefined> {
  const [row] = await db`SELECT changed_at AS at, changed_by AS by FROM kit_role_changes WHERE role = ${role}`
  return row
}

// One statement for every workspace that overrides one of the roles, so a default publish does not visit each workspace.
export async function noticeOverridingWorkspaces(db: SQL, roles: KitRole[]): Promise<void> {
  if (roles.length === 0) return
  await db`INSERT INTO kit_role_notices (workspace_id, role)
    SELECT DISTINCT workspace_id, role FROM kit_published_items
    WHERE workspace_id IS NOT NULL AND kind = 'role' AND role = ANY((${textArray(roles)}::text)::text[])
    ON CONFLICT (workspace_id, role) DO NOTHING`
}

// A workspace's stack picks: the drafts (published = false) or the names live in its published kit, per role.
export async function listStackPicks(db: SQL, workspaceId: string, role: KitRole, published: boolean): Promise<string[]> {
  const rows = await db`SELECT name FROM kit_stack_picks WHERE workspace_id = ${workspaceId} AND role = ${role} AND published = ${published} ORDER BY name`
  return rows.map((row: { name: string }) => row.name)
}

export async function listAllStackPicks(db: SQL, workspaceId: string, published: boolean): Promise<Array<{ role: KitRole; name: string }>> {
  return db`SELECT role, name FROM kit_stack_picks WHERE workspace_id = ${workspaceId} AND published = ${published} ORDER BY role, name`
}

export async function replaceStackDrafts(db: SQL, workspaceId: string, role: KitRole, names: string[]): Promise<void> {
  await db.begin(async (tx) => {
    await tx`DELETE FROM kit_stack_picks WHERE workspace_id = ${workspaceId} AND role = ${role} AND published = false`
    for (const name of names) {
      await tx`INSERT INTO kit_stack_picks (workspace_id, role, name, published) VALUES (${workspaceId}, ${role}, ${name}, false)`
    }
  })
}

// Copies the stack drafts over the live picks. Runs inside the transaction the caller opened.
export async function replaceStackPublished(tx: SQL, workspaceId: string): Promise<void> {
  await tx`DELETE FROM kit_stack_picks WHERE workspace_id = ${workspaceId} AND published = true`
  await tx`INSERT INTO kit_stack_picks (workspace_id, role, name, published) SELECT workspace_id, role, name, true FROM kit_stack_picks WHERE workspace_id = ${workspaceId} AND published = false`
}


export async function listRoleNotices(db: SQL, workspaceId: string): Promise<KitRole[]> {
  const rows = await db`SELECT role FROM kit_role_notices WHERE workspace_id = ${workspaceId} ORDER BY role`
  return rows.map((row: { role: KitRole }) => row.role)
}

export async function clearRoleNotices(db: SQL, workspaceId: string): Promise<void> {
  await db`DELETE FROM kit_role_notices WHERE workspace_id = ${workspaceId}`
}
