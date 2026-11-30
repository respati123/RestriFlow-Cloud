import { describe, expect, it } from 'vitest'
import type { Issue, Sprint } from '../models/portal.model'
import {
  addDays,
  buildTimeline,
  daysBetween,
  placement,
  rangeStartFor,
  shiftAnchor,
  spanOf,
  startOfWeek,
  statusCategory,
} from './timeline.utils'

let next = 1
function issue(patch: Partial<Issue>): Issue {
  const number = next++
  return {
    id: `i${number}`,
    projectId: 'p1',
    number,
    key: `PAY-${number}`,
    type: 'task',
    parentId: null,
    title: `Issue ${number}`,
    description: '',
    acceptanceCriteria: '',
    status: 'todo',
    points: null,
    priority: 'medium',
    rank: null,
    sprintId: null,
    role: null,
    assigneeId: null,
    assigneeEmail: null,
    startDate: null,
    dueDate: null,
    featureCode: null,
    ticketCode: null,
    size: null,
    isTicket: false,
    publishedAt: '2026-01-01T00:00:00Z',
    createdBy: 'u1',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    ...patch,
  } as Issue
}

const sprint: Sprint = {
  id: 's1',
  projectId: 'p1',
  name: 'Sprint 1',
  goal: '',
  startsOn: '2026-03-02',
  endsOn: '2026-03-13',
  status: 'active',
  startedAt: null,
  closedAt: null,
  createdBy: 'u1',
  createdAt: '2026-01-01T00:00:00Z',
}

describe('date math', () => {
  it('adds days and counts them across months and leap days', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2026-03-31', 1)).toBe('2026-04-01')
    expect(daysBetween('2026-03-02', '2026-03-13')).toBe(11)
  })

  it('starts a week on Monday, and keeps a few days before the anchor in view', () => {
    expect(startOfWeek('2026-03-08')).toBe('2026-03-02')
    expect(startOfWeek('2026-03-02')).toBe('2026-03-02')
    expect(rangeStartFor('2026-03-18', 'week')).toBe('2026-03-15')
    expect(rangeStartFor('2026-03-18', 'month')).toBe('2026-03-09')
  })

  it('pages a week by seven days and a month by calendar month', () => {
    expect(shiftAnchor('2026-03-18', 'week', 1)).toBe('2026-03-25')
    expect(shiftAnchor('2027-01-02', 'month', 1)).toBe('2027-02-01')
    expect(rangeStartFor(shiftAnchor('2027-01-02', 'month', 1), 'month')).not.toBe(rangeStartFor('2027-01-02', 'month'))
    expect(shiftAnchor('2027-01-31', 'month', -1)).toBe('2026-12-01')
  })

  it('maps statuses to three categories', () => {
    expect(statusCategory('ready')).toBe('todo')
    expect(statusCategory('in_qa')).toBe('in_progress')
    expect(statusCategory('done')).toBe('done')
    expect(statusCategory(null)).toBe('todo')
  })
})

describe('spanOf', () => {
  it('prefers the dates of the issue and falls back to the sprint', () => {
    expect(spanOf(issue({ startDate: '2026-03-03', dueDate: '2026-03-05' }), sprint)).toEqual({
      start: '2026-03-03',
      end: '2026-03-05',
      fromSprint: false,
    })
    expect(spanOf(issue({ dueDate: '2026-03-05' }), sprint)).toEqual({ start: '2026-03-02', end: '2026-03-05', fromSprint: true })
    expect(spanOf(issue({}), sprint)).toEqual({ start: '2026-03-02', end: '2026-03-13', fromSprint: true })
  })

  it('draws a lone date as one day, and nothing without a date', () => {
    expect(spanOf(issue({ dueDate: '2026-03-05' }), undefined)).toEqual({ start: '2026-03-05', end: '2026-03-05', fromSprint: false })
    expect(spanOf(issue({}), undefined)).toBeNull()
  })

  it('never ends before it starts', () => {
    expect(spanOf(issue({ startDate: '2026-03-20' }), sprint)).toEqual({ start: '2026-03-20', end: '2026-03-20', fromSprint: true })
  })
})

