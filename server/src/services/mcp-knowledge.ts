import type { SQL } from 'bun'
import type { McpPrincipal } from '@/models/mcp'
import { asAgent } from '@/services/mcp-access'
import { deleteKnowledgePage, knowledgeHistory, listKnowledge, readKnowledgePage, saveKnowledgePage } from '@/services/knowledge'
import { exportKnowledge } from '@/services/knowledge-export'

type Args = Record<string, unknown>

function open(principal: McpPrincipal, args: Args) {
  return { id: args.workspaceId as string, actor: asAgent(principal), slug: typeof args.slug === 'string' ? args.slug : '' }
}

export async function readMcpKnowledge(db: SQL, principal: McpPrincipal, args: Args) {
  const { id, actor, slug } = open(principal, args)
  if (args.slug === undefined) return listKnowledge(db, id, actor)
  return readKnowledgePage(db, id, actor, slug, Number.isInteger(args.version) ? (args.version as number) : undefined)
}

export async function exportMcpKnowledge(db: SQL, principal: McpPrincipal, args: Args) {
  const { id, actor } = open(principal, args)
  return exportKnowledge(db, id, actor)
}

export async function historyMcpKnowledge(db: SQL, principal: McpPrincipal, args: Args) {
  const { id, actor, slug } = open(principal, args)
  return { versions: await knowledgeHistory(db, id, actor, slug) }
}

export async function saveMcpKnowledge(db: SQL, principal: McpPrincipal, args: Args) {
  const { id, actor, slug } = open(principal, args)
  return saveKnowledgePage(db, id, actor, slug, args)
}

export async function deleteMcpKnowledge(db: SQL, principal: McpPrincipal, args: Args) {
  const { id, actor, slug } = open(principal, args)
  await deleteKnowledgePage(db, id, actor, slug)
  return { deleted: true }
}
