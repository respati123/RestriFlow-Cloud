import type { SQL } from 'bun'
import type { KitItemFields, KitItemRow, KitRole } from '@/models/kit-item'

// A scope is a workspace id, or null for the app defaults.
type Scope = string | null

// Bun SQL sends a JS array as text it cannot cast to text[], so the array is written as a Postgres array literal.
export function textArray(values: string[]): string {
  return `{${values.map((value) => `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`).join(',')}}`
}

// A list leaves the files out: it shows what an item is. The files come with a bundle or a single item.
export async function listKitRows(db: SQL, scope: Scope, withFiles: boolean): Promise<KitItemRow[]> {
  if (withFiles)
    return db`SELECT kind, role, name, description, uses, steps, applies_to AS "appliesTo", files, updated_at AS "updatedAt", updated_by AS "updatedBy" FROM kit_items
      WHERE workspace_id IS NOT DISTINCT FROM ${scope}`
  return db`SELECT kind, role, name, description, uses, steps, applies_to AS "appliesTo", '{}'::jsonb AS files, updated_at AS "updatedAt", updated_by AS "updatedBy" FROM kit_items
    WHERE workspace_id IS NOT DISTINCT FROM ${scope}`
}

export async function findKitRow(db: SQL, scope: Scope, name: string): Promise<KitItemRow | undefined> {
  const [row] = await db`SELECT kind, role, name, description, uses, steps, applies_to AS "appliesTo", files, updated_at AS "updatedAt", updated_by AS "updatedBy" FROM kit_items
    WHERE workspace_id IS NOT DISTINCT FROM ${scope} AND name = ${name}`
  return row
}

export async function countKitRows(db: SQL, scope: Scope): Promise<number> {
  const [row] = await db`SELECT count(*)::int AS "count" FROM kit_items WHERE workspace_id IS NOT DISTINCT FROM ${scope}`
  return Number(row.count)
}

// The names, of those given, that are skills of this role in the defaults or in this workspace.
export async function findSkillNames(db: SQL, workspaceId: string | null, role: KitRole, names: string[]): Promise<string[]> {
  if (names.length === 0) return []
  const rows = await db`SELECT name FROM kit_items WHERE kind = 'skill' AND role = ${role} AND name = ANY((${textArray(names)}::text)::text[])
    AND (workspace_id IS NULL OR workspace_id = ${workspaceId})`
  return rows.map((row: { name: string }) => row.name)
}

// The two scopes have their own unique index, so each needs its own conflict target.
export async function upsertKitRow(db: SQL, scope: Scope, item: KitItemFields, userId: string | null): Promise<KitItemRow> {
  const steps = JSON.stringify(item.steps)
  const files = JSON.stringify(item.files)
  const [row] =
    scope === null
      ? await db`INSERT INTO kit_items (workspace_id, kind, role, name, description, uses, steps, applies_to, files, updated_by)
          VALUES (NULL, ${item.kind}, ${item.role}, ${item.name}, ${item.description}, (${textArray(item.uses)}::text)::text[], (${steps}::text)::jsonb,
            (${textArray(item.appliesTo)}::text)::text[], (${files}::text)::jsonb, ${userId})
          ON CONFLICT (name) WHERE workspace_id IS NULL DO UPDATE SET kind = EXCLUDED.kind, role = EXCLUDED.role, description = EXCLUDED.description, uses = EXCLUDED.uses,
            steps = EXCLUDED.steps, applies_to = EXCLUDED.applies_to, files = EXCLUDED.files, updated_by = EXCLUDED.updated_by, updated_at = now()
          RETURNING kind, role, name, description, uses, steps, applies_to AS "appliesTo", files, updated_at AS "updatedAt", updated_by AS "updatedBy"`
      : await db`INSERT INTO kit_items (workspace_id, kind, role, name, description, uses, steps, applies_to, files, updated_by)
          VALUES (${scope}, ${item.kind}, ${item.role}, ${item.name}, ${item.description}, (${textArray(item.uses)}::text)::text[], (${steps}::text)::jsonb,
            (${textArray(item.appliesTo)}::text)::text[], (${files}::text)::jsonb, ${userId})
          ON CONFLICT (workspace_id, name) WHERE workspace_id IS NOT NULL DO UPDATE SET kind = EXCLUDED.kind, role = EXCLUDED.role, description = EXCLUDED.description, uses = EXCLUDED.uses,
            steps = EXCLUDED.steps, applies_to = EXCLUDED.applies_to, files = EXCLUDED.files, updated_by = EXCLUDED.updated_by, updated_at = now()
          RETURNING kind, role, name, description, uses, steps, applies_to AS "appliesTo", files, updated_at AS "updatedAt", updated_by AS "updatedBy"`
  return row
}

export async function deleteKitRow(db: SQL, scope: Scope, name: string): Promise<boolean> {
  const deleted = await db`DELETE FROM kit_items WHERE workspace_id IS NOT DISTINCT FROM ${scope} AND name = ${name} RETURNING name`
  return deleted.length > 0
}
