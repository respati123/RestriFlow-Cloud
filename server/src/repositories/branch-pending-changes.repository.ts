import type { SQL } from 'bun'

export interface PendingChangeRecord {
  id: string
  authorId: string
  operations: unknown
  createdAt: Date
  delivered: boolean
}

// Waiting changes of a branch, oldest first. A change is waiting until a commit takes it or someone rejects it.
export async function listPendingChanges(db: SQL, branchId: string): Promise<PendingChangeRecord[]> {
  const rows: Array<{ id: unknown; authorId: unknown; operations: unknown; createdAt: Date; delivered: boolean }> = await db`SELECT id, author_id AS "authorId", operations::text AS operations, created_at AS "createdAt", (delivered_at IS NOT NULL) AS delivered FROM branch_pending_changes WHERE branch_id = ${branchId} AND committed_commit_id IS NULL AND rejected_at IS NULL ORDER BY created_at, id`
  return rows.map((row) => ({ id: String(row.id), authorId: String(row.authorId), operations: JSON.parse(String(row.operations)), createdAt: row.createdAt, delivered: row.delivered }))
}

export async function insertPendingChange(db: SQL, input: { id: string; workspaceId: string; branchId: string; authorId: string; operations: unknown }): Promise<void> {
  await db`INSERT INTO branch_pending_changes (id, workspace_id, branch_id, author_id, operations) VALUES (${input.id}, ${input.workspaceId}, ${input.branchId}, ${input.authorId}, (${JSON.stringify(input.operations)}::text)::jsonb)`
}

export async function markPendingChangeCommitted(db: SQL, id: string, commitId: string): Promise<void> {
  await db`UPDATE branch_pending_changes SET committed_commit_id = ${commitId} WHERE id = ${id}`
}

export async function markPendingChangeDelivered(db: SQL, id: string): Promise<void> {
  await db`UPDATE branch_pending_changes SET delivered_at = COALESCE(delivered_at, clock_timestamp()) WHERE id = ${id}`
}

export async function markPendingChangeRejected(db: SQL, id: string, userId: string): Promise<void> {
  await db`UPDATE branch_pending_changes SET rejected_at = clock_timestamp(), rejected_by = ${userId} WHERE id = ${id}`
}
