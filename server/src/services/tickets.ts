import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import type { IssueRow } from '@/models/issue'
import { EMPTY_DETAILS, isTicketRole, mergeDetails, needsReapproval, READINESS_ITEMS, type ReadinessItem, readinessMisses, ROLE_CODES, SIZE_POINTS, START_FIELDS, startMisses, type TicketDetails } from '@/models/ticket'
import { issueTestCaseCoverage, listIssueCriteria, lockEpic } from '@/repositories/acceptance-criteria.repository'
import { blocksReach, findIssue, insertLinkRow, listIssuesByNumber, updateIssueFields } from '@/repositories/issues.repository'
import { listEpicDocumentRows } from '@/repositories/planning-documents.repository'
import { clearTicketApproval, clearTicketReadinessOverride, deleteBlockersOf, findTicketDetails, listBlockerIds, nextTicketSeq, openPointsByAssignee, saveTicketDetails, setTicketApproval, setTicketReadinessOverride } from '@/repositories/ticket-details.repository'
import { type Actor, invalid, type IssueScope, loadVisible, logEvent } from '@/services/issues'
import { resolveProjectRoles } from '@/services/project-roles'

export interface ReadinessOverride {
  by: string
  at: Date
  reason: string
}

export interface Readiness {
  ready: boolean
  failing: Array<{ item: ReadinessItem; rule: string; reason: string }>
  override: ReadinessOverride | null
  // Ready or overridden: the ticket may enter a sprint.
  startable: boolean
  // Startable, and the engineer has named the repo and the code areas: work may begin.
  canStart: boolean
  startMissing: string[]
}

export interface Ticket {
  issue: IssueRow
  details: TicketDetails
  readiness: Readiness
}

// The facts the Definition of Ready reads, gathered for one task. A task outside an epic has no spec, design or criteria.
export async function readinessOf(db: SQL, issue: IssueRow): Promise<Readiness> {
  const stored = await findTicketDetails(db, issue.id)
  const details: TicketDetails = stored ?? EMPTY_DETAILS
  const epic = issue.parentId ? await findIssue(db, issue.projectId, issue.parentId) : undefined
  const documents = epic?.type === 'epic' ? await listEpicDocumentRows(db, epic.id) : []
  const documentOf = (kind: string) => documents.find((row) => row.kind === kind)
  const criteria = await listIssueCriteria(db, issue.id)
  const spec = documentOf('spec')
  // The UI design hangs on the epic. It is stale when the spec was approved again after it.
  const uiApprovedAt = epic?.type === 'epic' ? epic.designApprovedAt : null
  const misses = readinessMisses({
    role: issue.role,
    details,
    linkedCriteria: criteria.length,
    struckCriteria: criteria.filter((row) => row.status === 'struck').length,
    specApproved: spec?.status === 'approved',
    designApproved: documentOf('design')?.status === 'approved',
    designStale: documentOf('design')?.stale ?? false,
    contractApproved: documentOf('contract')?.status === 'approved',
    uiDesignApproved: uiApprovedAt !== null,
    uiDesignStale: uiApprovedAt !== null && spec?.approvedAt != null && uiApprovedAt < spec.approvedAt,
    ...(await issueTestCaseCoverage(db, issue.id)),
    approved: Boolean(stored?.approvedAt),
    hasDependencyCycle: await blocksReach(db, issue.id, issue.id),
  })
  const ready = misses.length === 0
  const override: ReadinessOverride | null =
    stored?.readinessOverrideAt && stored.readinessOverrideReason
      ? { by: stored.readinessOverrideBy ?? '', at: stored.readinessOverrideAt, reason: stored.readinessOverrideReason }
      : null
  const startable = ready || override !== null
  const startMissing = startMisses(details)
  return {
    ready,
    failing: misses.map((miss) => ({ ...miss, rule: READINESS_ITEMS[miss.item] })),
    override,
    startable,
    canStart: startable && startMissing.length === 0,
    startMissing,
  }
}

async function ticketOf(db: SQL, issue: IssueRow): Promise<Ticket> {
  const fresh = (await findIssue(db, issue.projectId, issue.id)) as IssueRow
  const stored = await findTicketDetails(db, issue.id)
  return { issue: fresh, details: stored ?? EMPTY_DETAILS, readiness: await readinessOf(db, fresh) }
}

export async function getTicket(db: SQL, scope: IssueScope, actor: Actor, ref: string): Promise<Ticket> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const issue = await loadVisible(db, scope, actor, roles, ref)
  if (issue.type !== 'task') throw invalid()
  return ticketOf(db, issue)
}

