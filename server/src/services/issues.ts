import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { log } from '@/lib/logger'
import { isCalendarDate } from '@/lib/calendar-date'
import { findPlanningDocument } from '@/repositories/planning-documents.repository'
import { AppError } from '@/lib/errors/app-error'
import { type CursorKeys, cursorValues, encodeCursor, pageOf } from '@/lib/pagination'
import {
  allowedStatuses,
  ISSUE_PRIORITIES,
  ISSUE_TYPES,
  isBacklogItem,
  isPoints,
  type IssuePriority,
  type IssueRow,
  type IssueType,
  RANK_STEP,
} from '@/models/issue'
import { isFeaturePrefix, parseFeatureCode } from '@/models/feature-code'
import { parseTicketCode } from '@/models/ticket'
import { isWorkRole } from '@/models/story'
import {
  allocateIssueNumber,
  findEpicByFeatureCode,
  findIssueByTicketCode,
  findIssue,
  findIssueByNumber,
  insertIssue,
  insertStatusEvent,
  type IssuePatch,
  lastRank,
  listChildren,
  listIssues,
  listIssuesByNumber,
  nextFeatureNumber,
  updateIssueFields,
} from '@/repositories/issues.repository'
import { insertPlanningEvent, listTargetEventRows } from '@/repositories/planning-events.repository'
import { listCommentAuthorIds } from '@/repositories/planning-comments.repository'
import { findUserById } from '@/repositories/users.repository'
import { notify, type NotificationKind } from '@/services/notifications'
import { keyOwner } from '@/repositories/project-settings.repository'
import { ensureAssigneeInProject } from '@/repositories/projects.repository'
import { findReleaseRow } from '@/repositories/releases.repository'
import { findSprint, insertScopeEvent } from '@/repositories/sprints.repository'
import { tellIfReadyForQa, tellReadyForReview, tellUnblocked } from '@/services/handover'
import { holdsRole, mayAssign, type ProjectRoles, resolveProjectRoles } from '@/services/project-roles'
import { assertMayStart } from '@/services/tickets'

export interface IssueScope {
  workspaceId: string
  projectId: string
}

// A key id or agent flag means the call comes through MCP, which only drafts and moves its owner's own sub-tasks.
export interface Actor {
  userId: string
  apiKeyId?: string | null
  agent?: boolean
}

export interface CreateIssueInput {
  type: IssueType
  title: string
  description?: string
  acceptanceCriteria?: string
  parentId?: string | null
  points?: number | null
  priority?: string
  role?: string | null
  assigneeId?: string | null
  startDate?: string | null
  dueDate?: string | null
  sourceDocumentId?: string | null
  sourceVersion?: number | null
  sourceSection?: string | null
  // Epics only: the product area of the feature code, such as AUTH. Without one, the project key is used.
  featurePrefix?: string | null
}

export interface UpdateIssueInput {
  title?: string
  description?: string
  acceptanceCriteria?: string
  status?: string
  points?: number | null
  priority?: string
  parentId?: string | null
  assigneeId?: string | null
  releaseId?: string | null
  startDate?: string | null
  dueDate?: string | null
  // Epics only. A new prefix gives the epic the next free number for it.
  featurePrefix?: string
}

export const invalid = () => new AppError('ISSUE_INPUT_INVALID')
export const isAgent = (actor: Actor) => Boolean(actor.agent || actor.apiKeyId)
const isIssueType = (value: unknown): value is IssueType => (ISSUE_TYPES as readonly unknown[]).includes(value)
const hasDiscipline = (roles: ProjectRoles, discipline: string | null) => discipline !== null && holdsRole(roles, discipline)

function mayCreate(type: IssueType, roles: ProjectRoles, subtaskRole: string | null): boolean {
  if (roles.workspaceRole === 'viewer') return false
  if (type === 'bug') return roles.isPm || holdsRole(roles, 'qa')
  if (type === 'subtask') return roles.isTechLead || hasDiscipline(roles, subtaskRole)
  return roles.isPm
}

