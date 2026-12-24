import type { AppContext } from '@/context'
import type { AuthUser } from '@/models/workspace'
import { AppError } from '@/lib/errors/app-error'
import { bodyOf } from '@/lib/http-body'
import { created, ok } from '@/lib/http'
import { decodeCursor, readLimit } from '@/lib/pagination'
import { branchHistoryPage, createBranch, enableBranches, listBranchesFor, pullBranch, pushBranch, type BranchPushCommit } from '@/services/branches'
import { broadcastWorkspaceChange } from '@/services/events'
import { listWaitingChanges, rejectWaitingChange } from '@/services/branch-changes'
import { applyBranchMerge, branchDiff, previewBranchMerge } from '@/services/branch-merge'

const maxPushCommits = 100

function isHeadId(value: unknown): value is string | null {
  return value === null || typeof value === 'string'
}

export async function handleBranches(
  ctx: AppContext,
  request: Request,
  url: URL,
  method: string,
  workspaceId: string,
  action: string,
  user: AuthUser,
): Promise<Response | undefined> {
  const { db } = ctx

  if (method === 'GET' && action === 'branches') {
    return ok({ branches: await listBranchesFor(db, workspaceId, user) })
  }

  if (method === 'POST' && action === 'branches/enable') {
    await enableBranches(db, workspaceId, user)
    return ok({ branches: await listBranchesFor(db, workspaceId, user) })
  }

  if (method === 'POST' && action === 'branches') {
    const body = await bodyOf(request)
    if (typeof body.name !== 'string') throw new AppError('BRANCH_NAME_INVALID')
    const fromBranchId = typeof body.fromBranchId === 'string' ? body.fromBranchId : null
    return created({ branch: await createBranch(db, workspaceId, user, { name: body.name, fromBranchId }) })
  }

  const diffMatch = action.match(/^branches\/([\w-]+)\/diff$/)
  if (method === 'GET' && diffMatch) return ok(await branchDiff(db, workspaceId, user, diffMatch[1]))

  // The app merges with the heads it previewed. A conflict goes to the newer change, so no choice is sent.
  const mergeMatch = action.match(/^branches\/([\w-]+)\/merge$/)
  if (method === 'GET' && mergeMatch) return ok(await previewBranchMerge(db, workspaceId, user, mergeMatch[1]))
  if (method === 'POST' && mergeMatch) {
    const body = await bodyOf(request)
    if (!isHeadId(body.mainHeadCommitId) || !isHeadId(body.branchHeadCommitId)) throw new AppError('BRANCH_MERGE_INVALID')
    const merged = await applyBranchMerge(db, workspaceId, user, { branchId: mergeMatch[1], mainHeadCommitId: body.mainHeadCommitId, branchHeadCommitId: body.branchHeadCommitId })
    await broadcastWorkspaceChange(ctx, workspaceId, 'settings')
    return ok(merged)
  }

  const pendingMatch = action.match(/^branches\/([\w-]+)\/pending(?:\/([\w-]+)\/reject)?$/)
  if (method === 'GET' && pendingMatch && !pendingMatch[2]) return ok({ pending: await listWaitingChanges(db, workspaceId, pendingMatch[1], user) })
  if (method === 'POST' && pendingMatch?.[2]) {
    const { headCommitId } = await bodyOf(request)
    if (!isHeadId(headCommitId)) throw new AppError('BRANCH_HEAD_INVALID')
    const rejected = await rejectWaitingChange(db, workspaceId, pendingMatch[1], user, { pendingId: pendingMatch[2], expectedHeadCommitId: headCommitId })
    await broadcastWorkspaceChange(ctx, workspaceId, 'settings')
    return ok(rejected)
  }

  const match = action.match(/^branches\/([\w-]+)\/(pull|push|history)$/)
  if (!match) return undefined
  const [, branchId, operation] = match

  if (method === 'GET' && operation === 'pull') {
    return ok(await pullBranch(db, workspaceId, branchId, user, url.searchParams.get('deliver') === 'pending'))
  }

  if (method === 'GET' && operation === 'history') {
    const page = await branchHistoryPage(db, workspaceId, branchId, user, readLimit(url), decodeCursor(url.searchParams.get('cursor')))
    return ok({ commits: page.items }, { nextCursor: page.nextCursor })
  }

  if (method === 'POST' && operation === 'push') {
    const body = await bodyOf(request)
    if (!Array.isArray(body.commits) || body.commits.length === 0 || body.commits.length > maxPushCommits) throw new AppError('PUSH_COMMITS_COUNT_INVALID')
    const commits: BranchPushCommit[] = (body.commits as Record<string, unknown>[]).map((commit) => {
      if (typeof commit.id !== 'string' || !Array.isArray(commit.parentIds) || typeof commit.message !== 'string') throw new AppError('PUSH_COMMIT_INVALID')
      return { id: commit.id, parentIds: commit.parentIds as unknown[], message: commit.message, tree: commit.tree }
    })
    const absorbPendingIds = body.absorbPendingIds === undefined ? [] : body.absorbPendingIds
    if (!Array.isArray(absorbPendingIds) || absorbPendingIds.length > maxPushCommits || !absorbPendingIds.every((id) => typeof id === 'string')) {
      throw new AppError('PUSH_PENDING_MISMATCH')
    }
    const headCommitId = await pushBranch(db, workspaceId, branchId, user, commits, absorbPendingIds as string[])
    // A branch push does not move the workspace head, so the event only says that the workspace changed.
    await broadcastWorkspaceChange(ctx, workspaceId, 'settings')
    return created({ headCommitId })
  }

  return undefined
}
