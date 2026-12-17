import type { SQL } from 'bun'
import type { AuthUser } from '@/models/workspace'
import { commitBranchChanges, stageBranchChanges } from '@/services/branch-changes'

// Stages the operations and commits them at once, the way a test sets up branch history.
export async function applyBranchChanges(
  db: SQL,
  workspaceId: string,
  user: AuthUser,
  input: { branchId: string; operations: unknown; expectedHeadCommitId?: string | null },
) {
  await stageBranchChanges(db, workspaceId, user, input)
  const committed = await commitBranchChanges(db, workspaceId, user, { branchId: input.branchId, expectedHeadCommitId: input.expectedHeadCommitId })
  return { headCommitId: committed.headCommitId, changes: committed.committed.at(-1)?.changes ?? [] }
}
