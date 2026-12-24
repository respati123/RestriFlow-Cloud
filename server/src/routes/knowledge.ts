import type { AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import { noContent, ok } from '@/lib/http'
import { bodyOf } from '@/lib/http-body'
import type { AuthUser } from '@/models/workspace'
import { deleteKnowledgePage, knowledgeHistory, listKnowledge, readKnowledgePage, saveKnowledgePage } from '@/services/knowledge'
import { exportKnowledge } from '@/services/knowledge-export'

function versionFrom(url: URL): number | undefined {
  const value = url.searchParams.get('version')
  if (value === null) return undefined
  const version = Number(value)
  if (!Number.isInteger(version) || version < 1) throw new AppError('KNOWLEDGE_INPUT_INVALID')
  return version
}

export async function handleKnowledgeRoutes(ctx: AppContext, request: Request, url: URL, method: string, workspaceId: string, action: string, user: AuthUser): Promise<Response | undefined> {
  const actor = { userId: user.id }
  if (action === 'knowledge') return method === 'GET' ? ok(await listKnowledge(ctx.db, workspaceId, actor)) : undefined
  // Beside knowledge/<slug> rather than under it, so no page slug is taken by the export.
  if (action === 'knowledge-export') return method === 'GET' ? ok(await exportKnowledge(ctx.db, workspaceId, actor)) : undefined
  const match = action.match(/^knowledge\/([a-z0-9-]+)(\/history)?$/)
  if (!match) return undefined
  const [, slug, history] = match
  if (history) return method === 'GET' ? ok({ versions: await knowledgeHistory(ctx.db, workspaceId, actor, slug) }) : undefined
  if (method === 'GET') return ok({ page: await readKnowledgePage(ctx.db, workspaceId, actor, slug, versionFrom(url)) })
  if (method === 'PUT') return ok({ page: await saveKnowledgePage(ctx.db, workspaceId, actor, slug, await bodyOf(request)) })
  if (method === 'DELETE') {
    await deleteKnowledgePage(ctx.db, workspaceId, actor, slug)
    return noContent()
  }
  return undefined
}
