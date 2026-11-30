import { describe, expect, it, vi } from 'vitest'
import type { Issue, MemberOption, SprintWithIssues } from '../models/portal.model'
import {
  boardColumnFor,
  computeEpicProgress,
  computeSprintProgress,
  createOnce,
  dedupeWorkIssues,
  filterProjectIssues,
  groupProjectIssues,
  nextBoardStatusForDrop,
} from './project-issues.utils'

function makeIssue(overrides: Partial<Issue> = {}): Issue {
  return {
    id: 'iss-1',
    projectId: 'proj-1',
    number: 1,
    key: 'AD-1',
    type: 'task',
    parentId: null,
    title: 'Implement auth route',
    description: '',
    acceptanceCriteria: '',
    status: 'todo',
    points: 3,
    priority: 'medium',
    rank: 100,
    sprintId: null,
    role: 'backend',
    assigneeId: null,
    assigneeEmail: null,
    startDate: null,
    dueDate: null,
    publishedAt: '2026-11-27T00:00:00Z',
    createdBy: 'u-1',
    createdAt: '2026-11-27T00:00:00Z',
    updatedAt: '2026-11-27T00:00:00Z',
    ...overrides,
  }
}

describe('project-issues.utils', () => {
  it('maps board columns and drop target statuses for task and story', () => {
    expect(boardColumnFor('todo')).toBe('todo')
    expect(boardColumnFor('in_qa')).toBe('in_review')
    expect(boardColumnFor('done')).toBe('done')

    expect(nextBoardStatusForDrop('task', 'in_review')).toBe('in_review')
    expect(nextBoardStatusForDrop('bug', 'in_progress')).toBe('in_progress')
    expect(nextBoardStatusForDrop('story', 'todo')).toBe('ready')
    expect(nextBoardStatusForDrop('story', 'in_review')).toBe('in_qa')
    expect(nextBoardStatusForDrop('story', 'done')).toBe('done')
  })

  it('dedupes work issues and excludes epics', () => {
    const epic = makeIssue({ id: 'ep-1', key: 'AD-0', type: 'epic' })
    const t1 = makeIssue({ id: 't-1', key: 'AD-1', title: 'Old' })
    const t1Updated = makeIssue({ id: 't-1', key: 'AD-1', title: 'New' })
    const b1 = makeIssue({ id: 'b-1', key: 'AD-2', type: 'bug' })

    const deduped = dedupeWorkIssues([
      [epic, t1],
      [t1Updated, b1],
    ])
    expect(deduped.map((i) => i.id)).toEqual(['t-1', 'b-1'])
    expect(deduped[0].title).toBe('New')
  })

  it('filters by quick presets, facets, and search query', () => {
    const issues = [
      makeIssue({ id: '1', key: 'AD-1', ticketCode: 'AUTH-001/BE-1', assigneeId: 'u-me', priority: 'urgent', status: 'in_progress' }),
      makeIssue({ id: '2', key: 'AD-2', type: 'bug', assigneeId: null, priority: 'high', status: 'todo', parentId: 'ep-1' }),
      makeIssue({ id: '3', key: 'AD-3', assigneeId: 'u-other', priority: 'low', status: 'done', parentId: 'ep-1' }),
    ]

    expect(filterProjectIssues(issues, { preset: 'mine' }, 'u-me').map((i) => i.id)).toEqual(['1'])
    expect(filterProjectIssues(issues, { preset: 'unassigned' }, 'u-me').map((i) => i.id)).toEqual(['2'])
    expect(filterProjectIssues(issues, { preset: 'active' }, 'u-me').map((i) => i.id)).toEqual(['1'])
    expect(filterProjectIssues(issues, { preset: 'high_priority' }, 'u-me').map((i) => i.id)).toEqual(['1', '2'])
    expect(filterProjectIssues(issues, { search: 'auth-001/be-1' }, 'u-me').map((i) => i.id)).toEqual(['1'])
    expect(filterProjectIssues(issues, { epicId: 'ep-1', type: 'bug' }, 'u-me').map((i) => i.id)).toEqual(['2'])
  })

  it('groups by status, priority, epic, and assignee cleanly', () => {
    const epics = [makeIssue({ id: 'ep-1', key: 'AD-10', featureCode: 'AUTH-001', type: 'epic', title: 'Auth' })]
    const members: MemberOption[] = [{ id: 'u-1', email: 'dev@example.com' }]
    const issues = [
      makeIssue({ id: '1', status: 'todo', priority: 'low', parentId: 'ep-1', assigneeId: 'u-1' }),
      makeIssue({ id: '2', status: 'in_progress', priority: 'urgent', parentId: null, assigneeId: null }),
    ]

    expect(groupProjectIssues(issues, 'status', epics, members).map((g) => g.key)).toEqual(['in_progress', 'todo'])
    expect(groupProjectIssues(issues, 'priority', epics, members).map((g) => g.key)).toEqual(['urgent', 'low'])
    expect(groupProjectIssues(issues, 'epic', epics, members).map((g) => g.key)).toEqual(['ep-1', 'no_epic'])
    expect(groupProjectIssues(issues, 'assignee', epics, members).map((g) => g.label)).toEqual(['dev@example.com', 'unassigned'])
  })

  it('computes epic and sprint progress metrics accurately', () => {
    const issues = [
      makeIssue({ id: '1', parentId: 'ep-1', status: 'done', points: 3 }),
      makeIssue({ id: '2', parentId: 'ep-1', status: 'in_progress', points: 5 }),
      makeIssue({ id: '3', parentId: 'ep-1', status: 'todo', points: 2 }),
      makeIssue({ id: '4', parentId: 'ep-2', status: 'done', points: 1 }),
    ]
    expect(computeEpicProgress('ep-1', issues)).toEqual({
      total: 3,
      done: 1,
      inProgress: 1,
      todo: 1,
      percent: 33,
    })

    const sprint: SprintWithIssues = {
      id: 'sp-1',
      projectId: 'proj-1',
      name: 'Sprint 1',
      goal: '',
      startsOn: '2026-11-01',
      endsOn: '2026-11-14',
      status: 'active',
      startedAt: null,
      closedAt: null,
      createdBy: 'u-1',
      createdAt: '2026-11-01T00:00:00Z',
      issues: issues.slice(0, 3),
    }
    expect(computeSprintProgress(sprint)).toEqual({
      total: 3,
      done: 1,
      pointsTotal: 10,
      pointsDone: 3,
      percent: 33,
    })
  })
})

describe('createOnce', () => {
  it('reuses the issue for the same request and creates again for another one', async () => {
    const memo: { current: { request: string; issue: string } | null } = { current: null }
    const create = vi.fn().mockResolvedValueOnce('first').mockResolvedValueOnce('second')
    expect(await createOnce(memo, 'a', create)).toBe('first')
    expect(await createOnce(memo, 'a', create)).toBe('first')
    expect(await createOnce(memo, 'b', create)).toBe('second')
    expect(create).toHaveBeenCalledTimes(2)
  })
})
