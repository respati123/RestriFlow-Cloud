import type { SQL } from 'bun'
import { parseJson } from '@/lib/validation'

export interface CommitCursor {
  sortAt: string
  id: string
}

export interface CommitListRow {
  id: string
  parentIds: string[]
  message: string
  createdAt: Date
  authorEmail: string
  authorName: string | null
  sortAt: string
}

export interface CommitRecord {
  id: string
  parentIds: string[]
  message: string
  snapshot: unknown
  createdAt: Date
  authorEmail: string
  authorName: string | null
}

// Ignores a commit whose id already exists, so a repeated push does not fail. A commit with a branch id belongs to that branch, not to the workspace head.
export async function insertCommit(
  db: SQL,
  commit: { id: string; workspaceId: string; authorId: string; parentIds: string[]; message: string; snapshot: unknown; branchId?: string | null },
): Promise<void> {
  await db`INSERT INTO commits (id, workspace_id, author_id, parent_ids, message, snapshot, branch_id) VALUES (${commit.id}, ${commit.workspaceId}, ${commit.authorId}, ${JSON.stringify(commit.parentIds)}::text::jsonb, ${commit.message}, ${JSON.stringify(commit.snapshot)}::text::jsonb, ${commit.branchId ?? null}) ON CONFLICT (id) DO NOTHING`
}

// Newest first. `limit` is the number of rows to read. The caller asks for one more to learn whether a next page exists.
// The workspace's own history by default. Pass a branch id to list that branch's commits instead.
export async function listCommitsPage(db: SQL, query: { workspaceId: string; branchId?: string | null; after: CommitCursor | null; limit: number }): Promise<CommitListRow[]> {
  const afterAt = query.after?.sortAt ?? null
  const afterId = query.after?.id ?? null
  const branchId = query.branchId ?? null
  const rows: Array<{ id: unknown; parentIds: unknown; message: unknown; createdAt: Date; authorEmail: unknown; authorName: unknown; sortAt: string }> = await db`SELECT * FROM (SELECT c.id, c.parent_ids AS "parentIds", c.message, c.created_at AS "createdAt", u.email AS "authorEmail", u.name AS "authorName", c.created_at::text AS "sortAt" FROM commits c JOIN users u ON u.id = c.author_id WHERE c.workspace_id = ${query.workspaceId} AND c.branch_id IS NOT DISTINCT FROM ${branchId}::text) q WHERE ${afterAt}::text IS NULL OR (q."sortAt"::timestamptz, q.id::text) < (${afterAt}::timestamptz, ${afterId}::text) ORDER BY q."sortAt"::timestamptz DESC, q.id DESC LIMIT ${query.limit}`
  return rows.map((row) => ({
    id: String(row.id),
    parentIds: parseJson<string[]>(row.parentIds, []),
    message: String(row.message),
    createdAt: row.createdAt,
    authorEmail: String(row.authorEmail),
    authorName: row.authorName ? String(row.authorName) : null,
    sortAt: row.sortAt,
  }))
}

export async function findCommitInWorkspace(db: SQL, workspaceId: string, commitId: string): Promise<CommitRecord | undefined> {
  const [row] = await db`SELECT c.id, c.parent_ids AS "parentIds", c.message, c.snapshot, c.created_at AS "createdAt", COALESCE(u.email, '') AS "authorEmail", u.name AS "authorName" FROM commits c LEFT JOIN users u ON u.id = c.author_id WHERE c.workspace_id = ${workspaceId} AND c.id = ${commitId}`
  return toRecord(row)
}

// True when this id is already a commit of another workspace or of another line (the workspace head or a different branch).
// A repeat in the same line is not reported here.
export async function commitIdUsedElsewhere(db: SQL, commit: { id: string; workspaceId: string; branchId: string | null }): Promise<boolean> {
  const rows = await db`SELECT 1 FROM commits WHERE id = ${commit.id} AND (workspace_id <> ${commit.workspaceId} OR branch_id IS DISTINCT FROM ${commit.branchId}::text) LIMIT 1`
  return rows.length > 0
}

function toRecord(
  row: { id: unknown; parentIds: unknown; message: unknown; snapshot: unknown; createdAt: Date; authorEmail?: unknown; authorName?: unknown } | undefined,
): CommitRecord | undefined {
  if (!row) return undefined
  return {
    id: String(row.id),
    parentIds: parseJson<string[]>(row.parentIds, []),
    message: String(row.message),
    snapshot: parseJson<unknown>(row.snapshot, []),
    createdAt: row.createdAt,
    authorEmail: row.authorEmail ? String(row.authorEmail) : '',
    authorName: row.authorName ? String(row.authorName) : null,
  }
}
