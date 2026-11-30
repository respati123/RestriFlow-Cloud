import type {
  Issue,
  IssuePriority,
  IssueStatus,
  IssueType,
  MemberOption,
  SprintWithIssues,
  TicketRole,
} from '../models/portal.model'

export type ProjectSubTab =
  | 'issues'
  | 'board'
  | 'backlog'
  | 'specs'
  | 'productFlow'
  | 'timeline'
  | 'reports'
  | 'releases'
  | 'settings'

export type IssueQuickPreset = 'all' | 'mine' | 'active' | 'unassigned' | 'high_priority'
export type IssueGroupBy = 'status' | 'epic' | 'priority' | 'assignee' | 'none'
export type IssueDisplayMode = 'list' | 'board'
export type BoardColumnKey = 'todo' | 'in_progress' | 'in_review' | 'done'

export interface ProjectIssueFilters {
  preset?: IssueQuickPreset
  type?: 'all' | 'story' | 'task' | 'bug'
  role?: 'all' | TicketRole
  epicId?: string
  priority?: 'all' | IssuePriority
  status?: 'all' | BoardColumnKey
  search?: string
}

export interface IssueGroup {
  key: string
  kind: 'status' | 'epic' | 'priority' | 'assignee' | 'none'
  label: string
  boardColumn?: BoardColumnKey
  priority?: IssuePriority
  epic?: Issue | null
  assigneeId?: string | null
  issues: Issue[]
}

export const BOARD_COLUMN_ORDER: BoardColumnKey[] = ['todo', 'in_progress', 'in_review', 'done']
const PRIORITY_ORDER: IssuePriority[] = ['urgent', 'high', 'medium', 'low']

export function boardColumnFor(status: IssueStatus | null): BoardColumnKey {
  if (status === 'done') return 'done'
  if (status === 'in_review' || status === 'in_qa') return 'in_review'
  if (status === 'in_progress') return 'in_progress'
  return 'todo'
}

export function nextBoardStatusForDrop(type: IssueType, column: BoardColumnKey): IssueStatus {
  if (type === 'story') {
    if (column === 'todo') return 'ready'
    if (column === 'in_review') return 'in_qa'
    return column
  }
  return column
}

export function dedupeWorkIssues(lists: ReadonlyArray<ReadonlyArray<Issue>>): Issue[] {
  const map = new Map<string, Issue>()
  for (const list of lists) {
    for (const issue of list) {
      if (issue.type === 'epic') continue
      map.set(issue.id, issue)
    }
  }
  return Array.from(map.values())
}

export function filterProjectIssues(
  issues: ReadonlyArray<Issue>,
  filters: ProjectIssueFilters,
  currentUserId?: string,
): Issue[] {
  const preset = filters.preset ?? 'all'
  const needle = (filters.search ?? '').trim().toLowerCase()

  return issues.filter(issue => {
    if (issue.type === 'epic') return false

    if (preset === 'mine' && (!currentUserId || issue.assigneeId !== currentUserId)) return false
    if (preset === 'unassigned' && issue.assigneeId !== null) return false
    if (preset === 'active') {
      const col = boardColumnFor(issue.status)
      if (col !== 'in_progress' && col !== 'in_review') return false
    }
    if (preset === 'high_priority' && issue.priority !== 'urgent' && issue.priority !== 'high') return false

    if (filters.type && filters.type !== 'all' && issue.type !== filters.type) return false
    if (filters.role && filters.role !== 'all' && issue.role !== filters.role) return false
    if (filters.epicId && filters.epicId !== 'all' && issue.parentId !== filters.epicId) return false
    if (filters.priority && filters.priority !== 'all' && issue.priority !== filters.priority) return false
    if (filters.status && filters.status !== 'all' && boardColumnFor(issue.status) !== filters.status) return false

    if (needle) {
      const matchesText =
        issue.title.toLowerCase().includes(needle) ||
        issue.key.toLowerCase().includes(needle) ||
        (issue.ticketCode?.toLowerCase().includes(needle) ?? false)
      if (!matchesText) return false
    }

    return true
  })
}

