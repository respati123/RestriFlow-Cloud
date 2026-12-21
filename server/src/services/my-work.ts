import type { SQL } from 'bun'
import type { IssueRow } from '@/models/issue'
import { listIssues } from '@/repositories/issues.repository'
import { countUnreadNotifications } from '@/repositories/notifications.repository'
import { findProjectSettings } from '@/repositories/project-settings.repository'
import { listSprintRows } from '@/repositories/sprints.repository'
import { listBlockerIds } from '@/repositories/ticket-details.repository'
import { listWorkEpics, type WorkEpicRow } from '@/repositories/work.repository'
import type { Actor, IssueScope } from '@/services/issues'
import { holdsRole, type ProjectRoles, resolveProjectRoles } from '@/services/project-roles'
import { readinessOf } from '@/services/tickets'

export interface WorkItem {
  code: string
  title: string
  type: 'epic' | 'task' | 'bug'
  status: string | null
  action: string
  // Why it cannot start yet.
  blocked?: string
}

const codeOf = (issue: IssueRow) => issue.ticketCode ?? issue.key
const open = (issue: IssueRow) => issue.status !== 'done'

// What waits for the person across the epics of the project, by the roles they hold.
function epicWork(epics: WorkEpicRow[], roles: ProjectRoles, userId: string): WorkItem[] {
  const items: WorkItem[] = []
  for (const epic of epics) {
    if (!epic.published && !roles.isApprover && epic.createdBy !== userId) continue
    const add = (action: string, blocked?: string) => items.push({ code: epic.code, title: epic.title, type: 'epic', status: null, action, ...(blocked ? { blocked } : {}) })
    const specPublished = epic.specStatus === 'approved'
    const contractPublished = epic.contractStatus === 'approved'
    if (holdsRole(roles, 'pm')) {
      if (epic.specStatus === 'draft') add('Publish the spec')
      else if (epic.published && specPublished && epic.tickets === 0) add('Write the tickets', contractPublished ? undefined : 'the API contract is not published, so only tickets that do not call the API can be written')
    }
    if (!epic.published || !specPublished) continue
    if (holdsRole(roles, 'backend') && !contractPublished) add('Write and publish the API contract')
    if (holdsRole(roles, 'ui_ux') && !epic.hasUiDesign) add('Attach the UI design')
    if (holdsRole(roles, 'qa')) {
      if (epic.buildTickets > 0 && epic.openBuildTickets === 0 && epic.unreleasedBuildTickets > 0) add('Test the epic')
      if (epic.criteriaWithoutTestCase > 0) add('Write test cases')
    }
  }
  return items
}

// Tickets and bugs that wait for someone to publish, assign or review them.
function queueWork(issues: IssueRow[], roles: ProjectRoles): WorkItem[] {
  const items: WorkItem[] = []
  for (const issue of issues.filter(open)) {
    const add = (action: string) => items.push({ code: codeOf(issue), title: issue.title, type: issue.type as 'task' | 'bug', status: issue.status, action })
    if (holdsRole(roles, 'pm') && issue.isTicket && !issue.publishedAt) add('Publish the ticket')
    if (!issue.publishedAt) continue
    const unassigned = issue.assigneeId === null
    if (holdsRole(roles, 'tech_lead')) {
      if (unassigned && (issue.type === 'bug' || issue.isTicket)) add(issue.type === 'bug' ? 'Assign the bug' : 'Assign the ticket')
      if (issue.status === 'in_review') add('Review it, then set it done')
    }
    if (holdsRole(roles, 'qa') && unassigned && issue.type === 'bug') add('Assign the bug')
  }
  return items
}

const OWN_ACTIONS: Record<string, string> = { todo: 'Start it', in_progress: 'Continue it', in_review: 'Wait for the tech lead review' }

async function blockedReason(db: SQL, issue: IssueRow, all: Map<string, IssueRow>): Promise<string | undefined> {
  if (issue.status !== 'todo') return undefined
  const waiting = (await listBlockerIds(db, issue.id)).map((id) => all.get(id)).filter((blocker) => blocker && open(blocker)) as IssueRow[]
  if (waiting.length > 0) return `waits for ${waiting.map(codeOf).join(', ')}`
  if (!issue.isTicket) return undefined
  const readiness = await readinessOf(db, issue)
  return readiness.ready || readiness.override ? undefined : readiness.failing.map((miss) => miss.reason).join('; ')
}

async function sprintFilter(db: SQL, projectId: string): Promise<(issue: IssueRow) => boolean> {
  if ((await findProjectSettings(db, projectId))?.mode === 'kanban') return () => true
  const active = (await listSprintRows(db, projectId)).find((sprint) => sprint.status === 'active')
  // A bug is fixed when it is assigned, sprint or not.
  return (issue) => issue.type === 'bug' || (active !== undefined && issue.sprintId === active.id)
}

// The answer to "what is my turn" for one member of a project.
export async function readMyWork(db: SQL, scope: IssueScope, actor: Actor) {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const unreadNotifications = await countUnreadNotifications(db, actor.userId)
  if (roles.workspaceRole === 'viewer') return { items: [] as WorkItem[], outsideSprint: 0, unreadNotifications }

  const issues = await listIssues(db, scope.projectId, { includeDrafts: roles.isApprover, viewerId: actor.userId })
  const work = issues.filter((issue) => issue.type === 'task' || issue.type === 'bug')
  const all = new Map(issues.map((issue) => [issue.id, issue]))
  const mine = work.filter((issue) => issue.assigneeId === actor.userId && open(issue))
  const inSprint = await sprintFilter(db, scope.projectId)
  const own: WorkItem[] = []
  for (const issue of mine.filter(inSprint)) {
    const blocked = await blockedReason(db, issue, all)
    own.push({ code: codeOf(issue), title: issue.title, type: issue.type as 'task' | 'bug', status: issue.status, action: OWN_ACTIONS[issue.status ?? 'todo'], ...(blocked ? { blocked } : {}) })
  }

  const items = [...epicWork(await listWorkEpics(db, scope.projectId), roles, actor.userId), ...queueWork(work, roles), ...own]
  // Someone with two roles may be told the same thing twice.
  const unique = [...new Map(items.map((item) => [`${item.code} ${item.action}`, item])).values()]
  return { items: unique, outsideSprint: mine.length - own.length, unreadNotifications }
}
