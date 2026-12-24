import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import { parseJson, parseSnapshot } from '@/lib/validation'
import type { AuthUser, Role, TreeNode } from '@/models/workspace'
import { findBranch, lockBranch, setBranchHead, type BranchRecord } from '@/repositories/branches.repository'
import { insertPendingChange, listPendingChanges, markPendingChangeCommitted, markPendingChangeRejected } from '@/repositories/branch-pending-changes.repository'
import { findHeadSnapshot } from '@/repositories/stories.repository'
import { findCommitInWorkspace, insertCommit } from '@/repositories/commits.repository'
import { requireRole } from '@/services/access'
import { applyApiOperations, parseApiOperations } from '@/services/api-operations'
import { requireApiWriter } from '@/services/branches'
import { summarizeChanges, type ChangeSummary } from '@/services/change-summary'
import { stampSnapshot } from '@/services/tree-stamp'
import { replayWaiting, treeAfter } from '@/services/waiting-changes'

const readerRoles: Role[] = ['owner', 'editor', 'viewer']
const writerRoles: Role[] = ['owner', 'editor']

// The API docs tree at a commit. A null commit is an empty tree.
export async function treeAt(db: SQL, workspaceId: string, commitId: string | null): Promise<TreeNode[]> {
  if (!commitId) return []
  const commit = await findCommitInWorkspace(db, workspaceId, commitId)
  return commit ? parseSnapshot(commit.snapshot).tree : []
}

// The API docs of one branch, or of main when no branch is given.
export async function docsTree(db: SQL, workspaceId: string, branchId?: string): Promise<TreeNode[]> {
  if (!branchId) return parseSnapshot(parseJson<unknown>(await findHeadSnapshot(db, workspaceId), [])).tree
  const branch = await findBranch(db, workspaceId, branchId)
  if (!branch) throw new AppError('BRANCH_NOT_FOUND')
  return treeAt(db, workspaceId, branch.headCommitId)
}

export async function openBranch(db: SQL, workspaceId: string, branchId: string): Promise<BranchRecord> {
  const branch = await findBranch(db, workspaceId, branchId)
  if (!branch) throw new AppError('BRANCH_NOT_FOUND')
  if (branch.mergedAt) throw new AppError('BRANCH_CLOSED')
  return branch
}

// What the operations would change on the branch. Nothing is written.
export async function previewBranchChanges(db: SQL, workspaceId: string, user: AuthUser, branchId: string, operations: unknown) {
  await requireRole(db, workspaceId, user.id, readerRoles)
  const branch = await openBranch(db, workspaceId, branchId)
  const before = await treeAt(db, workspaceId, branch.headCommitId)
  const next = applyApiOperations(before, parseApiOperations(operations))
  return { branch: describeBranch(branch), headCommitId: branch.headCommitId, changes: summarizeChanges(before, next) }
}

function checkExpectedHead(branch: BranchRecord, expectedHeadCommitId: string | null | undefined) {
  if (expectedHeadCommitId !== undefined && expectedHeadCommitId !== branch.headCommitId) {
    throw new AppError('SYNC_REMOTE_ADVANCED', { details: { headCommitId: branch.headCommitId } })
  }
}

// The branch head with every waiting change that fits applied in order. The new change is checked against it, so it fails here, not at commit.
async function treeWithWaiting(db: SQL, workspaceId: string, branch: BranchRecord): Promise<TreeNode[]> {
  const head = await treeAt(db, workspaceId, branch.headCommitId)
  return treeAfter(head, replayWaiting(head, await listPendingChanges(db, branch.id)))
}

// What waits on a branch, and what each change does. fits is false for one the branch has moved past: it can only be rejected.
export async function listWaitingChanges(db: SQL, workspaceId: string, branchId: string, user: AuthUser) {
  await requireRole(db, workspaceId, user.id, readerRoles)
  const branch = await openBranch(db, workspaceId, branchId)
  const steps = replayWaiting(await treeAt(db, workspaceId, branch.headCommitId), await listPendingChanges(db, branch.id))
  return steps.map(({ change, before, after }) => ({ id: change.id, createdAt: change.createdAt.toISOString(), fits: after !== null, changes: after ? summarizeChanges(before, after) : [] }))
}

// Drops a waiting change for everyone. The trees before and after let the desktop app take it out of its working copy.
export async function rejectWaitingChange(db: SQL, workspaceId: string, branchId: string, user: AuthUser, input: { pendingId: string; expectedHeadCommitId: string | null }) {
  await requireRole(db, workspaceId, user.id, writerRoles)
  return db.begin(async (tx) => {
    const branch = await lockBranch(tx, workspaceId, branchId)
    if (!branch) throw new AppError('BRANCH_NOT_FOUND')
    if (branch.mergedAt) throw new AppError('BRANCH_CLOSED')
    checkExpectedHead(branch, input.expectedHeadCommitId)
    const waiting = await listPendingChanges(tx, branch.id)
    if (!waiting.some((change) => change.id === input.pendingId)) throw new AppError('PENDING_CHANGE_NOT_FOUND')
    const head = await treeAt(tx, workspaceId, branch.headCommitId)
    const before = replayWaiting(head, waiting)
    const after = replayWaiting(head, waiting.filter((change) => change.id !== input.pendingId))
    const fitted = new Set(before.filter((step) => step.after).map((step) => step.change.id))
    if (after.some((step) => !step.after && fitted.has(step.change.id))) throw new AppError('PENDING_CHANGE_NEEDED')
    await markPendingChangeRejected(tx, input.pendingId, user.id)
    return { before: treeAfter(head, before), after: treeAfter(head, after) }
  })
}