export async function createIssue(db: SQL, scope: IssueScope, actor: Actor, input: CreateIssueInput): Promise<IssueRow> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!isIssueType(input.type)) throw invalid()
  // A sub-task of a ticket is a step the engineer adds: its assignee, a member of its role, or the PM and tech lead.
  // It goes to the person who adds it unless someone else is named.
  const parentTask = input.type === 'subtask' && input.parentId ? await findIssue(db, scope.projectId, input.parentId) : undefined
  if (parentTask?.type === 'task') {
    const mayAdd = roles.workspaceRole !== 'viewer' && (roles.isApprover || parentTask.assigneeId === actor.userId || hasDiscipline(roles, parentTask.role))
    if (!mayAdd) throw new AppError('ROLE_NOT_ALLOWED')
    input = { ...input, assigneeId: input.assigneeId === undefined ? actor.userId : input.assigneeId }
  } else if (!mayCreate(input.type, roles, input.role ?? null)) throw new AppError('ROLE_NOT_ALLOWED')
  if (input.type !== 'subtask' && input.assigneeId && !mayAssign(roles, input.type)) throw new AppError('ROLE_NOT_ALLOWED')
  const id = await db.begin((tx) => insertNewIssue(tx, scope, actor, input))
  const created = (await findIssue(db, scope.projectId, id)) as IssueRow
  if (created.assigneeId) await notifyIssueChange(db, scope, actor, { ...created, assigneeId: null }, created, { assigneeId: { from: null, to: created.assigneeId } }, new Set())
  return created
}

// Checks and stores one new issue inside a transaction, and returns its id. The caller has already checked who may
// create it. A bulk creation calls this for every issue in one transaction, so it keeps all of them or none.
export async function insertNewIssue(tx: SQL, scope: IssueScope, actor: Actor, input: CreateIssueInput): Promise<string> {
  const fields = await validatedFields(tx, scope, input)
  const source = await sourceOf(tx, scope, input)
  const issueId = randomUUID()
  const rank = isBacklogItem(input.type) ? ((await lastRank(tx, scope.projectId)) ?? 0) + RANK_STEP : null
  await insertIssue(tx, {
    id: issueId,
    projectId: scope.projectId,
    number: await allocateIssueNumber(tx, scope.projectId),
    type: input.type,
    parentId: fields.parentId,
    title: fields.title,
    description: fields.description,
    acceptanceCriteria: fields.acceptanceCriteria,
    status: input.type === 'epic' ? null : input.type === 'story' ? 'draft' : 'todo',
    points: fields.points,
    priority: fields.priority,
    rank,
    role: fields.role,
    assigneeId: fields.assigneeId,
    startDate: fields.startDate,
    dueDate: fields.dueDate,
    sourceDocumentId: source.documentId,
    sourceVersion: source.version,
    sourceSection: input.sourceSection ?? null,
    // Epics and stories wait for an approver to publish them. Agents only draft, except a bug, which reaches the engineer
    // it is handed to, and the steps an engineer's agent adds under a ticket, which show right away.
    published: input.type === 'bug' || (!isAgent(actor) && (input.type === 'task' || input.type === 'subtask')) || (input.type === 'subtask' && fields.parentType === 'task'),
    createdBy: actor.userId,
    featurePrefix: fields.featurePrefix,
  })
  await logEvent(tx, scope, actor, issueId, 'issue.created', { type: input.type })
  return issueId
}

// The document an issue comes from has to be one of this workspace, at a version it has. Without a version it is the current one.
async function sourceOf(db: SQL, scope: IssueScope, input: CreateIssueInput): Promise<{ documentId: string | null; version: number | null }> {
  if (!input.sourceDocumentId) return { documentId: null, version: input.sourceVersion ?? null }
  const document = await findPlanningDocument(db, scope.workspaceId, input.sourceDocumentId)
  if (!document) throw invalid()
  const version = input.sourceVersion ?? document.currentVersion
  if (version < 1 || version > document.currentVersion) throw invalid()
  return { documentId: document.id, version }
}

export async function getIssue(db: SQL, scope: IssueScope, actor: Actor, ref: string): Promise<IssueRow> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  return loadVisible(db, scope, actor, roles, ref)
}

export async function listProjectIssues(
  db: SQL,
  scope: IssueScope,
  actor: Actor,
  filter: { type?: IssueType; sprintId?: string | null; parentId?: string },
): Promise<IssueRow[]> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  return listIssues(db, scope.projectId, { ...filter, includeDrafts: roles.isApprover, viewerId: actor.userId })
}