// The PM or the tech lead writes the ticket. An agent key drafts it for its owner. A draft may be partial: the
// readiness says what is still missing. The role gives the ticket its code, and the size fills the points.
export async function saveTicket(db: SQL, scope: IssueScope, actor: Actor, ref: string, input: Record<string, unknown>): Promise<Ticket> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const issue = await loadVisible(db, scope, actor, roles, ref)
  if (!roles.isTechLead && !roles.isPm) throw new AppError('ROLE_NOT_ALLOWED')
  if (issue.type !== 'task' || !issue.parentId) throw invalid()
  const epic = await findIssue(db, scope.projectId, issue.parentId)
  if (epic?.type !== 'epic') throw invalid()
  const { role, ...fields } = input
  if (role !== undefined && !isTicketRole(role)) throw invalid()

  await db.begin(async (tx) => {
    await lockEpic(tx, epic.id)
    const stored = await findTicketDetails(tx, issue.id)
    const details = mergeDetails(stored ?? EMPTY_DETAILS, fields)
    if (!details) throw invalid()
    const nextRole = role === undefined ? issue.role : role
    const roleCode = nextRole && isTicketRole(nextRole) ? ROLE_CODES[nextRole] : null
    // A new role, or the first one, takes the next number for that role in the epic.
    const keepCode = stored?.roleCode === roleCode && stored?.epicId === epic.id
    const ticketSeq = roleCode === null ? null : keepCode ? stored?.ticketSeq ?? null : await nextTicketSeq(tx, epic.id, roleCode)
    await saveTicketDetails(tx, { ...details, issueId: issue.id, epicId: epic.id, roleCode, ticketSeq })
    if (stored?.approvedAt && needsReapproval(stored, details, issue.role, nextRole)) await clearTicketApproval(tx, issue.id)
    await updateIssueFields(tx, scope.projectId, issue.id, { role: nextRole, points: details.size ? SIZE_POINTS[details.size] : null })
    await logEvent(tx, scope, actor, issue.id, 'issue.ticket_saved', { fields: Object.keys(input) })
  })
  const current = await ticketOf(db, issue)
  // Once every readiness rule passes on its own, drop any old override so it cannot mask a later regression.
  if (current.readiness.ready && current.readiness.override) {
    await clearTicketReadinessOverride(db, issue.id)
    return ticketOf(db, issue)
  }
  return current
}

// The tech lead approves the ticket: it delivers the right thing, as the design and contract say.
export async function approveTicket(db: SQL, scope: IssueScope, actor: Actor, ref: string): Promise<Ticket> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isTechLead) throw new AppError('ROLE_NOT_ALLOWED')
  const issue = await loadVisible(db, scope, actor, roles, ref)
  if (issue.type !== 'task' || !issue.isTicket) throw invalid()
  await db.begin(async (tx) => {
    await setTicketApproval(tx, issue.id, actor.userId)
    await logEvent(tx, scope, actor, issue.id, 'issue.ticket_approved', {})
  })
  return ticketOf(db, issue)
}

// The engineer who takes the ticket names the repo and the code areas, since they know the codebase.
// Only those fields are read, so the approval stays.
export async function saveTicketPlan(db: SQL, scope: IssueScope, actor: Actor, ref: string, input: Record<string, unknown>): Promise<Ticket> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const issue = await loadVisible(db, scope, actor, roles, ref)
  if (issue.type !== 'task' || !issue.isTicket) throw invalid()
  if (issue.assigneeId !== actor.userId && !roles.isTechLead) throw new AppError('ROLE_NOT_ALLOWED')
  const plan = Object.fromEntries(START_FIELDS.filter((field) => input[field] !== undefined).map((field) => [field, input[field]]))
  await db.begin(async (tx) => {
    const stored = await findTicketDetails(tx, issue.id)
    if (!stored) throw invalid()
    const details = mergeDetails(stored, plan)
    if (!details) throw invalid()
    await saveTicketDetails(tx, { ...stored, ...details })
    await logEvent(tx, scope, actor, issue.id, 'issue.ticket_plan_saved', { fields: Object.keys(plan) })
  })
  return ticketOf(db, issue)
}

export async function getReadiness(db: SQL, scope: IssueScope, actor: Actor, ref: string): Promise<Readiness> {
  return (await getTicket(db, scope, actor, ref)).readiness
}

