import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { mergeTreeSnapshots } from '@shared/desktop/lib/merge'
import { AppError } from '@/lib/errors/app-error'
import { redactText } from '@/lib/redaction'
import type { AuthUser, Role, TreeNode } from '@/models/workspace'
import { closeBranch, findBranch, lockBranch, setBranchHead, type BranchRecord } from '@/repositories/branches.repository'
import { insertCommit } from '@/repositories/commits.repository'
import { requireRole } from '@/services/access'
import { describeBranch, openBranch, treeAt } from '@/services/branch-changes'
import { mainBranchOf, requireApiWriter } from '@/services/branches'
import { summarizeChanges, type ChangeSummary } from '@/services/change-summary'
import { stampSnapshot } from '@/services/tree-stamp'

type Choices = Record<string, 'local' | 'remote'>

interface NodeSummary {
  name: string
  kind: TreeNode['kind']
  method?: string
  url?: string
}

const readerRoles: Role[] = ['owner', 'editor', 'viewer']

function summarizeNode(node: TreeNode | null): NodeSummary | null {
  if (!node) return null
  return node.kind === 'request' ? { name: node.name, kind: node.kind, method: node.method, url: redactText(node.url) } : { name: node.name, kind: node.kind }
}

// The choices the agent makes for conflicting requests. "branch" is the version being merged, "main" the one on main.
function parseChoices(input: unknown): Choices {
  if (input === undefined || input === null) return {}
  if (typeof input !== 'object' || Array.isArray(input)) throw new AppError('BRANCH_OPERATION_INVALID')
  const choices: Choices = {}
  for (const [id, side] of Object.entries(input)) {
    if (side !== 'branch' && side !== 'main') throw new AppError('BRANCH_OPERATION_INVALID')
    choices[id] = side === 'branch' ? 'local' : 'remote'
  }
  return choices
}

// The folder each node sits in, or null at the top level.
function parentsOf(nodes: TreeNode[], parent: string | null = null, map = new Map<string, string | null>()): Map<string, string | null> {
  for (const node of nodes) {
    map.set(node.id, parent)
    if (node.kind === 'folder') parentsOf(node.children, node.id, map)
  }
  return map
}

// Three-way merge of the branch into main, from the base the branch was made from. A conflict goes to the newer change.
// A node the branch added must stay in the folder the branch put it in. If main deleted that folder, the merge would drop or move it, so it is refused.
async function mergeBranch(db: SQL, workspaceId: string, branch: BranchRecord, main: BranchRecord, choices: Choices) {
  if (branch.name === main.name || !branch.headCommitId) throw new AppError('BRANCH_MERGE_INVALID')
  const base = await treeAt(db, workspaceId, branch.baseCommitId)
  const mine = await treeAt(db, workspaceId, branch.headCommitId)
  const theirs = await treeAt(db, workspaceId, main.headCommitId)
  const result = mergeTreeSnapshots(base, mine, theirs, choices)
  const merged = result.tree as TreeNode[]
  const baseParents = parentsOf(base)
  const mergedParents = parentsOf(merged)
  for (const [id, parent] of parentsOf(mine)) {
    if (!baseParents.has(id) && mergedParents.get(id) !== parent) throw new AppError('BRANCH_MERGE_INVALID')
  }
  return { theirs, merged, conflicts: result.conflicts }
}

function previewOf(branch: BranchRecord, main: BranchRecord, merge: Awaited<ReturnType<typeof mergeBranch>>) {
  return {
    branch: describeBranch(branch),
    mainHeadCommitId: main.headCommitId,
    branchHeadCommitId: branch.headCommitId,
    // Kept for clients that still read it. Conflicts resolve by the newer change, so a merge is always possible.
    canMerge: true,
    conflicts: merge.conflicts.map((conflict) => ({
      id: conflict.id,
      name: (conflict.local ?? conflict.remote)?.name ?? '',
      branch: summarizeNode(conflict.local as TreeNode | null),
      main: summarizeNode(conflict.remote as TreeNode | null),
      winner: conflict.winner,
    })),
    changes: summarizeChanges(merge.theirs, merge.merged) as ChangeSummary[],
  }
}

// What merging would change on main, and which requests conflict. Nothing is written.
export async function previewBranchMerge(db: SQL, workspaceId: string, user: AuthUser, branchId: string, choices?: unknown) {
  await requireRole(db, workspaceId, user.id, readerRoles)
  const branch = await openBranch(db, workspaceId, branchId)
  const main = await mainBranchOf(db, workspaceId)
  return previewOf(branch, main, await mergeBranch(db, workspaceId, branch, main, parseChoices(choices)))
}

// Merges the branch into main as a new main commit with two parents, then closes the branch.
// The heads must be the ones the caller previewed. A conflict needs a choice for every request.
export async function applyBranchMerge(
  db: SQL,
  workspaceId: string,
  user: AuthUser,
  input: { branchId: string; mainHeadCommitId: string | null; branchHeadCommitId: string | null; choices?: unknown },
): Promise<{ headCommitId: string; changes: ChangeSummary[] }> {
  await requireApiWriter(db, workspaceId, user)
  const choices = parseChoices(input.choices)
  return db.begin(async (tx) => {
    const listed = await findBranch(tx, workspaceId, input.branchId)
    if (!listed) throw new AppError('BRANCH_NOT_FOUND')
    const main = await lockBranch(tx, workspaceId, (await mainBranchOf(tx, workspaceId)).id)
    const branch = await lockBranch(tx, workspaceId, input.branchId)
    if (!main || !branch) throw new AppError('BRANCH_NOT_FOUND')
    if (branch.mergedAt) throw new AppError('BRANCH_CLOSED')
    if (main.headCommitId !== input.mainHeadCommitId || branch.headCommitId !== input.branchHeadCommitId) {
      throw new AppError('SYNC_REMOTE_ADVANCED', { details: { mainHeadCommitId: main.headCommitId, branchHeadCommitId: branch.headCommitId } })
    }
    const merge = await mergeBranch(tx, workspaceId, branch, main, choices)
    const commitId = randomUUID()
    const parentIds = [main.headCommitId, branch.headCommitId].filter((id): id is string => id !== null)
    await insertCommit(tx, {
      id: commitId,
      workspaceId,
      authorId: user.id,
      parentIds,
      message: `Merge ${branch.name} into ${main.name}`,
      snapshot: await stampSnapshot(tx, workspaceId, parentIds, { tree: merge.merged }),
      branchId: main.id,
    })
    await setBranchHead(tx, main.id, commitId)
    await closeBranch(tx, branch.id)
    return { headCommitId: commitId, changes: summarizeChanges(merge.theirs, merge.merged) }
  })
}

// What the branch changes against the current main. Readable after a merge too, for the history.
export async function branchDiff(db: SQL, workspaceId: string, user: AuthUser, branchId: string) {
  await requireRole(db, workspaceId, user.id, readerRoles)
  const branch = await findBranch(db, workspaceId, branchId)
  if (!branch) throw new AppError('BRANCH_NOT_FOUND')
  const main = await mainBranchOf(db, workspaceId)
  const [theirs, mine] = [await treeAt(db, workspaceId, main.headCommitId), await treeAt(db, workspaceId, branch.headCommitId)]
  return {
    branch: describeBranch(branch),
    mainHeadCommitId: main.headCommitId,
    branchHeadCommitId: branch.headCommitId,
    changes: summarizeChanges(theirs, mine),
  }
}