// The issues of a project by number, a page at a time. The cursor is the number of the last issue of the page before.
export async function listIssuePage(
  db: SQL,
  scope: IssueScope,
  actor: Actor,
  filter: { type?: IssueType; sprintId?: string | null; parentId?: string; assigneeId?: string; participantId?: string; q?: string },
  page: { limit: number; cursor: CursorKeys | null },
): Promise<{ items: IssueRow[]; nextCursor: string | null }> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  // A search by ticket code, feature code or key gives that one issue, when the caller may see it.
  if (filter.q !== undefined) {
    const found = await loadVisible(db, scope, actor, roles, filter.q.trim()).catch((error: unknown) => {
      if (error instanceof AppError && error.code === 'ISSUE_NOT_FOUND') return undefined
      throw error
    })
    return { items: found ? [found] : [], nextCursor: null }
  }
  const after = cursorValues(page.cursor, ['n'])
  if (after && !Number.isInteger(Number(after.n))) throw new AppError('PAGINATION_INVALID')
  const rows = await listIssuesByNumber(db, scope.projectId, {
    ...filter,
    includeDrafts: roles.isApprover,
    viewerId: actor.userId,
    limit: page.limit + 1,
    afterNumber: after ? Number(after.n) : null,
  })
  return pageOf(rows, page.limit, (row) => encodeCursor({ n: String(row.number) }))
}

export async function updateIssue(db: SQL, scope: IssueScope, actor: Actor, ref: string, patch: UpdateIssueInput): Promise<IssueRow> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const issue = await loadVisible(db, scope, actor, roles, ref)
  if (roles.workspaceRole === 'viewer') throw new AppError('ROLE_NOT_ALLOWED')
  const fields = await validatedPatch(db, scope, issue, patch)
  checkPermissions(issue, roles, actor, patch)
  // An agent starts a ticket, or a step of one, only once the ticket is Ready and planned.
  if (isAgent(actor) && issue.status === 'todo' && patch.status !== undefined && patch.status !== 'todo') {
    const ticket = issue.type === 'subtask' && issue.parentId ? await findIssue(db, scope.projectId, issue.parentId) : issue
    if (ticket?.type === 'task' && ticket.isTicket) await assertMayStart(db, ticket)
  }
  if (patch.status !== undefined && patch.status !== issue.status) await checkStatusRules(db, issue, patch)

  const changes = changesOf(issue, fields)
  await db.begin(async (tx) => {
    // A new prefix takes the next free number for it. The issue number lock keeps two renames from sharing one.
    const renamed = patch.featurePrefix !== undefined && patch.featurePrefix !== issue.featurePrefix
    const code = renamed ? { featurePrefix: patch.featurePrefix, featureNumber: await nextFeatureNumber(tx, scope.projectId, patch.featurePrefix as string) } : {}
    await updateIssueFields(tx, scope.projectId, issue.id, { ...fields, ...code })
    await recordPointsChange(tx, scope, actor, issue, patch.points)
    if (patch.status !== undefined && patch.status !== issue.status) {
      await recordStatus(tx, actor, issue.id, issue.status, patch.status)
      await startParentStory(tx, scope, actor, issue, patch.status)
    }
    await logEvent(tx, scope, actor, issue.id, 'issue.updated', { fields: Object.keys(patch), changes })
  })
  const updated = (await findIssue(db, scope.projectId, issue.id)) as IssueRow
  await notifyIssueChange(db, scope, actor, issue, updated, changes, await handOver(db, scope, actor, issue, updated))
  return updated
}

// The value each field had before and after an update, for the activity of the issue. Long text only says it changed.
const TRACKED_FIELDS = ['title', 'status', 'points', 'priority', 'parentId', 'assigneeId', 'startDate', 'dueDate'] as const
const TEXT_FIELDS = ['description', 'acceptanceCriteria'] as const

function changesOf(issue: IssueRow, fields: IssuePatch): Record<string, { from: unknown; to: unknown } | { changed: true }> {
  const changes: Record<string, { from: unknown; to: unknown } | { changed: true }> = {}
  for (const key of TRACKED_FIELDS) {
    const next = fields[key]
    if (next === undefined || next === issue[key]) continue
    changes[key] = { from: issue[key] ?? null, to: next ?? null }
  }
  for (const key of TEXT_FIELDS) {
    if (fields[key] !== undefined && fields[key] !== issue[key]) changes[key] = { changed: true }
  }
  return changes
}

