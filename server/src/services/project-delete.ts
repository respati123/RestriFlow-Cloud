import { createHash } from 'node:crypto'
import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import type { IssueRow } from '@/models/issue'
import { deletePlanningDocumentRows } from '@/repositories/planning-documents.repository'
import { countIssueRecords, deleteIssueRows, listDocumentsOfEpics, listIssueSubtrees, listUnblockedKeys } from '@/repositories/project-delete.repository'
import { type Actor, type IssueScope, loadVisible, logEvent } from '@/services/issues'
import { type ProjectRoles, resolveProjectRoles } from '@/services/project-roles'

const LISTED_LIMIT = 200

// Deleting cannot be undone, so only the workspace owner may do it, or see what it would take.
async function requireOwner(db: SQL, scope: IssueScope, actor: Actor): Promise<ProjectRoles> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (roles.workspaceRole !== 'owner') throw new AppError('ROLE_NOT_ALLOWED')
  return roles
}

// A preview names what it showed. The delete asks for that name back, so nothing goes that the owner did not see.
const confirmValue = (ids: string[]) => createHash('sha256').update([...ids].sort().join()).digest('hex').slice(0, 16)

function checkConfirm(given: string, ids: string[]): void {
  if (given !== confirmValue(ids)) throw new AppError('DELETE_PREVIEW_OUTDATED')
}

export async function deleteIssues(db: SQL, scope: IssueScope, actor: Actor, refs: string[], confirm: string | undefined) {
  const roles = await requireOwner(db, scope, actor)
  const roots: IssueRow[] = []
  for (const ref of refs) roots.push(await loadVisible(db, scope, actor, roles, ref))

  return db.begin(async (tx) => {
    const items = await listIssueSubtrees(tx, scope.projectId, roots.map((root) => root.id))
    const ids = items.map((item) => item.id)
    const documentIds = (await listDocumentsOfEpics(tx, ids)).map((document) => document.id)
    const everything = [...ids, ...documentIds]
    const report = {
      total: items.length,
      items: items.slice(0, LISTED_LIMIT).map(({ id: _id, ...item }) => item),
      documents: documentIds.length,
      ...(await countIssueRecords(tx, scope.workspaceId, ids)),
      unblocked: await listUnblockedKeys(tx, ids),
    }
    if (confirm === undefined) return { deleted: false, confirm: confirmValue(everything), ...report }
    checkConfirm(confirm, everything)

    await deleteIssueRows(tx, scope.workspaceId, ids)
    for (const root of roots) await logEvent(tx, scope, actor, root.id, 'issue.deleted', { key: root.key, title: root.title, total: items.length })
    return { deleted: true, ...report }
  })
}

export async function deleteEpicDocuments(db: SQL, scope: IssueScope, actor: Actor, epicRef: string, documentIds: string[], confirm: string | undefined) {
  const roles = await requireOwner(db, scope, actor)
  const epic = await loadVisible(db, scope, actor, roles, epicRef)
  if (epic.type !== 'epic') throw new AppError('ISSUE_NOT_FOUND')

  return db.begin(async (tx) => {
    const all = await listDocumentsOfEpics(tx, [epic.id])
    const chosen = all.filter((document) => documentIds.includes(document.id))
    if (chosen.length !== new Set(documentIds).size) throw new AppError('PLANNING_NOT_FOUND')
    // A design or contract left without the document it was built from would never turn stale again.
    const dependents = all.filter(
      (document) => !documentIds.includes(document.id) && documentIds.includes(document.sourceDocumentId ?? '') && !['superseded', 'discarded'].includes(document.status),
    )
    if (dependents.length > 0) throw new AppError('PLANNING_DOCUMENT_IN_USE', { details: { documentIds: dependents.map((document) => document.id) } })

    const ids = chosen.map((document) => document.id)
    const report = { documents: chosen.map(({ id, kind, title, status }) => ({ id, kind, title, status })) }
    if (confirm === undefined) return { deleted: false, confirm: confirmValue(ids), ...report }
    checkConfirm(confirm, ids)

    for (const id of ids) await deletePlanningDocumentRows(tx, scope.workspaceId, id)
    await logEvent(tx, scope, actor, epic.id, 'epic_document.deleted', report)
    return { deleted: true, ...report }
  })
}
