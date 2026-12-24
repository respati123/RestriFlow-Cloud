import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import { listEpicDocumentRows } from '@/repositories/planning-documents.repository'
import { countDesigns, insertDesign, listDesigns, setEpicUiDesignApproval } from '@/repositories/stories.repository'
import { type Actor, invalid, type IssueScope, loadVisible, logEvent } from '@/services/issues'
import { holdsRole, resolveProjectRoles } from '@/services/project-roles'

export interface EpicUiDesigns {
  designs: Array<{ id: string; title: string; url: string; note: string; createdBy: string; viaKey: string | null }>
  approvedAt: Date | null
  approvedBy: string | null
  // Approved before the spec was approved again.
  stale: boolean
}

async function loadEpic(db: SQL, scope: IssueScope, actor: Actor, ref: string) {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const epic = await loadVisible(db, scope, actor, roles, ref)
  if (epic.type !== 'epic') throw new AppError('ISSUE_NOT_FOUND')
  return { epic, roles }
}

async function approvedSpecAt(db: SQL, epicId: string): Promise<Date | null> {
  const spec = (await listEpicDocumentRows(db, epicId)).find((row) => row.kind === 'spec')
  return spec?.status === 'approved' ? spec.approvedAt : null
}

async function designsOf(db: SQL, scope: IssueScope, actor: Actor, ref: string): Promise<EpicUiDesigns> {
  const { epic } = await loadEpic(db, scope, actor, ref)
  const specAt = await approvedSpecAt(db, epic.id)
  return {
    designs: (await listDesigns(db, epic.id)) as EpicUiDesigns['designs'],
    approvedAt: epic.designApprovedAt,
    approvedBy: epic.designApprovedBy ?? null,
    stale: epic.designApprovedAt !== null && specAt !== null && epic.designApprovedAt < specAt,
  }
}

export function listEpicUiDesigns(db: SQL, scope: IssueScope, actor: Actor, epicRef: string): Promise<EpicUiDesigns> {
  return designsOf(db, scope, actor, epicRef)
}

const text = (value: unknown, max: number, required: boolean): string | null => {
  if (value === undefined && !required) return ''
  if (typeof value !== 'string' || value.trim().length > max || (required && value.trim() === '')) return null
  return value.trim()
}

// UI/UX attaches a screen, usually a Stitchkit link, once the spec is approved. A new screen needs the PM's approval again.
export async function attachEpicUiDesign(db: SQL, scope: IssueScope, actor: Actor, epicRef: string, input: { title?: unknown; url?: unknown; note?: unknown }): Promise<EpicUiDesigns> {
  const { epic, roles } = await loadEpic(db, scope, actor, epicRef)
  if (!roles.isPm && !holdsRole(roles, 'ui_ux')) throw new AppError('ROLE_NOT_ALLOWED')
  if ((await approvedSpecAt(db, epic.id)) === null) throw new AppError('EPIC_DOCUMENT_BLOCKED', { details: { needs: 'spec_approved' } })
  const title = text(input.title, 180, true)
  const url = text(input.url, 2000, true)
  const note = text(input.note, 500, false)
  if (title === null || url === null || note === null || !/^https?:\/\/[^\s]+$/i.test(url)) throw invalid()
  await db.begin(async (tx) => {
    await insertDesign(tx, { id: randomUUID(), storyId: epic.id, title, url, note, createdBy: actor.userId, apiKeyId: actor.apiKeyId ?? null })
    await setEpicUiDesignApproval(tx, epic.id, null)
    await logEvent(tx, scope, actor, epic.id, 'epic.ui_design_attached', { title })
  })
  return designsOf(db, scope, actor, epic.id)
}

// Only a human PM approves the UI design. Approval opens the frontend and mobile tickets.
export async function approveEpicUiDesign(db: SQL, scope: IssueScope, actor: Actor, epicRef: string): Promise<EpicUiDesigns> {
  const { epic, roles } = await loadEpic(db, scope, actor, epicRef)
  if (!roles.isPm) throw new AppError('ROLE_NOT_ALLOWED')
  if ((await countDesigns(db, epic.id)) === 0) throw invalid()
  await db.begin(async (tx) => {
    await setEpicUiDesignApproval(tx, epic.id, actor.userId)
    await logEvent(tx, scope, actor, epic.id, 'epic.ui_design_approved', {})
  })
  return designsOf(db, scope, actor, epic.id)
}

// Moving to the portal's Stitchkit leaves approved epics pointing at screens of the old host. Their approval is dropped so UI/UX
// attaches the screens again and the PM approves again. Without apply it only lists the epics.
export async function markLegacyUiDesignsStale(db: SQL, legacyHost: string, options: { apply: boolean }): Promise<Array<{ id: string; title: string }>> {
  const host = legacyHost.trim().toLowerCase()
  if (!/^[a-z0-9.-]+(:\d+)?$/.test(host)) throw new Error('Pass a host such as stitchkit.example.com, without https://.')
  const epics: Array<{ id: string; title: string }> = await db`
    SELECT DISTINCT i.id, i.title FROM issues i JOIN story_designs d ON d.story_id = i.id
    WHERE i.type = 'epic' AND i.design_approved_at IS NOT NULL
      AND lower(substring(d.url from '^https?://([^/?#]+)')) = ${host}`
  if (options.apply) for (const epic of epics) await setEpicUiDesignApproval(db, epic.id, null)
  return epics
}