export function groupProjectIssues(
  issues: ReadonlyArray<Issue>,
  groupBy: IssueGroupBy,
  epics: ReadonlyArray<Issue>,
  members: ReadonlyArray<MemberOption>,
): IssueGroup[] {
  if (groupBy === 'none') {
    return [{ key: 'all', kind: 'none', label: 'All', issues: [...issues] }]
  }

  if (groupBy === 'status') {
    const statusOrder: BoardColumnKey[] = ['in_progress', 'in_review', 'todo', 'done']
    return statusOrder
      .map(col => ({
        key: col,
        kind: 'status' as const,
        label: col,
        boardColumn: col,
        issues: issues.filter(issue => boardColumnFor(issue.status) === col),
      }))
      .filter(group => group.issues.length > 0)
  }

  if (groupBy === 'priority') {
    return PRIORITY_ORDER
      .map(priority => ({
        key: priority,
        kind: 'priority' as const,
        label: priority,
        priority,
        issues: issues.filter(issue => issue.priority === priority),
      }))
      .filter(group => group.issues.length > 0)
  }

  if (groupBy === 'epic') {
    const groups: IssueGroup[] = []
    for (const epic of epics) {
      const matching = issues.filter(issue => issue.parentId === epic.id)
      if (matching.length > 0) {
        groups.push({
          key: epic.id,
          kind: 'epic',
          label: `${epic.featureCode ?? epic.key} · ${epic.title}`,
          epic,
          issues: matching,
        })
      }
    }
    const epicIds = new Set(epics.map(e => e.id))
    const unparented = issues.filter(issue => !issue.parentId || !epicIds.has(issue.parentId))
    if (unparented.length > 0) {
      groups.push({
        key: 'no_epic',
        kind: 'epic',
        label: 'no_epic',
        epic: null,
        issues: unparented,
      })
    }
    return groups
  }

  // assignee grouping
  const groups: IssueGroup[] = []
  const byAssignee = new Map<string, Issue[]>()
  const unassigned: Issue[] = []
  for (const issue of issues) {
    if (!issue.assigneeId) {
      unassigned.push(issue)
    } else {
      const bucket = byAssignee.get(issue.assigneeId) ?? []
      bucket.push(issue)
      byAssignee.set(issue.assigneeId, bucket)
    }
  }
  const memberById = new Map(members.map(m => [m.id, m.email]))
  for (const [assigneeId, bucket] of byAssignee.entries()) {
    groups.push({
      key: assigneeId,
      kind: 'assignee',
      label: memberById.get(assigneeId) ?? bucket[0]?.assigneeEmail ?? assigneeId,
      assigneeId,
      issues: bucket,
    })
  }
  if (unassigned.length > 0) {
    groups.push({
      key: 'unassigned',
      kind: 'assignee',
      label: 'unassigned',
      assigneeId: null,
      issues: unassigned,
    })
  }
  return groups
}

export function computeEpicProgress(epicId: string, issues: ReadonlyArray<Issue>) {
  const children = issues.filter(issue => issue.type !== 'epic' && issue.parentId === epicId)
  const total = children.length
  const done = children.filter(issue => boardColumnFor(issue.status) === 'done').length
  const inProgress = children.filter(issue => {
    const col = boardColumnFor(issue.status)
    return col === 'in_progress' || col === 'in_review'
  }).length
  const todo = total - done - inProgress
  const percent = total > 0 ? Math.round((done / total) * 100) : 0
  return { total, done, inProgress, todo, percent }
}

export function computeSprintProgress(sprint: SprintWithIssues) {
  const total = sprint.issues.length
  const done = sprint.issues.filter(issue => boardColumnFor(issue.status) === 'done').length
  const pointsTotal = sprint.issues.reduce((sum, issue) => sum + (issue.points ?? 0), 0)
  const pointsDone = sprint.issues
    .filter(issue => boardColumnFor(issue.status) === 'done')
    .reduce((sum, issue) => sum + (issue.points ?? 0), 0)
  const percent = total > 0 ? Math.round((done / total) * 100) : 0
  return { total, done, pointsTotal, pointsDone, percent }
}

// Runs create unless the same request already created something, and remembers the result for a retry.
export async function createOnce<T>(
  memo: { current: { request: string; issue: T } | null },
  request: string,
  create: () => Promise<T>,
): Promise<T> {
  if (memo.current?.request === request) return memo.current.issue
  const issue = await create()
  memo.current = { request, issue }
  return issue
}
