import type { SQL } from 'bun'

export interface BranchRecord {
  id: string
  workspaceId: string
  name: string
  description: string
  headCommitId: string | null
  // The head the branch was made from. Null for an empty base, see migration 0049.
  baseCommitId: string | null
  createdBy: string
  createdAt: Date
  mergedAt: Date | null
}

type BranchRow = {
  id: unknown
  workspaceId: unknown
  name: unknown
  description: unknown
  headCommitId: unknown
  baseCommitId: unknown
  createdBy: unknown
  createdAt: Date
  mergedAt: Date | null
}

function toRecord(row: BranchRow): BranchRecord {
  return {
    id: String(row.id),
    workspaceId: String(row.workspaceId),
    name: String(row.name),
    description: String(row.description),
    headCommitId: row.headCommitId === null ? null : String(row.headCommitId),
    baseCommitId: row.baseCommitId === null ? null : String(row.baseCommitId),
    createdBy: String(row.createdBy),
    createdAt: row.createdAt,
    mergedAt: row.mergedAt,
  }
}

export async function listBranches(db: SQL, workspaceId: string): Promise<BranchRecord[]> {
  const rows: BranchRow[] = await db`SELECT id, workspace_id AS "workspaceId", name, description, head_commit_id AS "headCommitId", base_commit_id AS "baseCommitId", created_by AS "createdBy", created_at AS "createdAt", merged_at AS "mergedAt" FROM collection_branches WHERE workspace_id = ${workspaceId} AND collection_key IS NULL AND deleted_at IS NULL ORDER BY created_at, id`
  return rows.map(toRecord)
}

export async function countBranches(db: SQL, workspaceId: string): Promise<number> {
  const [row] = await db`SELECT COUNT(*)::int AS total FROM collection_branches WHERE workspace_id = ${workspaceId} AND collection_key IS NULL`
  return Number(row.total)
}

export async function findBranch(db: SQL, workspaceId: string, branchId: string): Promise<BranchRecord | undefined> {
  const [row]: BranchRow[] = await db`SELECT id, workspace_id AS "workspaceId", name, description, head_commit_id AS "headCommitId", base_commit_id AS "baseCommitId", created_by AS "createdBy", created_at AS "createdAt", merged_at AS "mergedAt" FROM collection_branches WHERE workspace_id = ${workspaceId} AND id = ${branchId} AND collection_key IS NULL AND deleted_at IS NULL`
  return row ? toRecord(row) : undefined
}

// Locks the branch row, so two pushes to the same branch cannot both advance its head.
export async function lockBranch(db: SQL, workspaceId: string, branchId: string): Promise<BranchRecord | undefined> {
  const [row]: BranchRow[] = await db`SELECT id, workspace_id AS "workspaceId", name, description, head_commit_id AS "headCommitId", base_commit_id AS "baseCommitId", created_by AS "createdBy", created_at AS "createdAt", merged_at AS "mergedAt" FROM collection_branches WHERE workspace_id = ${workspaceId} AND id = ${branchId} AND collection_key IS NULL AND deleted_at IS NULL FOR UPDATE`
  return row ? toRecord(row) : undefined
}

export async function insertBranch(
  db: SQL,
  branch: { id: string; workspaceId: string; name: string; description?: string; headCommitId: string | null; baseCommitId?: string | null; createdBy: string },
): Promise<void> {
  await db`INSERT INTO collection_branches (id, workspace_id, name, description, head_commit_id, base_commit_id, created_by) VALUES (${branch.id}, ${branch.workspaceId}, ${branch.name}, ${branch.description ?? ''}, ${branch.headCommitId}, ${branch.baseCommitId ?? null}, ${branch.createdBy})`
}

export async function setBranchHead(db: SQL, branchId: string, commitId: string): Promise<void> {
  await db`UPDATE collection_branches SET head_commit_id = ${commitId} WHERE id = ${branchId}`
}

export async function closeBranch(db: SQL, branchId: string): Promise<void> {
  await db`UPDATE collection_branches SET merged_at = now() WHERE id = ${branchId}`
}

// Deletes one branch. Its commits stay in the database.
export async function softDeleteBranch(db: SQL, workspaceId: string, branchId: string): Promise<number> {
  const rows = await db`UPDATE collection_branches SET deleted_at = now() WHERE workspace_id = ${workspaceId} AND id = ${branchId} AND collection_key IS NULL AND deleted_at IS NULL RETURNING id`
  return rows.length
}