// Keeps the operations as one waiting bundle on the branch. Nothing is committed. Checked against the head and the bundles already waiting.
export async function stageBranchChanges(
  db: SQL,
  workspaceId: string,
  user: AuthUser,
  input: { branchId: string; operations: unknown; expectedHeadCommitId?: string | null },
): Promise<{ pendingId: string; branch: ReturnType<typeof describeBranch>; headCommitId: string | null; changes: ChangeSummary[] }> {
  await requireApiWriter(db, workspaceId, user)
  const operations = parseApiOperations(input.operations)
  return db.begin(async (tx) => {
    const branch = await lockBranch(tx, workspaceId, input.branchId)
    if (!branch) throw new AppError('BRANCH_NOT_FOUND')
    if (branch.mergedAt) throw new AppError('BRANCH_CLOSED')
    checkExpectedHead(branch, input.expectedHeadCommitId)
    const before = await treeWithWaiting(tx, workspaceId, branch)
    const pendingId = randomUUID()
    const next = applyApiOperations(before, operations, pendingId)
    await insertPendingChange(tx, { id: pendingId, workspaceId, branchId: branch.id, authorId: user.id, operations })
    return { pendingId, branch: describeBranch(branch), headCommitId: branch.headCommitId, changes: summarizeChanges(before, next) }
  })
}

// Commits the waiting bundles of a branch, one commit each, oldest first. Only called when someone asks for a commit.
export async function commitBranchChanges(
  db: SQL,
  workspaceId: string,
  user: AuthUser,
  input: { branchId: string; expectedHeadCommitId?: string | null },
): Promise<{ headCommitId: string | null; committed: Array<{ commitId: string; pendingId: string; changes: ChangeSummary[] }> }> {
  await requireApiWriter(db, workspaceId, user)
  return db.begin(async (tx) => {
    const branch = await lockBranch(tx, workspaceId, input.branchId)
    if (!branch) throw new AppError('BRANCH_NOT_FOUND')
    if (branch.mergedAt) throw new AppError('BRANCH_CLOSED')
    checkExpectedHead(branch, input.expectedHeadCommitId)
    let headId = branch.headCommitId
    let tree = await treeAt(tx, workspaceId, headId)
    const waiting = await listPendingChanges(tx, branch.id)
    // A desktop app that pulled a waiting change commits it, with the rest of its work, so the order stays in one place.
    if (waiting.some((change) => change.delivered)) throw new AppError('BRANCH_PENDING_ON_DESKTOP')
    const committed: Array<{ commitId: string; pendingId: string; changes: ChangeSummary[] }> = []
    for (const change of waiting) {
      const operations = parseApiOperations(change.operations)
      const before = tree
      tree = applyApiOperations(tree, operations, change.id, true)
      const commitId = randomUUID()
      const parentIds = headId ? [headId] : []
      await insertCommit(tx, {
        id: commitId,
        workspaceId,
        authorId: user.id,
        parentIds,
        message: `Change ${operations.length} item(s) in ${branch.name}`,
        snapshot: await stampSnapshot(tx, workspaceId, parentIds, { tree }),
        branchId: branch.id,
      })
      await markPendingChangeCommitted(tx, change.id, commitId)
      headId = commitId
      committed.push({ commitId, pendingId: change.id, changes: summarizeChanges(before, tree) })
    }
    if (committed.length > 0 && headId) await setBranchHead(tx, branch.id, headId)
    return { headCommitId: headId, committed }
  })
}

// The branch head and its tree, and the bundles waiting to be committed. Read only.
export async function pullBranchChanges(db: SQL, workspaceId: string, user: AuthUser, branchId: string) {
  await requireRole(db, workspaceId, user.id, readerRoles)
  const branch = await openBranch(db, workspaceId, branchId)
  const waiting = await listPendingChanges(db, branch.id)
  return {
    branch: describeBranch(branch),
    headCommitId: branch.headCommitId,
    tree: await treeAt(db, workspaceId, branch.headCommitId),
    pending: waiting.map((change) => ({ id: change.id, authorId: change.authorId, createdAt: change.createdAt.toISOString(), delivered: change.delivered, operations: change.operations })),
  }
}

export function describeBranch(branch: BranchRecord) {
  return { id: branch.id, name: branch.name, description: branch.description }
}