describe('placement', () => {
  it('clips a span to the visible days', () => {
    expect(placement('2026-03-03', '2026-03-05', '2026-03-02', 14)).toEqual({ offset: 1, span: 3, clippedStart: false, clippedEnd: false })
    expect(placement('2026-02-25', '2026-03-03', '2026-03-02', 14)).toEqual({ offset: 0, span: 2, clippedStart: true, clippedEnd: false })
    expect(placement('2026-03-14', '2026-03-30', '2026-03-02', 14)).toEqual({ offset: 12, span: 2, clippedStart: false, clippedEnd: true })
  })

  it('hides a span outside the days', () => {
    expect(placement('2026-02-01', '2026-03-01', '2026-03-02', 14)).toBeNull()
    expect(placement('2026-03-16', '2026-03-20', '2026-03-02', 14)).toBeNull()
  })
})

describe('buildTimeline', () => {
  const epic = issue({ type: 'epic', status: null, featureCode: 'AUTH-001', title: 'Auth' })
  const login = issue({ parentId: epic.id, sprintId: 's1', role: 'BE', assigneeId: 'u2' })
  const late = issue({ parentId: epic.id, startDate: '2026-03-02', dueDate: '2026-03-04', status: 'in_progress' })
  const finished = issue({ startDate: '2026-03-02', dueDate: '2026-03-04', status: 'done' })
  const loose = issue({})
  const step = issue({ type: 'subtask', parentId: login.id, sprintId: 's1' })
  const issues = [epic, login, late, finished, loose, step]

  it('groups bars under their epic, lists undated work, and skips sub-tasks', () => {
    const layout = buildTimeline({ issues, sprints: [sprint], rangeStart: '2026-03-02', days: 14, today: '2026-03-06' })
    expect(layout.groups.map((group) => group.epic?.id ?? null)).toEqual([epic.id, null])
    expect(layout.groups[0].bars.map((bar) => bar.issue.id)).toEqual([login.id, late.id])
    expect(layout.unscheduled.map((item) => item.id)).toEqual([loose.id])
    expect(layout.bands).toHaveLength(1)
    expect(layout.todayOffset).toBe(4)
    expect(layout.days[0]).toMatchObject({ date: '2026-03-02', weekStart: true, weekend: false })
    expect(layout.days[5].weekend).toBe(true)
  })

  it('marks open work past its end as overdue, but not finished work', () => {
    const layout = buildTimeline({ issues, sprints: [sprint], rangeStart: '2026-03-02', days: 14, today: '2026-03-06' })
    const bars = layout.groups.flatMap((group) => group.bars)
    expect(bars.find((bar) => bar.issue.id === late.id)?.overdue).toBe(true)
    expect(bars.find((bar) => bar.issue.id === finished.id)?.overdue).toBe(false)
    expect(bars.find((bar) => bar.issue.id === login.id)?.overdue).toBe(false)
  })

  it('filters by epic, role, sprint, and assignee', () => {
    const run = (filters: Partial<{ epicId: string; assigneeId: string; role: string; sprintId: string }>) =>
      buildTimeline({
        issues,
        sprints: [sprint],
        rangeStart: '2026-03-02',
        days: 14,
        today: '2026-03-06',
        filters: { epicId: 'all', assigneeId: 'all', role: 'all', sprintId: 'all', ...filters },
      }).groups.flatMap((group) => group.bars.map((bar) => bar.issue.id))
    expect(run({ role: 'BE' })).toEqual([login.id])
    expect(run({ assigneeId: 'u2' })).toEqual([login.id])
    expect(run({ assigneeId: 'unassigned' })).not.toContain(login.id)
    expect(run({ sprintId: 's1' })).toEqual([login.id])
    expect(run({ epicId: epic.id })).toEqual([login.id, late.id])
  })
})

describe('buildTimeline by assignee', () => {
  it('groups bars by assignee with unassigned work last', () => {
    const mine = issue({ assigneeId: 'u2', assigneeEmail: 'budi@corp.test', startDate: '2026-03-02', dueDate: '2026-03-03' })
    const theirs = issue({ assigneeId: 'u1', assigneeEmail: 'ana@corp.test', startDate: '2026-03-02', dueDate: '2026-03-03' })
    const nobody = issue({ startDate: '2026-03-02', dueDate: '2026-03-03' })
    const layout = buildTimeline({
      issues: [mine, theirs, nobody],
      sprints: [],
      rangeStart: '2026-03-02',
      days: 14,
      today: '2026-03-02',
      groupBy: 'assignee',
    })
    expect(layout.groups.map((group) => group.assigneeId)).toEqual(['u1', 'u2', null])
    expect(layout.groups.every((group) => group.epic === null)).toBe(true)
  })
})
