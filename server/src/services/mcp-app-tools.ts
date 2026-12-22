import type { AppContext } from '@/context'
import { textResult } from '@/lib/mcp-result'
import { AppError } from '@/lib/errors/app-error'
import { type McpPrincipal } from '@/models/mcp'
import { findAppLink, type AppName } from '@/repositories/app-links.repository'
import { appRolesOf } from '@/services/app-access'
import { appActorOf, APPS, stitchkitActorOf } from '@/services/app-integrations'
import { requireAppWorkspace } from '@/services/mcp-access'

type Args = Record<string, unknown>
const workspaceId = { type: 'string', description: 'Workspace id from workspaces_list.' }

// DBDesign and Stitchkit tools, offered through this endpoint so an agent keeps one portal key. Each call is sent to the
// app with a 60-second service token for the member, so the app applies the member's own access there too.
// Stitchkit tool names get a stitchkit_ prefix. DBDesign tools already start with dbdesign_.
export const APP_PREFIX: Record<AppName, string> = { dbdesign: '', stitchkit: 'stitchkit_' }
export const APP_LABEL: Record<AppName, string> = { dbdesign: 'DBDesign', stitchkit: 'Stitchkit' }
// Projects are created, removed, and shared in the app itself, then linked to the workspace by its owner.
export const BLOCKED_APP_TOOLS = new Set([
  'dbdesign_project_create',
  'dbdesign_project_trash',
  'dbdesign_project_restore',
  'dbdesign_projects_trash',
  'dbdesign_project_invite',
  'stitchkit_create_project',
  'stitchkit_duplicate_project',
])
// Comments are open to every member who can read the app; the other Stitchkit changes need edit rights.
const COMMENT_APP_TOOLS = new Set(['stitchkit_add_comment', 'stitchkit_reply_comment'])
const APP_TOOLS_TTL_MS = 5 * 60_000
export type AppTool = { name: string; title?: string; description?: string; inputSchema?: { properties?: Record<string, unknown>; required?: string[] }; annotations?: Record<string, unknown> }
const appToolCache = new Map<AppName, { at: number; tools: AppTool[] }>()

export function appOfTool(name: string): AppName | null {
  if (name.startsWith('dbdesign_')) return 'dbdesign'
  if (name.startsWith('stitchkit_')) return 'stitchkit'
  return null
}

// Only a good answer is cached. A failed answer is never stored, so the next list asks the app again.
export async function appToolsOf(ctx: AppContext, app: AppName, principal: McpPrincipal): Promise<AppTool[]> {
  const cached = appToolCache.get(app)
  if (cached && Date.now() - cached.at < APP_TOOLS_TTL_MS) return cached.tools
  // restri-ui wants a workspace on every token. The tool list is the same in every workspace, so a workspace no one is in
  // (portal ids are UUIDs) with the read-only member role is named here.
  const actor = await appActorOf(ctx.db, principal.userId)
  if (app === 'stitchkit') actor.workspace = { id: '_', role: 'member', uiUx: false }
  const answer = await ctx.apps.mcp(app, actor, 'tools/list', {})
  const listed = (answer.result as { tools?: unknown } | undefined)?.tools
  if (answer.error || !Array.isArray(listed)) throw new AppError('APP_UNAVAILABLE')
  const tools = listed as AppTool[]
  appToolCache.set(app, { at: Date.now(), tools })
  return tools
}

// Tests start from an empty cache, so one test's app answers do not leak into another.
export function resetAppToolCacheForTests(): void {
  appToolCache.clear()
}

export async function appToolList(ctx: AppContext, principal: McpPrincipal) {
  const listed = []
  const access = await appRolesOf(ctx.db, principal.userId)
  for (const app of APPS) {
    if (!ctx.apps.enabled(app) || access[app] === 'none') continue
    let tools: AppTool[]
    try {
      tools = await appToolsOf(ctx, app, principal)
    } catch (error) {
      // An app that is down leaves the portal tools working. Its tools come back on the next list.
      if (!(error instanceof AppError)) throw error
      ctx.logger.warn('mcp.app_tools_unavailable', { app, code: error.code })
      continue
    }
    for (const tool of tools) {
      const name = `${APP_PREFIX[app]}${tool.name}`
      if (BLOCKED_APP_TOOLS.has(name)) continue
      // Changes are listed only to the members the app gives edit rights (Stitchkit: UI/UX).
      if (!tool.annotations?.readOnlyHint && !COMMENT_APP_TOOLS.has(name) && access[app] !== 'editor') continue
      listed.push({
        name,
        title: `${APP_LABEL[app]}: ${tool.title ?? tool.name}`,
        description: `${tool.description ?? ''} Needs workspaceId, and a project linked to that workspace under Design.`.trim(),
        inputSchema: {
          type: 'object',
          properties: { workspaceId, ...(tool.inputSchema?.properties ?? {}) },
          required: ['workspaceId', ...(tool.inputSchema?.required ?? []).filter((field) => field !== 'workspaceId')],
        },
        annotations: { ...(tool.annotations ?? {}), openWorldHint: true },
      })
    }
  }
  return listed
}

export async function callAppTool(ctx: AppContext, principal: McpPrincipal, name: string, args: Args): Promise<unknown> {
  const app = appOfTool(name) as AppName
  const forwarded = { ...args }
  try {
    if (!ctx.apps.enabled(app)) throw new AppError('APP_NOT_CONFIGURED')
    if (BLOCKED_APP_TOOLS.has(name)) throw new AppError('MCP_PERMISSION_DENIED')
    const tools = await appToolsOf(ctx, app, principal)
    const readOnly = tools.find((tool) => `${APP_PREFIX[app]}${tool.name}` === name)?.annotations?.readOnlyHint === true
    const workspaceId = await requireAppWorkspace(ctx.db, principal, app, forwarded.workspaceId, !readOnly && !COMMENT_APP_TOOLS.has(name))
    // A DBDesign tool that names a project may only touch a project linked to this workspace. Stitchkit projects belong
    // to one workspace in restri-ui, which refuses any id outside the workspace named in the token.
    if (app === 'dbdesign' && typeof forwarded.projectId === 'string' && !(await findAppLink(ctx.db, workspaceId, app, forwarded.projectId))) throw new AppError('APP_PROJECT_NOT_LINKED')
    delete forwarded.workspaceId
    // DBDesign members come from the workspace roles, so the member's own account is the actor.
    const actor = app === 'stitchkit' ? await stitchkitActorOf(ctx.db, principal.userId, workspaceId) : await appActorOf(ctx.db, principal.userId)
    const answer = await ctx.apps.mcp(app, actor, 'tools/call', { name: name.slice(APP_PREFIX[app].length), arguments: forwarded })
    if (answer.error) return textResult({ code: 'APP_TOOL_FAILED', error: answer.error.message }, true)
    return answer.result
  } catch (error) {
    if (error instanceof AppError) return textResult({ code: error.code, error: error.message }, true)
    throw error
  }
}

