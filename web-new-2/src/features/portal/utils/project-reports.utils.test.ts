import { describe, expect, it } from 'vitest'
import {
  buildFlowSummaryMarkdown,
  buildSprintSummaryMarkdown,
  buildVelocitySummaryMarkdown,
  completionRate,
  niceYAxisTicks,
  pickDefaultReportSprint,
} from './project-reports.utils'

describe('project-reports.utils', () => {
  it('picks active sprint first, otherwise latest closed, otherwise earliest planned', () => {
    const plannedLate = { id: 'p2', status: 'planned' as const, startsOn: '2026-12-10', endsOn: '2026-12-20', closedAt: null }
    const plannedEarly = { id: 'p1', status: 'planned' as const, startsOn: '2026-12-01', endsOn: '2026-12-09', closedAt: null }
    const closedOld = {
      id: 'c1',
      status: 'closed' as const,
      startsOn: '2026-10-01',
      endsOn: '2026-10-14',
      closedAt: '2026-10-14T12:00:00Z',
    }
    const closedNew = {
      id: 'c2',
      status: 'closed' as const,
      startsOn: '2026-11-01',
      endsOn: '2026-11-14',
      closedAt: '2026-11-14T12:00:00Z',
    }
    const active = { id: 'a1', status: 'active' as const, startsOn: '2026-11-15', endsOn: '2026-11-29', closedAt: null }

    expect(pickDefaultReportSprint([plannedLate, closedNew, active])?.id).toBe('a1')
    expect(pickDefaultReportSprint([plannedEarly, closedOld, closedNew])?.id).toBe('c2')
    expect(pickDefaultReportSprint([plannedLate, plannedEarly])?.id).toBe('p1')
    expect(pickDefaultReportSprint([])).toBeNull()
  })

  it('computes safe completion rates and nice Y-axis ticks', () => {
    expect(completionRate(15, 20)).toBe(75)
    expect(completionRate(0, 0)).toBe(0)
    expect(completionRate(5, 0)).toBe(100)

    const axis = niceYAxisTicks(33, 4)
    expect(axis.max).toBeGreaterThanOrEqual(33)
    expect(axis.ticks[0]).toBe(0)
    expect(axis.ticks[axis.ticks.length - 1]).toBe(axis.max)
  })

  it('formats Markdown summaries for sprint, velocity, and flow metrics', () => {
    const sprintMd = buildSprintSummaryMarkdown(
      {
        sprint: {
          id: 's1',
          projectId: 'p1',
          name: 'Sprint 4',
          goal: '',
          status: 'active',
          startsOn: '2026-11-15',
          endsOn: '2026-11-29',
          startedAt: '2026-11-15T00:00:00Z',
          closedAt: null,
          createdBy: null,
          createdAt: '2026-11-15T00:00:00Z',
        },
        committedPoints: 20,
        completedPoints: 12,
        completed: [{ id: '1', key: 'PRJ-1', title: 'Login', type: 'story', status: 'done', points: 12 }],
        notCompleted: [{ id: '2', key: 'PRJ-2', title: 'Logout', type: 'task', status: 'in_progress', points: 8 }],
        addedAfterStart: [],
        removedAfterStart: [],
        pointsChanged: [],
      },
      { sprintId: 's1', total: 20, days: [{ date: '2026-11-15', remaining: 14, ideal: 20 }] },
    )
    expect(sprintMd).toContain('## Sprint Report: Sprint 4 (active)')
    expect(sprintMd).toContain('12 pts (60%)')
    expect(sprintMd).toContain('Latest remaining: 14 pts')

    const velocityMd = buildVelocitySummaryMarkdown(
      {
        sprints: [
          {
            sprintId: 's3',
            name: 'Sprint 3',
            startsOn: '2026-11-01',
            endsOn: '2026-11-14',
            committedPoints: 20,
            addedPoints: 3,
            completedPoints: 18,
          },
        ],
        averageCompleted: 18,
      },
      6,
    )
    expect(velocityMd).toContain('Average completed: 18 pts')
    expect(velocityMd).toContain('added +3 pts')

    const flowMd = buildFlowSummaryMarkdown({
      days: 30,
      wip: { total: 4, byStatus: [{ status: 'in_progress', count: 4, limit: 3, over: true }] },
      throughput: { perDay: [], total: 9 },
      cycleTime: { count: 9, average: 2.4, median: 2, p85: 4 },
      workItemAge: { average: 3.1, oldest: [] },
      cumulativeFlow: [],
    })
    expect(flowMd).toContain('in_progress: 4/3 (OVER)')
    expect(flowMd).toContain('median 2d, avg 2.4d, p85 4d')
  })
})
