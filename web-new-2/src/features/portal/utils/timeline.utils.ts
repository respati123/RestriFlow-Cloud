import type { Issue, IssueStatus, Sprint, StatusCategory } from '../models/portal.model'

// Dates are calendar days in the form YYYY-MM-DD. The math runs in UTC so a time zone never moves a day.
const DAY_MS = 86_400_000

export type TimelineScale = 'week' | 'month'

export const SCALE_DAYS: Record<TimelineScale, number> = { week: 14, month: 56 }

export interface TimelineFilters {
  epicId: string
  assigneeId: string
  role: string
  sprintId: string
}

export const ALL_FILTERS: TimelineFilters = { epicId: 'all', assigneeId: 'all', role: 'all', sprintId: 'all' }

export interface TimelineSpan {
  start: string
  end: string
  // True when the start or the end comes from the sprint, because the issue has no date of its own.
  fromSprint: boolean
}

export interface TimelinePlacement {
  offset: number
  span: number
  clippedStart: boolean
  clippedEnd: boolean
}

export interface TimelineBar extends TimelineSpan, TimelinePlacement {
  issue: Issue
  category: StatusCategory
  overdue: boolean
}

export type TimelineGroupBy = 'epic' | 'assignee'

export interface TimelineGroup {
  // Stable key: the epic id or the assignee id, or '' for work without one.
  id: string
  epic: Issue | null
  assigneeId: string | null
  bars: TimelineBar[]
}

export interface TimelineSprintBand extends TimelinePlacement {
  sprint: Sprint
}

export interface TimelineDay {
  date: string
  weekStart: boolean
  weekend: boolean
  today: boolean
}

export interface TimelineLayout {
  days: TimelineDay[]
  bands: TimelineSprintBand[]
  groups: TimelineGroup[]
  unscheduled: Issue[]
  todayOffset: number | null
}

