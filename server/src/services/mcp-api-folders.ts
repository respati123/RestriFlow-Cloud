import type { AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import type { McpPrincipal } from '@/models/mcp'
import { countBranches } from '@/repositories/branches.repository'
import { findUserById } from '@/repositories/users.repository'
import { requireRole } from '@/services/access'
import { stageBranchChanges } from '@/services/branch-changes'
import { requireWorkspace } from '@/services/mcp-access'

const MAX_FOLDER_NAME = 160

// Adds an empty folder to the workspace API docs, as a waiting change on the branch the agent names. Nothing is committed
// until someone asks for a commit. A workspace without branches has no branch to hold the folder, so it is refused.
export async function createMcpApiFolder(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, input: { name?: unknown; parentId?: unknown; branchId?: unknown }) {
  const id = await requireWorkspace(ctx.db, principal, 'api_folder_create', workspaceId)
  await requireRole(ctx.db, id, principal.userId, ['owner', 'editor'])
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const parentId = input.parentId === undefined || input.parentId === null || input.parentId === '' ? null : input.parentId
  if (!name || name.length > MAX_FOLDER_NAME || (parentId !== null && typeof parentId !== 'string')) throw new AppError('PLANNING_INPUT_INVALID')
  if (await countBranches(ctx.db, id) === 0) throw new AppError('BRANCHES_NOT_ENABLED')
  if (typeof input.branchId !== 'string') throw new AppError('BRANCH_NOT_FOUND')
  const user = await findUserById(ctx.db, principal.userId)
  if (!user) throw new AppError('WORKSPACE_NOT_FOUND')
  const result = await stageBranchChanges(ctx.db, id, user, { branchId: input.branchId, operations: [{ action: 'create_folder', parentId, name }] })
  return { pendingId: result.pendingId, branchId: input.branchId, folder: { name, parentId } }
}
