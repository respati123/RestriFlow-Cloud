import type { AppContext } from '@/context'
import { created, noContent, ok } from '@/lib/http'
import { bodyOf } from '@/lib/http-body'
import type { AuthUser } from '@/models/workspace'
import {
  archiveRelease,
  assignReleaseIssues,
  createRelease,
  deleteRelease,
  generateReleaseNotes,
  getRelease,
  listReleases,
  publishRelease,
  reopenRelease,
  updateRelease,
} from '@/services/releases'

export async function handleReleaseRoutes(
  ctx: AppContext,
  request: Request,
  method: string,
  workspaceId: string,
  action: string,
  user: AuthUser,
): Promise<Response | undefined> {
  const { db } = ctx
  const actor = { userId: user.id }

  const listMatch = action.match(/^projects\/([\w-]+)\/releases$/)
  if (listMatch) {
    const scope = { workspaceId, projectId: listMatch[1] }
    if (method === 'GET') return ok({ releases: await listReleases(db, scope, actor) })
    if (method === 'POST') return created({ release: await createRelease(db, scope, actor, await bodyOf(request)) })
  }

  const itemMatch = action.match(/^projects\/([\w-]+)\/releases\/([\w-]+)$/)
  if (itemMatch) {
    const scope = { workspaceId, projectId: itemMatch[1] }
    const releaseId = itemMatch[2]
    if (method === 'GET') return ok({ release: await getRelease(db, scope, actor, releaseId) })
    if (method === 'PATCH') return ok({ release: await updateRelease(db, scope, actor, releaseId, await bodyOf(request)) })
    if (method === 'DELETE') {
      await deleteRelease(db, scope, actor, releaseId)
      return noContent()
    }
  }

  const subMatch = action.match(/^projects\/([\w-]+)\/releases\/([\w-]+)\/(issues|publish|reopen|archive|generate-notes)$/)
  if (subMatch && method === 'POST') {
    const scope = { workspaceId, projectId: subMatch[1] }
    const releaseId = subMatch[2]
    const sub = subMatch[3]
    if (sub === 'issues') return ok({ release: await assignReleaseIssues(db, scope, actor, releaseId, await bodyOf(request)) })
    if (sub === 'publish') return ok({ release: await publishRelease(db, scope, actor, releaseId, await bodyOf(request)) })
    if (sub === 'reopen') return ok({ release: await reopenRelease(db, scope, actor, releaseId) })
    if (sub === 'archive') return ok({ release: await archiveRelease(db, scope, actor, releaseId) })
    if (sub === 'generate-notes') return ok({ release: await generateReleaseNotes(db, scope, actor, releaseId) })
  }

  return undefined
}
