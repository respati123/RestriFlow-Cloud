import type { SQL } from 'bun'
import type { AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import type { McpPrincipal } from '@/models/mcp'
import type { AuthUser, TreeNode } from '@/models/workspace'
import { findUserById } from '@/repositories/users.repository'
import { commitBranchChanges, docsTree, previewBranchChanges, pullBranchChanges, stageBranchChanges } from '@/services/branch-changes'
import { applyBranchMerge, previewBranchMerge } from '@/services/branch-merge'
import { createBranch, deleteBranch, enableBranches, listBranchesFor, requireApiWriter } from '@/services/branches'
import { maskRequest } from '@/services/api-secrets'
import { broadcastWorkspaceChange } from '@/services/events'
import { requireWorkspace } from '@/services/mcp-access'

const maxDescription = 500

// The branch tools for an agent. Each checks the tool and the membership first, then the rules of the service it calls.
type Args = Record<string, unknown>

function textArg(value: unknown, max: number, optional = false): string | undefined {
  if (value === undefined || value === null) {
    if (optional) return undefined
    throw new AppError('PLANNING_INPUT_INVALID')
  }
  if (typeof value !== 'string' || value.length > max) throw new AppError('PLANNING_INPUT_INVALID')
  return value
}

function headArg(value: unknown): string | null {
  if (value === null || typeof value === 'string') return value
  throw new AppError('PLANNING_INPUT_INVALID')
}

function requireConfirm(args: Args) {
  if (args.confirm !== true) throw new AppError('BRANCH_CONFIRM_REQUIRED')
}

async function actorOf(db: SQL, principal: McpPrincipal): Promise<AuthUser> {
  const user = await findUserById(db, principal.userId)
  if (!user) throw new AppError('WORKSPACE_NOT_FOUND')
  return user
}

export async function enableApiBranches(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Args) {
  const id = await requireWorkspace(db, principal, 'api_branch_enable', workspaceId)
  requireConfirm(args)
  const user = await actorOf(db, principal)
  await enableBranches(db, id, user)
  return { branches: await listBranchesFor(db, id, user) }
}

export async function createApiBranch(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Args) {
  const id = await requireWorkspace(db, principal, 'api_branch_create', workspaceId)
  const user = await actorOf(db, principal)
  await requireApiWriter(db, id, user)
  const name = textArg(args.name, 200) ?? ''
  const description = textArg(args.description, maxDescription, true) ?? ''
  const fromBranchId = textArg(args.fromBranchId, 200, true) ?? null
  return { branch: await createBranch(db, id, user, { name, description, fromBranchId }) }
}

export async function listApiBranches(db: SQL, principal: McpPrincipal, workspaceId: unknown, _args: Args) {
  const id = await requireWorkspace(db, principal, 'api_branch_list', workspaceId)
  return { branches: await listBranchesFor(db, id, await actorOf(db, principal)) }
}

export async function deleteApiBranch(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Args) {
  const id = await requireWorkspace(db, principal, 'api_branch_delete', workspaceId)
  requireConfirm(args)
  const user = await actorOf(db, principal)
  await requireApiWriter(db, id, user)
  const branchId = textArg(args.branchId, 200) ?? ''
  await deleteBranch(db, id, user, branchId)
  return { branchId }
}

export async function readApiRequest(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Args) {
  const id = await requireWorkspace(db, principal, 'api_request_read', workspaceId)
  const requestId = textArg(args.requestId, 200) ?? ''
  const found = findRequest(await docsTree(db, id, textArg(args.branchId, 200, true)), requestId)
  if (!found) throw new AppError('API_REQUEST_NOT_FOUND')
  return maskRequest(found)
}

function findRequest(nodes: TreeNode[], id: string): Extract<TreeNode, { kind: 'request' }> | undefined {
  for (const node of nodes) {
    if (node.kind === 'request' && node.id === id) return node
    if (node.kind === 'folder') {
      const nested = findRequest(node.children, id)
      if (nested) return nested
    }
  }
  return undefined
}

export async function previewApiChanges(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Args) {
  const id = await requireWorkspace(db, principal, 'api_changes_preview', workspaceId)
  return previewBranchChanges(db, id, await actorOf(db, principal), textArg(args.branchId, 200) ?? '', args.operations)
}

// Keeps the changes as one waiting bundle. Nothing is committed until api_branch_push.
export async function applyApiChanges(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Args) {
  const id = await requireWorkspace(db, principal, 'api_changes_apply', workspaceId)
  return stageBranchChanges(db, id, await actorOf(db, principal), {
    branchId: textArg(args.branchId, 200) ?? '',
    operations: args.operations,
    expectedHeadCommitId: args.expectedHeadCommitId === undefined ? undefined : headArg(args.expectedHeadCommitId),
  })
}

export async function pullApiBranch(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Args) {
  const id = await requireWorkspace(db, principal, 'api_branch_pull', workspaceId)
  return pullBranchChanges(db, id, await actorOf(db, principal), textArg(args.branchId, 200) ?? '')
}

// Commits the waiting bundles of the branch. Only when the person asked for a commit.
export async function pushApiBranch(db: SQL, principal: McpPrincipal, workspaceId: unknown, ctx: AppContext, args: Args) {
  const id = await requireWorkspace(db, principal, 'api_branch_push', workspaceId)
  const result = await commitBranchChanges(db, id, await actorOf(db, principal), {
    branchId: textArg(args.branchId, 200) ?? '',
    expectedHeadCommitId: args.expectedHeadCommitId === undefined ? undefined : headArg(args.expectedHeadCommitId),
  })
  if (result.committed.length > 0) await broadcastWorkspaceChange(ctx, id, 'settings')
  return result
}

export async function previewApiMerge(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Args) {
  const id = await requireWorkspace(db, principal, 'api_merge_preview', workspaceId)
  return previewBranchMerge(db, id, await actorOf(db, principal), textArg(args.branchId, 200) ?? '', args.choices)
}

export async function applyApiMerge(db: SQL, principal: McpPrincipal, workspaceId: unknown, ctx: AppContext, args: Args) {
  const id = await requireWorkspace(db, principal, 'api_merge_apply', workspaceId)
  const result = await applyBranchMerge(db, id, await actorOf(db, principal), {
    branchId: textArg(args.branchId, 200) ?? '',
    mainHeadCommitId: headArg(args.mainHeadCommitId),
    branchHeadCommitId: headArg(args.branchHeadCommitId),
    choices: args.choices,
  })
  await broadcastWorkspaceChange(ctx, id, 'settings')
  return result
}
