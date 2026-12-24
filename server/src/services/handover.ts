import { log } from '@/lib/logger'
import type { SQL } from 'bun'
import { findIssue } from '@/repositories/issues.repository'
import { listWorkspaceTeam } from '@/repositories/memberships.repository'
import { findUserById } from '@/repositories/users.repository'
import { listEpicAssigneeIds, listRoleHolderIds, listUnblockedIssueIds, listWorkEpics } from '@/repositories/work.repository'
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
    log().error('notification.handover_failed', { error })
  }
  return told
}

// Who holds the role, or any role when it is null. The owner holds every role without being listed, so the owner hears
// it when the role is empty, or when the person who acted is the only one with a role.
const holders = (db: SQL, from: Handover, discipline: string | null) => async () => {
  const ids = await listRoleHolderIds(db, from.workspaceId, from.projectId, discipline)
  if (ids.some((id) => discipline !== null || id !== from.actorId)) return ids
  return (await listWorkspaceTeam(db, from.workspaceId)).filter((member) => member.role === 'owner').map((member) => member.id)
}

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

// The assignee of a ticket that waited for this one, once it waits for nothing else.
export async function tellUnblocked(db: SQL, from: Handover, done: { id: string; code: string }): Promise<void> {
  for (const id of await listUnblockedIssueIds(db, done.id)) {
    const issue = await findIssue(db, from.projectId, id)
    if (!issue?.assigneeId || !issue.publishedAt) continue
    const { assigneeId } = issue
    await send(db, from, 'ticket_unblocked', { id, code: issue.ticketCode ?? issue.key, title: issue.title }, async () => [assigneeId], { blocker: done.code })
  }
}
