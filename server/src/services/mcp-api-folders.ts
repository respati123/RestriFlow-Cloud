import { randomUUID } from 'node:crypto'
import type { AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import { parseJson, parseSnapshot } from '@/lib/validation'
import type { McpPrincipal } from '@/models/mcp'
import type { TreeNode } from '@/models/workspace'
import { findUserById } from '@/repositories/users.repository'
import { findWorkspaceSnapshotRow } from '@/repositories/workspaces.repository'
import { requireRole } from '@/services/access'
import { requireWorkspace } from '@/services/mcp-access'
import { pushCommits } from '@/services/sync'

const MAX_FOLDER_NAME = 160

// Adds an empty folder to the workspace API docs. It is saved as a new head commit through the same push a desktop
// app makes, so the desktop app gets it with its next pull and a head moved meanwhile is refused, not overwritten.
export async function createMcpApiFolder(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, input: { name?: unknown; parentId?: unknown }) {
  const id = await requireWorkspace(ctx.db, principal, 'api_folder_create', workspaceId)
  await requireRole(ctx.db, id, principal.userId, ['owner', 'editor'])
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const parentId = input.parentId === undefined || input.parentId === null || input.parentId === '' ? null : input.parentId
  if (!name || name.length > MAX_FOLDER_NAME || (parentId !== null && typeof parentId !== 'string')) throw new AppError('PLANNING_INPUT_INVALID')
  const [head, user] = await Promise.all([findWorkspaceSnapshotRow(ctx.db, id), findUserById(ctx.db, principal.userId)])
  if (!head || !user) throw new AppError('WORKSPACE_NOT_FOUND')
  const { tree, variables } = parseSnapshot(parseJson<unknown>(head.snapshot, []))
  const folder: TreeNode = { id: randomUUID(), kind: 'folder', name, children: [] }
  const next = parentId === null ? [...tree, folder] : addToFolder(tree, parentId, folder)
  if (!next) throw new AppError('API_FOLDER_NOT_FOUND')
  const parentIds = head.headCommitId ? [head.headCommitId] : []
  const headCommitId = await pushCommits(ctx, id, user, [{ id: randomUUID(), parentIds, message: `Add folder ${name}`, tree: next, variables }])
  return { folder: { id: folder.id, name, parentId }, headCommitId }
}

// The tree with child appended to the folder parentId, or null when no folder has that id.
function addToFolder(nodes: TreeNode[], parentId: string, child: TreeNode): TreeNode[] | null {
  let found = false
  const visit = (list: TreeNode[]): TreeNode[] =>
    list.map((node) => {
      if (node.kind !== 'folder') return node
      if (node.id === parentId) {
        found = true
        return { ...node, children: [...node.children, child] }
      }
      return { ...node, children: visit(node.children) }
    })
  const next = visit(nodes)
  return found ? next : null
}
