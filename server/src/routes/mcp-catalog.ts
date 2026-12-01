import type { AppContext } from '@/context'
import { ok } from '@/lib/http'
import type { AuthUser } from '@/models/workspace'
import { catalogForAdmin } from '@/services/mcp-tool-catalog'

// The MCP tool catalog, for administrators only. The check happens in the service, so a member gets the same refusal everywhere.
export async function handleMcpCatalogRoutes(ctx: AppContext, method: string, path: string, user: AuthUser): Promise<Response | undefined> {
  if (method !== 'GET' || path !== '/api/admin/mcp-catalog') return undefined
  return ok(await catalogForAdmin(ctx.db, user.id))
}