// A ticket or bug that moves to review goes to the tech lead, a finished one to those who waited for it, and the last of an epic to QA.
async function handOver(db: SQL, scope: IssueScope, actor: Actor, before: IssueRow, after: IssueRow): Promise<Set<string>> {
  if ((after.type !== 'task' && after.type !== 'bug') || before.status === after.status) return new Set()
  const from = { ...scope, actorId: actor.userId }
  if (after.status === 'done') await tellUnblocked(db, from, { id: after.id, code: after.ticketCode ?? after.key })
  if (after.status === 'in_review') return tellReadyForReview(db, from, { id: after.id, code: after.ticketCode ?? after.key, title: after.title })
  if (after.status === 'done' && after.type === 'task' && after.parentId) await tellIfReadyForQa(db, from, after.parentId)
  return new Set()
}

// Changes worth a notification. Editing the description alone stays quiet.
const NOTIFY_FIELDS = new Set(['status', 'priority', 'assigneeId', 'dueDate', 'startDate', 'title', 'points', 'parentId'])

// Tells the people around an issue what changed: its new assignee, its previous one, its creator and everyone who
// commented on it. Only members who may open the issue hear about it, so a draft reaches only approvers and its creator.
async function notifyIssueChange(db: SQL, scope: IssueScope, actor: Actor, before: IssueRow, after: IssueRow, changes: Record<string, unknown>, told: Set<string>): Promise<void> {
  const fields = Object.keys(changes).filter((field) => NOTIFY_FIELDS.has(field))
  if (fields.length === 0) return
  try {
    const recipients = new Map<string, NotificationKind>()
    if (changes.assigneeId && after.assigneeId) recipients.set(after.assigneeId, 'issue_assigned')
    for (const id of [after.assigneeId, before.assigneeId, after.createdBy, ...(await listCommentAuthorIds(db, scope.workspaceId, after.id))]) {
      if (id && !recipients.has(id)) recipients.set(id, 'issue_updated')
    }
    for (const id of [actor.userId, ...told]) recipients.delete(id)
    if (recipients.size === 0) return
    const author = await findUserById(db, actor.userId)
    const data = {
      actor: author?.name?.trim() || author?.email.split('@')[0] || '',
      key: after.ticketCode ?? after.key,
      title: after.title,
      issueId: after.id,
      fields,
      status: after.status,
    }
    for (const [userId, kind] of recipients) {
      const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, userId).catch(() => null)
      if (!roles || roles.viaAdmin) continue
      if (!after.publishedAt && !roles.isApprover && after.createdBy !== userId) continue
      await notify(db, userId, kind, `/w/${scope.workspaceId}/projects?project=${scope.projectId}&issue=${after.id}`, data)
    }
  } catch (error) {
    log().error('notification.issue_change_failed', { error })
  }
}

const ACTIVITY_LIMIT = 200

// What happened to an issue, newest first. Whoever may open the issue may read it.
export async function listIssueActivity(db: SQL, scope: IssueScope, actor: Actor, ref: string) {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const issue = await loadVisible(db, scope, actor, roles, ref)
  const rows = await listTargetEventRows(db, scope.workspaceId, 'issue', issue.id, ACTIVITY_LIMIT)
  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    details: row.details,
    createdAt: row.createdAt,
    actor: { id: row.actorId, email: row.actorEmail, name: row.actorName },
    agentKeyName: row.apiKeyName,
  }))
}