// The tech lead may allow a ticket to start before every readiness rule passes, with a recorded reason.
export async function setReadinessOverride(db: SQL, scope: IssueScope, actor: Actor, ref: string, reasonInput: unknown): Promise<Ticket> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isTechLead) throw new AppError('ROLE_NOT_ALLOWED')
  const issue = await loadVisible(db, scope, actor, roles, ref)
  if (issue.type !== 'task' || !issue.isTicket) throw invalid()
  const reason = typeof reasonInput === 'string' ? reasonInput.trim() : ''
  if (reason.length === 0 || reason.length > 500) throw invalid()
  await db.begin(async (tx) => {
    await setTicketReadinessOverride(tx, issue.id, actor.userId, reason)
    await logEvent(tx, scope, actor, issue.id, 'issue.readiness_override_set', { reason })
  })
  return ticketOf(db, issue)
}

export async function clearReadinessOverride(db: SQL, scope: IssueScope, actor: Actor, ref: string): Promise<Ticket> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isTechLead) throw new AppError('ROLE_NOT_ALLOWED')
  const issue = await loadVisible(db, scope, actor, roles, ref)
  if (issue.type !== 'task' || !issue.isTicket) throw invalid()
  await db.begin(async (tx) => {
    await clearTicketReadinessOverride(tx, issue.id)
    await logEvent(tx, scope, actor, issue.id, 'issue.readiness_override_cleared', {})
  })
  return ticketOf(db, issue)
}

// What a ticket depends on: the work that must finish first, as blocks links into it. The PM or the tech lead sets
// them, or an agent key for its owner while drafting the split. A link that would close a loop is refused.
export async function setTicketDependencies(db: SQL, scope: IssueScope, actor: Actor, ref: string, blockerRefs: unknown): Promise<string[]> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const issue = await loadVisible(db, scope, actor, roles, ref)
  if (!roles.isTechLead && !roles.isPm) throw new AppError('ROLE_NOT_ALLOWED')
  if (issue.type !== 'task') throw invalid()
  if (!Array.isArray(blockerRefs) || blockerRefs.length > 30 || !blockerRefs.every((value) => typeof value === 'string' && value.length > 0 && value.length <= 100)) throw invalid()
  const blockers: IssueRow[] = []
  for (const blockerRef of new Set(blockerRefs as string[])) {
    const blocker = await loadVisible(db, scope, actor, roles, blockerRef)
    if (blocker.id === issue.id || blocker.type === 'epic' || blocker.type === 'subtask') throw invalid()
    blockers.push(blocker)
  }
  const before = new Set(await listBlockerIds(db, issue.id))
  const changed = before.size !== blockers.length || blockers.some((blocker) => !before.has(blocker.id))
  await db.begin(async (tx) => {
    await deleteBlockersOf(tx, issue.id)
    for (const blocker of blockers) {
      if (await blocksReach(tx, issue.id, blocker.id)) throw new AppError('ISSUE_INPUT_INVALID', { details: { cycle: blocker.key } })
      await insertLinkRow(tx, { id: randomUUID(), fromId: blocker.id, toId: issue.id, kind: 'blocks', createdBy: actor.userId })
    }
    if (changed) await clearTicketApproval(tx, issue.id)
    await logEvent(tx, scope, actor, issue.id, 'issue.dependencies_set', { dependsOn: blockers.map((blocker) => blocker.key) })
  })
  return listBlockerIds(db, issue.id)
}

export interface EpicTicket extends Ticket {
  // The tasks it waits for, by id: blocks links into it.
  dependsOn: string[]
}

export interface EpicTickets {
  tickets: EpicTicket[]
  // The points each member carries in open work across the project, for the assignment proposal.
  load: Array<{ userId: string; points: number; count: number }>
}

const EPIC_TICKET_LIMIT = 200

// The split of an epic in one read: every task under it with its ticket fields, readiness and what it waits for.
// Drafts show to the PM and the tech lead, as everywhere else.
export async function listEpicTickets(db: SQL, scope: IssueScope, actor: Actor, epicRef: string): Promise<EpicTickets> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const epic = await loadVisible(db, scope, actor, roles, epicRef)
  if (epic.type !== 'epic') throw new AppError('ISSUE_NOT_FOUND')
  const tasks = await listIssuesByNumber(db, scope.projectId, {
    type: 'task',
    parentId: epic.id,
    includeDrafts: roles.isApprover,
    viewerId: actor.userId,
    limit: EPIC_TICKET_LIMIT,
    afterNumber: null,
  })
  const tickets: EpicTicket[] = []
  for (const task of tasks) {
    const stored = await findTicketDetails(db, task.id)
    tickets.push({ issue: task, details: stored ?? EMPTY_DETAILS, readiness: await readinessOf(db, task), dependsOn: await listBlockerIds(db, task.id) })
  }
  return { tickets, load: await openPointsByAssignee(db, scope.projectId) }
}
