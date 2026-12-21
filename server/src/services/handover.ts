import type { SQL } from 'bun'
import { findUserById } from '@/repositories/users.repository'
import { listEpicAssigneeIds, listRoleHolderIds, listWorkEpics } from '@/repositories/work.repository'
import { notify, type NotificationKind } from '@/services/notifications'

interface Handover {
  workspaceId: string
  projectId: string
  actorId: string
}

interface Subject {
  id: string
  code: string
  title: string
}

// Tells the next people in line that it is their turn. The actor never hears about their own step, and a failure here
// does not undo what was done. Returns who was told, so the same event is not announced to them twice.
async function send(db: SQL, from: Handover, kind: NotificationKind, subject: Subject, recipients: () => Promise<string[]>, extra: Record<string, unknown> = {}): Promise<Set<string>> {
  const told = new Set<string>()
  try {
    const ids = new Set(await recipients())
    ids.delete(from.actorId)
    if (ids.size === 0) return told
    const author = await findUserById(db, from.actorId)
    const data = { actor: author?.name?.trim() || author?.email.split('@')[0] || '', key: subject.code, title: subject.title, issueId: subject.id, ...extra }
    for (const userId of ids) {
      await notify(db, userId, kind, `/w/${from.workspaceId}/projects?project=${from.projectId}&issue=${subject.id}`, data)
      told.add(userId)
    }
  } catch (error) {
    // shortcut: a failed notification is printed, not sent to the request logger, until services get the app context.
    console.error('Handover notification failed', error)
  }
  return told
}

const holders = (db: SQL, from: Handover, discipline: string | null) => () => listRoleHolderIds(db, from.workspaceId, from.projectId, discipline)

export const tellPublished = (db: SQL, from: Handover, kind: 'spec' | 'contract', epic: Subject) => send(db, from, kind === 'spec' ? 'spec_published' : 'contract_published', epic, holders(db, from, null))

export const tellContractChanged = (db: SQL, from: Handover, epic: Subject, changed: string[]) => send(db, from, 'contract_changed', epic, () => listEpicAssigneeIds(db, epic.id), { changed })

export const tellUnassigned = (db: SQL, from: Handover, ticket: Subject) => send(db, from, 'ticket_unassigned', ticket, holders(db, from, 'tech_lead'))

export const tellReadyForReview = (db: SQL, from: Handover, issue: Subject) => send(db, from, 'ready_for_review', issue, holders(db, from, 'tech_lead'))

// QA tests an epic once every backend, frontend and mobile ticket of it is done.
export async function tellIfReadyForQa(db: SQL, from: Handover, epicId: string): Promise<Set<string>> {
  const epic = (await listWorkEpics(db, from.projectId)).find((row) => row.id === epicId)
  if (!epic || epic.buildTickets === 0 || epic.openBuildTickets > 0) return new Set()
  return send(db, from, 'epic_ready_for_qa', epic, holders(db, from, 'qa'))
}