// An issue is found by its id or by its key, such as PARI-12. A draft is hidden from members who may not see it.
export async function loadVisible(db: SQL, scope: IssueScope, actor: Actor, roles: ProjectRoles, ref: string): Promise<IssueRow> {
  // An epic also opens by its feature code, such as AUTH-001. A code that names no epic is read as an issue key.
  // A ticket opens by its ticket code, such as AUTH-001-BE-2.
  const ticketCode = parseTicketCode(ref)
  const ticket = ticketCode ? await findIssueByTicketCode(db, scope.projectId, ticketCode) : undefined
  const code = ticket ? null : parseFeatureCode(ref)
  const epic = ticket ?? (code ? await findEpicByFeatureCode(db, scope.projectId, code.prefix, code.number) : undefined)
  const keyed = epic ? null : /^([A-Za-z]+)-(\d+)$/.exec(ref)
  const issue = epic ?? (keyed ? await findIssueByNumber(db, scope.projectId, Number(keyed[2])) : await findIssue(db, scope.projectId, ref))
  if (!issue) throw new AppError('ISSUE_NOT_FOUND')
  // A key the project had before still opens its issues.
  if (keyed && issue.key.toLowerCase() !== ref.toLowerCase() && (await keyOwner(db, scope.workspaceId, keyed[1].toUpperCase())) !== scope.projectId) {
    throw new AppError('ISSUE_NOT_FOUND')
  }
  if (!issue.publishedAt && !roles.isApprover && issue.createdBy !== actor.userId) throw new AppError('ISSUE_NOT_FOUND')
  return issue
}

async function validatedFields(db: SQL, scope: IssueScope, input: CreateIssueInput) {
  const title = text(input.title, 1, 180)
  const description = text(input.description ?? '', 0, 8000)
  const acceptanceCriteria = text(input.acceptanceCriteria ?? '', 0, 8000)
  const priority = priorityOf(input.priority ?? 'medium')
  const points = input.points ?? null
  if (points !== null && (!isBacklogItem(input.type) || !isPoints(points))) throw invalid()
  const startDate = dueDateOf(input.startDate ?? null)
  const dueDate = dueDateOf(input.dueDate ?? null)
  checkDateOrder(startDate, dueDate)
  const assigneeId = input.assigneeId ?? null
  if (!(await ensureAssigneeInProject(db, scope.workspaceId, scope.projectId, assigneeId))) throw invalid()

  const role = input.role ?? null
  const parentId = input.parentId ?? null
  const parent = await checkParent(db, scope, input.type, parentId)
  // A sub-task of a story names its role. A sub-task of a task, and a task, may name one. Nothing else carries a role.
  const roleRule = input.type === 'subtask' ? (parent?.type === 'story' ? 'required' : 'optional') : input.type === 'task' ? 'optional' : 'none'
  if (roleRule === 'required' ? !isWorkRole(role) : roleRule === 'optional' ? role !== null && !isWorkRole(role) : role !== null) throw invalid()
  const featurePrefix = input.featurePrefix ?? null
  if (featurePrefix !== null && (input.type !== 'epic' || !isFeaturePrefix(featurePrefix))) throw invalid()
  return { title, description, acceptanceCriteria, priority, points, startDate, dueDate, assigneeId, role, parentId, featurePrefix, parentType: parent?.type ?? null }
}

// Story, task, and bug hang under an epic or stand alone. A sub-task needs a story, task, or bug. An epic has no parent.
async function checkParent(db: SQL, scope: IssueScope, type: IssueType, parentId: string | null): Promise<IssueRow | undefined> {
  if (type === 'epic' ? parentId !== null : type === 'subtask' && parentId === null) throw invalid()
  if (parentId === null) return undefined
  const parent = await findIssue(db, scope.projectId, parentId)
  const parentTypes: IssueType[] = type === 'subtask' ? ['story', 'task', 'bug'] : ['epic']
  if (!parent || !parentTypes.includes(parent.type)) throw invalid()
  return parent
}