const parseDay = (value: string) => {
  const [year, month, day] = value.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

const formatDay = (time: number) => new Date(time).toISOString().slice(0, 10)

export function addDays(value: string, days: number): string {
  return formatDay(parseDay(value) + days * DAY_MS)
}

export function daysBetween(from: string, to: string): number {
  return Math.round((parseDay(to) - parseDay(from)) / DAY_MS)
}

export function todayString(now: Date = new Date()): string {
  return formatDay(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
}

// The Monday on or before the day.
export function startOfWeek(value: string): string {
  const weekday = new Date(parseDay(value)).getUTCDay()
  return addDays(value, -((weekday + 6) % 7))
}

// Previous or next page of the timeline. A month view moves by calendar month, since a fixed day count can stay
// inside a 29 to 31 day month.
export function shiftAnchor(anchor: string, scale: TimelineScale, direction: -1 | 1): string {
  if (scale === 'week') return addDays(anchor, direction * 7)
  const [year, month] = anchor.split('-').map(Number)
  return formatDay(Date.UTC(year, month - 1 + direction, 1))
}

// The first day shown. A few days before the anchor stay visible, so today never sits on the left edge and late work
// just before it is still on screen: three days in the week view, the previous week in the month view.
export function rangeStartFor(anchor: string, scale: TimelineScale): string {
  if (scale === 'week') return addDays(anchor, -3)
  return addDays(startOfWeek(anchor), -7)
}

export function statusCategory(status: IssueStatus | null): StatusCategory {
  if (status === 'done') return 'done'
  if (status === 'in_progress' || status === 'in_review' || status === 'in_qa') return 'in_progress'
  return 'todo'
}

// The dates of an issue. Its own start and due date win. A missing one comes from its sprint, and a lone date makes a
// one-day bar. Without any date the issue is unscheduled and gets null.
export function spanOf(issue: Issue, sprint: Sprint | undefined): TimelineSpan | null {
  const start = issue.startDate ?? sprint?.startsOn ?? issue.dueDate
  const end = issue.dueDate ?? sprint?.endsOn ?? issue.startDate
  if (!start || !end) return null
  const fromSprint = (!issue.startDate && !!sprint) || (!issue.dueDate && !!sprint)
  return { start, end: end.localeCompare(start) < 0 ? start : end, fromSprint }
}

export function placement(start: string, end: string, rangeStart: string, days: number): TimelinePlacement | null {
  const first = daysBetween(rangeStart, start)
  const last = daysBetween(rangeStart, end) + 1
  if (last <= 0 || first >= days) return null
  const offset = Math.max(first, 0)
  return { offset, span: Math.min(last, days) - offset, clippedStart: first < 0, clippedEnd: last > days }
}

export function matchesTimelineFilters(issue: Issue, filters: TimelineFilters): boolean {
  if (filters.epicId !== 'all' && issue.parentId !== filters.epicId) return false
  if (filters.role !== 'all' && issue.role !== filters.role) return false
  if (filters.sprintId !== 'all' && issue.sprintId !== filters.sprintId) return false
  if (filters.assigneeId === 'unassigned') return issue.assigneeId === null
  if (filters.assigneeId !== 'all' && issue.assigneeId !== filters.assigneeId) return false
  return true
}

// Builds what the timeline draws for the days from rangeStart. Epics head the groups and sub-tasks are left out, so
// each row is a piece of work someone delivers.
export function buildTimeline(input: {
  issues: Issue[]
  sprints: Sprint[]
  rangeStart: string
  days: number
  today: string
  filters?: TimelineFilters
  groupBy?: TimelineGroupBy
}): TimelineLayout {
  const { issues, sprints, rangeStart, days, today } = input
  const filters = input.filters ?? ALL_FILTERS
  const groupBy = input.groupBy ?? 'epic'
  const sprintById = new Map(sprints.map((sprint) => [sprint.id, sprint]))
  const epics = new Map(issues.filter((issue) => issue.type === 'epic').map((epic) => [epic.id, epic]))

  const dayList: TimelineDay[] = Array.from({ length: days }, (_, index) => {
    const date = addDays(rangeStart, index)
    const weekday = new Date(parseDay(date)).getUTCDay()
    return { date, weekStart: weekday === 1, weekend: weekday === 0 || weekday === 6, today: date === today }
  })

  const bands: TimelineSprintBand[] = []
  for (const sprint of sprints) {
    if (filters.sprintId !== 'all' && sprint.id !== filters.sprintId) continue
    const place = placement(sprint.startsOn, sprint.endsOn, rangeStart, days)
    if (place) bands.push({ sprint, ...place })
  }
  bands.sort((a, b) => a.sprint.startsOn.localeCompare(b.sprint.startsOn))

  const grouped = new Map<string, TimelineGroup>()
  const unscheduled: Issue[] = []
  for (const issue of issues) {
    if (issue.type === 'epic' || issue.type === 'subtask') continue
    if (!matchesTimelineFilters(issue, filters)) continue
    const span = spanOf(issue, issue.sprintId ? sprintById.get(issue.sprintId) : undefined)
    if (!span) {
      unscheduled.push(issue)
      continue
    }
    const place = placement(span.start, span.end, rangeStart, days)
    if (!place) continue
    const category = statusCategory(issue.status)
    const key = groupBy === 'assignee' ? (issue.assigneeId ?? '') : issue.parentId && epics.has(issue.parentId) ? issue.parentId : ''
    const group = grouped.get(key) ?? {
      id: key,
      epic: groupBy === 'epic' && key ? (epics.get(key) ?? null) : null,
      assigneeId: groupBy === 'assignee' && key ? key : null,
      bars: [],
    }
    group.bars.push({ issue, ...span, ...place, category, overdue: category !== 'done' && span.end < today })
    grouped.set(key, group)
  }

  const groups = [...grouped.values()]
  for (const group of groups) group.bars.sort((a, b) => a.start.localeCompare(b.start) || a.issue.number - b.issue.number)
  // Work without an epic or an assignee goes last; the rest sorts by epic code or by assignee email.
  const sortKey = (group: TimelineGroup) =>
    group.epic ? (group.epic.featureCode ?? group.epic.key) : (group.bars[0]?.issue.assigneeEmail ?? group.id)
  groups.sort((a, b) => {
    if (!a.id) return 1
    if (!b.id) return -1
    return sortKey(a).localeCompare(sortKey(b))
  })
  unscheduled.sort((a, b) => a.number - b.number)

  const todayIndex = daysBetween(rangeStart, today)
  return { days: dayList, bands, groups, unscheduled, todayOffset: todayIndex >= 0 && todayIndex < days ? todayIndex : null }
}
