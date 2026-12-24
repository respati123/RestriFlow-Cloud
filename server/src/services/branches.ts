import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import { cursorValues, encodeCursor, pageOf, type CursorKeys } from '@/lib/pagination'
import { parseSnapshot, validateTree } from '@/lib/validation'
import type { AuthUser, Role, TreeNode } from '@/models/workspace'
import { commitIdUsedElsewhere, findCommitInWorkspace, insertCommit, listCommitsPage, type CommitListRow } from '@/repositories/commits.repository'
import { countBranches, findBranch, insertBranch, listBranches, lockBranch, setBranchHead, softDeleteBranch, type BranchRecord } from '@/repositories/branches.repository'
import { listUserDisciplines } from '@/repositories/planning-audience.repository'
import { lockWorkspaceHead } from '@/repositories/workspaces.repository'
import { requireRole } from '@/services/access'
import { listPendingChanges, markPendingChangeCommitted, markPendingChangeDelivered } from '@/repositories/branch-pending-changes.repository'
import { stampSnapshot } from '@/services/tree-stamp'
import { committedBy, replayWaiting, treeAfter } from '@/services/waiting-changes'

const readerRoles: Role[] = ['owner', 'editor', 'viewer']
const writerRoles: Role[] = ['owner', 'editor']
const maxNameLength = 60
const mainName = 'main'

export interface BranchPushCommit {
  id: string
  parentIds: unknown[]
  message: string
  tree: unknown
}

// Turns branches on for the workspace. Main starts from the current workspace head, so the existing API docs are its first commit.
// Runs once: a workspace that has branches is left as it is.
export async function enableBranches(db: SQL, workspaceId: string, user: AuthUser): Promise<void> {
  await requireRole(db, workspaceId, user.id, ['owner'])
  await db.begin(async (tx) => {
    const workspace = await lockWorkspaceHead(tx, workspaceId)
    if (!workspace) throw new AppError('WORKSPACE_NOT_FOUND')
    if ((await countBranches(tx, workspaceId)) > 0) return
    const head = workspace.headCommitId ? await findCommitInWorkspace(tx, workspaceId, workspace.headCommitId) : undefined
    const mainId = randomUUID()
    await insertBranch(tx, { id: mainId, workspaceId, name: mainName, headCommitId: null, createdBy: user.id })
    if (!head) return
    const commitId = randomUUID()
    await insertCommit(tx, {
      id: commitId,
      workspaceId,
      authorId: user.id,
      parentIds: [head.id],
      message: 'Start branches from the workspace head',
      snapshot: await stampSnapshot(tx, workspaceId, [head.id], { tree: parseSnapshot(head.snapshot).tree }),
      branchId: mainId,
    })
    await setBranchHead(tx, mainId, commitId)
  })
}

// API docs branch writes (the MCP tools) are for the owner and for editors with the backend or tech lead discipline.
export async function requireApiWriter(db: SQL, workspaceId: string, user: AuthUser): Promise<void> {
  const role = await requireRole(db, workspaceId, user.id, writerRoles)
  if (role === 'owner') return
  const disciplines = await listUserDisciplines(db, workspaceId, user.id)
  if (!disciplines.some((discipline) => discipline === 'backend' || discipline === 'tech_lead')) throw new AppError('MCP_PERMISSION_DENIED')
}

function cleanBranchName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed || trimmed.length > maxNameLength) throw new AppError('BRANCH_NAME_INVALID')
  return trimmed
}

// The workspace's main branch. Every workspace with branches has one, and it is never deleted or merged away.
export async function mainBranchOf(db: SQL, workspaceId: string): Promise<BranchRecord> {
  const main = (await listBranches(db, workspaceId)).find((branch) => branch.name === mainName)
  if (!main) throw new AppError('BRANCHES_NOT_ENABLED')
  return main
}

// Deletes one branch. Main stays.
export async function deleteBranch(db: SQL, workspaceId: string, user: AuthUser, branchId: string): Promise<void> {
  await requireRole(db, workspaceId, user.id, writerRoles)
  const branch = await findBranch(db, workspaceId, branchId)
  if (!branch) throw new AppError('BRANCH_NOT_FOUND')
  if (branch.name === mainName) throw new AppError('BRANCH_MAIN_PROTECTED')
  await softDeleteBranch(db, workspaceId, branchId)
}

export async function listBranchesFor(db: SQL, workspaceId: string, user: AuthUser): Promise<BranchRecord[]> {
  await requireRole(db, workspaceId, user.id, readerRoles)
  return listBranches(db, workspaceId)
}

// A new branch starts at the head of the origin branch: main unless another open branch is named.
export async function createBranch(
  db: SQL,
  workspaceId: string,
  user: AuthUser,
  input: { name: string; description?: string; fromBranchId?: string | null },
): Promise<BranchRecord> {
  await requireRole(db, workspaceId, user.id, writerRoles)
  const name = cleanBranchName(input.name)
  const branches = await listBranches(db, workspaceId)
  const main = branches.find((branch) => branch.name === mainName)
  if (!main) throw new AppError('BRANCHES_NOT_ENABLED')
  if (name === mainName || branches.some((branch) => branch.name === name)) throw new AppError('BRANCH_NAME_TAKEN')
  const source = input.fromBranchId ? branches.find((branch) => branch.id === input.fromBranchId && !branch.mergedAt) : main
  if (!source) throw new AppError('BRANCH_NOT_FOUND')
  const id = randomUUID()
  await insertBranch(db, { id, workspaceId, name, description: input.description ?? '', headCommitId: source.headCommitId, baseCommitId: source.headCommitId, createdBy: user.id })
  const created = await findBranch(db, workspaceId, id)
  if (!created) throw new AppError('BRANCH_NOT_FOUND')
  return created
}