async function validatedPatch(db: SQL, scope: IssueScope, issue: IssueRow, patch: UpdateIssueInput): Promise<IssuePatch> {
  if (patch.status !== undefined && !(allowedStatuses(issue.type) as readonly string[]).includes(patch.status)) {
    throw new AppError('ISSUE_STATUS_NOT_ALLOWED')
  }
  if (patch.points !== undefined && patch.points !== null && (!isBacklogItem(issue.type) || !isPoints(patch.points))) throw invalid()
  if (patch.points === null && !isBacklogItem(issue.type)) throw invalid()
  if (patch.parentId !== undefined) {
    if (!isBacklogItem(issue.type)) throw invalid()
    await checkParent(db, scope, issue.type, patch.parentId)
  }
  if (patch.assigneeId && !(await ensureAssigneeInProject(db, scope.workspaceId, scope.projectId, patch.assigneeId))) throw invalid()
  if (patch.releaseId !== undefined) {
    if (!isBacklogItem(issue.type)) throw invalid()
    if (issue.releaseId && patch.releaseId !== issue.releaseId) {
      const currentRel = await findReleaseRow(db, scope.projectId, issue.releaseId)
      // Archiving keeps releasedAt and reopening clears it, so a release that shipped stays locked in the archive.
      if (currentRel?.releasedAt) throw new AppError('RELEASE_NOT_EDITABLE')
    }
    if (patch.releaseId !== null) {
      const nextRel = await findReleaseRow(db, scope.projectId, patch.releaseId)
      if (!nextRel) throw new AppError('RELEASE_NOT_FOUND')
      if (nextRel.status !== 'planned') throw new AppError('RELEASE_NOT_EDITABLE')
    }
  }
  if (patch.featurePrefix !== undefined && (issue.type !== 'epic' || !isFeaturePrefix(patch.featurePrefix))) throw invalid()
  const startDate = patch.startDate === undefined ? undefined : dueDateOf(patch.startDate)
  const dueDate = patch.dueDate === undefined ? undefined : dueDateOf(patch.dueDate)
  checkDateOrder(startDate === undefined ? issue.startDate : startDate, dueDate === undefined ? issue.dueDate : dueDate)
  return {
    title: patch.title === undefined ? undefined : text(patch.title, 1, 180),
    description: patch.description === undefined ? undefined : text(patch.description, 0, 8000),
    acceptanceCriteria: patch.acceptanceCriteria === undefined ? undefined : text(patch.acceptanceCriteria, 0, 8000),
    status: patch.status,
    points: patch.points,
    priority: patch.priority === undefined ? undefined : priorityOf(patch.priority),
    parentId: patch.parentId,
    assigneeId: patch.assigneeId,
    releaseId: patch.releaseId,
    startDate,
    dueDate,
  }
}

// Who moves an item. The tech lead finishes a ticket or a bug. Its assignee takes it up to review. QA sends a bug back.
function mayMove(issue: IssueRow, roles: ProjectRoles, actor: Actor, next: string): boolean {
  const mine = issue.assigneeId === actor.userId
  if (issue.type === 'story') {
    const qa = hasDiscipline(roles, 'qa')
    return (roles.isApprover || qa) && (next !== 'done' || roles.isPm || qa)
  }
  if (issue.type === 'subtask') return roles.isApprover || mine || hasDiscipline(roles, issue.role)
  if (roles.isTechLead) return true
  if (next === 'done') return false
  const retest = issue.type === 'bug' && next === 'todo' && holdsRole(roles, 'qa')
  return retest || (mine && issue.status !== 'done')
}

