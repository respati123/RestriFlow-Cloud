import type { AppContext } from '@/context'
import type { AuthUser } from '@/models/workspace'
import { created, noContent, ok } from '@/lib/http'
import { bodyOf } from '@/lib/http-body'
import { createProductFlow, deleteProductFlow, getProductFlow, listProductFlows, updateProductFlow } from '@/services/product-flows'

export async function handleProductFlowRoutes(
  ctx: AppContext,
  request: Request,
  method: string,
  workspaceId: string,
  action: string,
  user: AuthUser,
): Promise<Response | undefined> {
  const { db } = ctx
  const actor = { userId: user.id }

  const listMatch = action.match(/^projects\/([\w-]+)\/product-flows$/)
  if (listMatch) {
    const scope = { workspaceId, projectId: listMatch[1] }
    if (method === 'GET') return ok({ flows: await listProductFlows(db, scope, actor) })
    if (method === 'POST') return created({ flow: await createProductFlow(db, scope, actor, await bodyOf(request)) })
  }

  const itemMatch = action.match(/^projects\/([\w-]+)\/product-flows\/([\w-]+)$/)
  if (itemMatch) {
    const scope = { workspaceId, projectId: itemMatch[1] }
    const flowId = itemMatch[2]
    if (method === 'GET') return ok({ flow: await getProductFlow(db, scope, actor, flowId) })
    if (method === 'PATCH') return ok({ flow: await updateProductFlow(db, scope, actor, flowId, await bodyOf(request)) })
    if (method === 'DELETE') {
      await deleteProductFlow(db, scope, actor, flowId)
      return noContent()
    }
  }

  return undefined
}