// The API docs tree at the branch head. A desktop pull that asks for deliver also gets the tree with the waiting changes applied,
// and those changes are marked delivered: they stay waiting until a push holds them. A viewer cannot push, so a viewer only gets the head.
export async function pullBranch(db: SQL, workspaceId: string, branchId: string, user: AuthUser, deliver = false) {
  const role = await requireRole(db, workspaceId, user.id, readerRoles)
  return db.begin(async (tx) => {
    const branch = await findBranch(tx, workspaceId, branchId)
    if (!branch) throw new AppError('BRANCH_NOT_FOUND')
    const head = branch.headCommitId ? await findCommitInWorkspace(tx, workspaceId, branch.headCommitId) : undefined
    const tree = head ? parseSnapshot(head.snapshot).tree : []
    const pulled = { branch: { id: branch.id, name: branch.name }, headCommitId: branch.headCommitId, tree }
    if (!deliver || !writerRoles.includes(role)) return pulled
    const steps = replayWaiting(tree, await listPendingChanges(tx, branch.id))
    const fitting = steps.filter((step) => step.after).map((step) => step.change)
    for (const change of fitting) if (!change.delivered) await markPendingChangeDelivered(tx, change.id)
    return { ...pulled, pendingTree: treeAfter(tree, steps), pendingIds: fitting.map((change) => change.id) }
  })
}

export async function branchHistoryPage(db: SQL, workspaceId: string, branchId: string, user: AuthUser, limit: number, cursor: CursorKeys | null) {
  await requireRole(db, workspaceId, user.id, readerRoles)
  if (!(await findBranch(db, workspaceId, branchId))) throw new AppError('BRANCH_NOT_FOUND')
  const after = cursorValues(cursor, ['t', 'i'])
  const rows = await listCommitsPage(db, { workspaceId, branchId, after: after ? { sortAt: after.t, id: after.i } : null, limit: limit + 1 })
  const page = pageOf(rows, limit, (row) => encodeCursor({ t: row.sortAt, i: row.id }))
  return { items: page.items.map(withoutSortAt), nextCursor: page.nextCursor }
}

// Accepts commits that start from the branch head. Commits accepted before a conflict stay saved, as the workspace push does.
// A delivered change is committed by this push when the pushed tree holds it. Otherwise it keeps waiting, whatever absorbPendingIds names.
export async function pushBranch(db: SQL, workspaceId: string, branchId: string, user: AuthUser, commits: BranchPushCommit[], absorbPendingIds: string[] = []): Promise<string | null> {
  await requireRole(db, workspaceId, user.id, writerRoles)
  const result = await db.begin(async (tx) => {
    const branch = await lockBranch(tx, workspaceId, branchId)
    if (!branch) throw new AppError('BRANCH_NOT_FOUND')
    if (branch.mergedAt) throw new AppError('BRANCH_CLOSED')
    const waiting = await listPendingChanges(tx, branch.id)
    const head = waiting.length > 0 && branch.headCommitId ? await findCommitInWorkspace(tx, workspaceId, branch.headCommitId) : undefined
    let headId = branch.headCommitId
    let pushed: TreeNode[] = []
    for (const commit of commits) {
      if (!validateTree(commit.tree)) throw new AppError('PUSH_COMMIT_INVALID')
      const parents = commit.parentIds as string[]
      if (headId && !parents.includes(headId)) return { conflict: await remoteConflict(tx, workspaceId, headId) }
      if (!headId && parents.length > 0) return { conflict: null }
      if (await commitIdUsedElsewhere(tx, { id: commit.id, workspaceId, branchId })) throw new AppError('PUSH_COMMIT_INVALID')
      await insertCommit(tx, { id: commit.id, workspaceId, authorId: user.id, parentIds: parents, message: commit.message, snapshot: await stampSnapshot(tx, workspaceId, parents, { tree: commit.tree }), branchId })
      headId = commit.id
      pushed = commit.tree
      await setBranchHead(tx, branchId, headId)
    }
    if (headId && headId !== branch.headCommitId) {
      const held = committedBy(replayWaiting(head ? parseSnapshot(head.snapshot).tree : [], waiting), pushed, absorbPendingIds)
      for (const change of waiting) if (change.delivered && held.includes(change.id)) await markPendingChangeCommitted(tx, change.id, headId)
    }
    return { headId }
  })
  if ('conflict' in result) throw new AppError('SYNC_REMOTE_ADVANCED', { details: { remote: result.conflict } })
  return result.headId
}

async function remoteConflict(tx: SQL, workspaceId: string, headId: string) {
  const remote = await findCommitInWorkspace(tx, workspaceId, headId)
  if (!remote) return null
  return { id: remote.id, parentIds: remote.parentIds, message: remote.message, createdAt: remote.createdAt, ...parseSnapshot(remote.snapshot) }
}

function withoutSortAt({ sortAt: _sortAt, ...commit }: CommitListRow) {
  return commit
}