export function checkPermissions(issue: IssueRow, roles: ProjectRoles, actor: Actor, patch: UpdateIssueInput): void {
  const mine = issue.assigneeId === actor.userId
  const subtask = issue.type === 'subtask'
  const matchingSubtask = subtask && hasDiscipline(roles, issue.role)
  const editsContent = roles.isPm || matchingSubtask || (subtask && roles.isTechLead) || (issue.type === 'bug' && holdsRole(roles, 'qa'))

  // The PM owns the product areas, so only the PM renames the code of a feature (owner may also do so via MCP).
  if (patch.featurePrefix !== undefined && (!roles.isPm || (isAgent(actor) && roles.workspaceRole !== 'owner'))) throw new AppError('ROLE_NOT_ALLOWED')
  if (patch.releaseId !== undefined && !roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  if (patch.status !== undefined && patch.status !== issue.status) {
    // Non-owner agent keys move a ticket, a bug, or a sub-task assigned to their owner. Stories stay with people.
    const agentMay = issue.type === 'task' || issue.type === 'bug' || (subtask && mine)
    if (isAgent(actor) && roles.workspaceRole !== 'owner' && !agentMay) throw new AppError('ISSUE_AGENT_FORBIDDEN')
    if (!mayMove(issue, roles, actor, patch.status)) throw new AppError('ROLE_NOT_ALLOWED')
  }
  const content = [patch.title, patch.description, patch.acceptanceCriteria, patch.priority, patch.parentId, patch.startDate, patch.dueDate]
  if (content.some((value) => value !== undefined) && !editsContent) throw new AppError('ROLE_NOT_ALLOWED')
  if (patch.assigneeId !== undefined && patch.assigneeId !== issue.assigneeId) {
    // A sub-task is a step of an engineer: they may take it or hand their own back.
    const selfAssign = patch.assigneeId === actor.userId || (patch.assigneeId === null && mine)
    if (!(subtask ? editsContent || selfAssign : mayAssign(roles, issue.type))) throw new AppError('ROLE_NOT_ALLOWED')
  }
}

async function checkStatusRules(db: SQL, issue: IssueRow, patch: UpdateIssueInput): Promise<void> {
  if (issue.type === 'story' && patch.status === 'ready') {
    const criteria = patch.acceptanceCriteria ?? issue.acceptanceCriteria
    if (criteria.trim() === '' || !issue.designApprovedAt) throw new AppError('ISSUE_NOT_READY')
  }
  if (patch.status === 'done' && issue.type !== 'subtask') {
    const open = (await listChildren(db, issue.id)).filter((child) => child.type === 'subtask' && child.status !== 'done')
    if (open.length > 0) throw new AppError('ISSUE_SUBTASKS_OPEN', { details: { subtasks: open.map((child) => child.key) } })
  }
}

// A new estimate on an item in an open sprint is scope history. The sprint report reads it.
async function recordPointsChange(tx: SQL, scope: IssueScope, actor: Actor, issue: IssueRow, next: number | null | undefined): Promise<void> {
  if (next === undefined || next === issue.points || !issue.sprintId) return
  const sprint = await findSprint(tx, scope.projectId, issue.sprintId)
  if (!sprint || sprint.status === 'closed') return
  await insertScopeEvent(tx, {
    id: randomUUID(),
    sprintId: sprint.id,
    issueId: issue.id,
    action: 'points_changed',
    pointsBefore: issue.points,
    pointsAfter: next,
    afterStart: sprint.status === 'active',
    overrideReason: null,
    actorId: actor.userId,
  })
}

// The first sub-task to leave todo moves a Ready story or a To Do task to In Progress.
async function startParentStory(tx: SQL, scope: IssueScope, actor: Actor, issue: IssueRow, nextStatus: string): Promise<void> {
  if (issue.type !== 'subtask' || issue.status !== 'todo' || nextStatus === 'todo' || !issue.parentId) return
  const parent = await findIssue(tx, scope.projectId, issue.parentId)
  if (!parent) return
  const shouldStart = (parent.type === 'story' && parent.status === 'ready') || (parent.type === 'task' && parent.status === 'todo')
  if (!shouldStart) return
  await updateIssueFields(tx, scope.projectId, parent.id, { status: 'in_progress' })
  await recordStatus(tx, actor, parent.id, parent.status, 'in_progress')
}

const recordStatus = (tx: SQL, actor: Actor, issueId: string, from: string | null, to: string) =>
  insertStatusEvent(tx, { id: randomUUID(), issueId, fromStatus: from, toStatus: to, actorId: actor.userId, apiKeyId: actor.apiKeyId ?? null })

export const logEvent = (tx: SQL, scope: IssueScope, actor: Actor, issueId: string, action: string, details: Record<string, unknown>) =>
  insertPlanningEvent(tx, { workspaceId: scope.workspaceId, actorId: actor.userId, apiKeyId: actor.apiKeyId ?? null, targetKind: 'issue', targetId: issueId, action, details })

function text(value: unknown, min: number, max: number): string {
  if (typeof value !== 'string') throw invalid()
  const trimmed = value.trim()
  if (trimmed.length < min || trimmed.length > max) throw invalid()
  return trimmed
}

function priorityOf(value: unknown): IssuePriority {
  if (!(ISSUE_PRIORITIES as readonly unknown[]).includes(value)) throw invalid()
  return value as IssuePriority
}

function checkDateOrder(startDate: string | null, dueDate: string | null): void {
  if (startDate !== null && dueDate !== null && startDate > dueDate) throw invalid()
}

function dueDateOf(value: string | null): string | null {
  if (value === null) return null
  if (!isCalendarDate(value)) throw invalid()
  return value
}
