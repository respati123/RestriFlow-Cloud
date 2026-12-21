import type { SQL } from 'bun'
import type { McpPrincipal, McpTool } from '@/models/mcp'
import { asAgent, requireWorkspace } from '@/services/mcp-access'
import { deleteKnowledgePage, knowledgeHistory, listKnowledge, readKnowledgePage, saveKnowledgePage } from '@/services/knowledge'
import { exportKnowledge } from '@/services/knowledge-export'

type Args = Record<string, unknown>

async function open(db: SQL, principal: McpPrincipal, tool: McpTool, args: Args) {
  return { id: await requireWorkspace(db, principal, tool, args.workspaceId), actor: asAgent(principal), slug: typeof args.slug === 'string' ? args.slug : '' }
}

export async function readMcpKnowledge(db: SQL, principal: McpPrincipal, args: Args) {
  const { id, actor, slug } = await open(db, principal, 'knowledge_read', args)
  if (args.slug === undefined) return listKnowledge(db, id, actor)
  return readKnowledgePage(db, id, actor, slug, Number.isInteger(args.version) ? (args.version as number) : undefined)
}

export async function exportMcpKnowledge(db: SQL, principal: McpPrincipal, args: Args) {
  const { id, actor } = await open(db, principal, 'knowledge_export', args)
  return exportKnowledge(db, id, actor)
}

export async function historyMcpKnowledge(db: SQL, principal: McpPrincipal, args: Args) {
  const { id, actor, slug } = await open(db, principal, 'knowledge_history', args)
  return { versions: await knowledgeHistory(db, id, actor, slug) }
}

export async function saveMcpKnowledge(db: SQL, principal: McpPrincipal, args: Args) {
  const { id, actor, slug } = await open(db, principal, 'knowledge_save', args)
  return saveKnowledgePage(db, id, actor, slug, args)
}

export async function deleteMcpKnowledge(db: SQL, principal: McpPrincipal, args: Args) {
  const { id, actor, slug } = await open(db, principal, 'knowledge_delete', args)
  await deleteKnowledgePage(db, id, actor, slug)
  return { deleted: true }
}
