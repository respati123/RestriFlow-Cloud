import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import type { McpPrincipal } from '@/models/mcp'
import { requireTool } from '@/services/mcp-access'
import { WORK_ROLES } from '@/models/kit-item'
import { bundleWorkspaceKit, deleteDefaultKitItem, deleteWorkspaceKitItem, listWorkspaceKit, readPickedStack, saveDefaultKitItem, saveWorkspaceKitItem } from '@/services/kit-items'
import { kitVersionCheck } from '@/services/kit-publish'

type Args = Record<string, unknown>

// The command line reads the kit to install it and writes items to publish them. Each call goes through the same checks
// as the web app: membership to read, the workspace owner for a workspace item, the app admin for a default.
export async function listMcpKit(db: SQL, principal: McpPrincipal, args: Args) {
  requireTool(principal, 'kit_items_list')
  if (typeof args.workspaceId !== 'string') throw new AppError('WORKSPACE_NOT_FOUND')
  return { items: await listWorkspaceKit(db, args.workspaceId, principal.userId, { kind: args.kind, role: args.role }) }
}

// The picked stacks come with their rules.md only. Their other files are listed in more and read one at a time with kit_stack_read.
export async function bundleMcpKit(db: SQL, principal: McpPrincipal, args: Args) {
  requireTool(principal, 'kit_bundle')
  if (typeof args.workspaceId !== 'string') throw new AppError('WORKSPACE_NOT_FOUND')
  const bundle = await bundleWorkspaceKit(db, args.workspaceId, principal.userId, args.role, args.version)
  const stacks = bundle.stacks.map(({ name, files }) => ({
    name,
    files: { 'rules.md': files['rules.md'] ?? '' },
    more: Object.keys(files).filter((path) => path !== 'rules.md').sort(),
  }))
  return { ...bundle, stacks }
}

export async function readMcpKitStack(db: SQL, principal: McpPrincipal, args: Args) {
  requireTool(principal, 'kit_stack_read')
  if (typeof args.workspaceId !== 'string') throw new AppError('WORKSPACE_NOT_FOUND')
  return readPickedStack(db, args.workspaceId, principal.userId, { role: args.role, name: args.name, path: args.path })
}

// The versions the caller installed, by role. Anything else is refused before it reaches the service.
function installedOf(value: unknown): Record<string, number> {
  if (value === undefined) return {}
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new AppError('KIT_INPUT_INVALID')
  const entries = Object.entries(value)
  if (entries.some(([role, version]) => !(WORK_ROLES as readonly string[]).includes(role) || !Number.isInteger(version) || (version as number) < 1)) throw new AppError('KIT_INPUT_INVALID')
  return Object.fromEntries(entries) as Record<string, number>
}

export async function versionCheckMcpKit(db: SQL, principal: McpPrincipal, args: Args) {
  requireTool(principal, 'kit_version_check')
  if (typeof args.workspaceId !== 'string') throw new AppError('WORKSPACE_NOT_FOUND')
  return kitVersionCheck(db, args.workspaceId, principal.userId, installedOf(args.installed))
}

// scope global writes the app default; scope workspace writes the named workspace's own item.
function scopeOf(args: Args): string | null {
  if (args.scope === 'global') return null
  if (args.scope !== 'workspace') throw new AppError('KIT_INPUT_INVALID')
  if (typeof args.workspaceId !== 'string') throw new AppError('WORKSPACE_NOT_FOUND')
  return args.workspaceId
}

export async function saveMcpKitItem(db: SQL, principal: McpPrincipal, args: Args) {
  requireTool(principal, 'kit_item_save')
  const workspaceId = scopeOf(args)
  const item = workspaceId === null ? await saveDefaultKitItem(db, principal.userId, args.name, args) : await saveWorkspaceKitItem(db, workspaceId, principal.userId, args.name, args)
  return { item }
}

export async function deleteMcpKitItem(db: SQL, principal: McpPrincipal, args: Args) {
  requireTool(principal, 'kit_item_delete')
  const workspaceId = scopeOf(args)
  if (workspaceId === null) await deleteDefaultKitItem(db, principal.userId, args.name)
  else await deleteWorkspaceKitItem(db, workspaceId, principal.userId, args.name)
  return { deleted: true }
}
