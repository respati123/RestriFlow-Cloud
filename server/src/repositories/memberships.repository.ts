import type { SQL } from 'bun'
import type { Role } from '@/models/workspace'

export interface MemberCursor {
  rank: number
  sortAt: string
  id: string
}

export interface MemberRow {
  id: string
  email: string
  name: string | null
  role: Role
  joinedAt: Date
  rank: number
  sortAt: string
}

export async function findRole(db: SQL, workspaceId: string, userId: string): Promise<Role | undefined> {
  const [row] = await db`SELECT role FROM memberships WHERE workspace_id = ${workspaceId} AND user_id = ${userId}`
  return row?.role as Role | undefined
}

// Ignores a membership that already exists, so the role of an existing member is not changed.
export async function insertMembership(db: SQL, membership: { workspaceId: string; userId: string; role: Role }): Promise<void> {
  await db`INSERT INTO memberships (workspace_id, user_id, role) VALUES (${membership.workspaceId}, ${membership.userId}, ${membership.role}) ON CONFLICT (workspace_id, user_id) DO NOTHING`
}

export async function updateRole(db: SQL, workspaceId: string, userId: string, role: Role): Promise<void> {
  await db`UPDATE memberships SET role = ${role} WHERE workspace_id = ${workspaceId} AND user_id = ${userId}`
}

export async function deleteMembership(db: SQL, workspaceId: string, userId: string): Promise<void> {
  await db`DELETE FROM memberships WHERE workspace_id = ${workspaceId} AND user_id = ${userId}`
}

export async function listMemberIds(db: SQL, workspaceId: string): Promise<string[]> {
  const rows: Array<{ userId: string }> = await db`SELECT user_id AS "userId" FROM memberships WHERE workspace_id = ${workspaceId}`
  return rows.map((row) => String(row.userId))
}

export async function hasMemberWithEmail(db: SQL, workspaceId: string, email: string): Promise<boolean> {
  const [row] = await db`SELECT 1 FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ${workspaceId} AND lower(u.email) = lower(${email})`
  return row !== undefined
}

// Orders owners first, then editors, then viewers, and joins in time order inside each group.
// `limit` is the number of rows to read. The caller asks for one more to learn whether a next page exists.
export async function listMembersPage(db: SQL, query: { workspaceId: string; after: MemberCursor | null; limit: number }): Promise<MemberRow[]> {
  const afterRank = query.after?.rank ?? null
  const afterAt = query.after?.sortAt ?? null
  const afterId = query.after?.id ?? null
  return db`SELECT * FROM (SELECT u.id, u.email, u.name, m.role, m.created_at AS "joinedAt", CASE m.role WHEN 'owner' THEN 0 WHEN 'editor' THEN 1 ELSE 2 END AS rank, m.created_at::text AS "sortAt" FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.workspace_id = ${query.workspaceId}) q WHERE ${afterRank}::int IS NULL OR (q.rank, q."sortAt"::timestamptz, q.id) > (${afterRank}::int, ${afterAt}::timestamptz, ${afterId}::text) ORDER BY q.rank, q."sortAt"::timestamptz, q.id LIMIT ${query.limit}`
}

export async function listAvailableMembersPage(db: SQL, query: { workspaceId: string; search: string; after: { email: string; id: string } | null; limit: number }): Promise<Array<{ id: string; email: string; name: string | null; sortEmail: string }>> {
  const pattern = `%${query.search}%`
  const afterEmail = query.after?.email ?? null
  const afterId = query.after?.id ?? null
  return db`SELECT * FROM (SELECT u.id, u.email, u.name, lower(u.email) AS "sortEmail" FROM users u WHERE u.email ILIKE ${pattern} AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.workspace_id = ${query.workspaceId} AND m.user_id = u.id)) q WHERE ${afterEmail}::text IS NULL OR (q."sortEmail", q.id) > (${afterEmail}, ${afterId}::text) ORDER BY q."sortEmail", q.id LIMIT ${query.limit}`
}

export async function countMemberships(db: SQL, userId: string): Promise<number> {
  const [row] = await db`SELECT count(*)::int AS count FROM memberships WHERE user_id = ${userId}`
  return row.count
}

export async function listUserWorkspaces(db: SQL, userId: string): Promise<Array<{ id: string; name: string; role: Role }>> {
  return db`SELECT w.id, w.name, m.role FROM memberships m JOIN workspaces w ON w.id = m.workspace_id WHERE m.user_id = ${userId} ORDER BY w.name, w.id LIMIT 200`
}

// Everyone in the workspace with their workspace role and their roles on its projects, for mentions.
export async function listWorkspaceTeam(db: SQL, workspaceId: string): Promise<Array<{ id: string; email: string; role: Role; disciplines: string[] }>> {
  return db`SELECT u.id, u.email, m.role, COALESCE(r.disciplines, '{}') AS disciplines FROM memberships m JOIN users u ON u.id = m.user_id LEFT JOIN LATERAL (SELECT array_agg(DISTINCT pm.discipline ORDER BY pm.discipline) AS disciplines FROM project_members pm JOIN projects p ON p.id = pm.project_id WHERE p.workspace_id = ${workspaceId} AND pm.user_id = u.id) r ON true WHERE m.workspace_id = ${workspaceId} ORDER BY u.email`
}
