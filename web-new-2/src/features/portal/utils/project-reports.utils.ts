import type { KanbanFlowMetrics, Sprint, SprintBurndown, SprintReport, VelocityReport } from '../models/portal.model'

export function pickDefaultReportSprint<T extends Pick<Sprint, 'id' | 'status' | 'startsOn' | 'endsOn' | 'closedAt'>>(
  sprints: T[],
): T | null {
  const active = sprints.find(sprint => sprint.status === 'active')
  if (active) return active

  const closed = sprints
    .filter(sprint => sprint.status === 'closed')
    .sort((a, b) => {
      const aTime = a.closedAt ?? a.endsOn
      const bTime = b.closedAt ?? b.endsOn
      return bTime.localeCompare(aTime)
    })
  if (closed.length > 0) return closed[0]

  const planned = sprints
    .filter(sprint => sprint.status === 'planned')
    .sort((a, b) => a.startsOn.localeCompare(b.startsOn))
  return planned[0] ?? sprints[0] ?? null
}

export function completionRate(completedPoints: number, committedPoints: number): number {
  if (committedPoints <= 0) return completedPoints > 0 ? 100 : 0
  return Math.round((completedPoints / committedPoints) * 100)
}

export function formatShortDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate
  const date = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]))
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export function niceYAxisTicks(maxValue: number, tickCount = 4): { max: number; ticks: number[] } {
  const safeMax = Math.max(maxValue, 1)
  const roughStep = safeMax / tickCount
  const magnitude = 10 ** Math.floor(Math.log10(roughStep))
  const residual = roughStep / magnitude
  const niceFactor = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10
  const step = Math.max(1, niceFactor * magnitude)
  const ceiling = Math.ceil(safeMax / step) * step
  const ticks: number[] = []
  for (let v = 0; v <= ceiling; v += step) {
    ticks.push(Number(v.toFixed(2)))
  }
  return { max: ceiling, ticks }
}

export function buildSprintSummaryMarkdown(report: SprintReport, burndown: SprintBurndown | null): string {
  const rate = completionRate(report.completedPoints, report.committedPoints)
  const latestRemaining = burndown
    ? [...burndown.days].reverse().find(day => day.remaining !== null)?.remaining ?? null
    : null

  const lines = [
    `## Sprint Report: ${report.sprint.name} (${report.sprint.status})`,
    `- Dates: ${report.sprint.startsOn} → ${report.sprint.endsOn}`,
    `- Committed: ${report.committedPoints} pts | Completed: ${report.completedPoints} pts (${rate}%)`,
    ...(latestRemaining !== null ? [`- Latest remaining: ${latestRemaining} pts`] : []),
    `- Breakdown: ${report.completed.length} completed, ${report.notCompleted.length} incomplete`,
    `- Scope changes after start: +${report.addedAfterStart.length} added, -${report.removedAfterStart.length} removed, ${report.pointsChanged.length} re-estimated`,
  ]
  return lines.join('\n')
}

export function buildVelocitySummaryMarkdown(velocity: VelocityReport, limit: number): string {
  const totalAdded = velocity.sprints.reduce((sum, sprint) => sum + sprint.addedPoints, 0)
  const lines = [
    `## Velocity Report (Last ${limit} closed sprints)`,
    `- Average completed: ${velocity.averageCompleted} pts`,
    `- Sprints included: ${velocity.sprints.length} | Total added after start: ${totalAdded} pts`,
    ...velocity.sprints.map(
      sprint =>
        `- ${sprint.name} (${sprint.startsOn} → ${sprint.endsOn}): committed ${sprint.committedPoints} pts, added +${sprint.addedPoints} pts, completed ${sprint.completedPoints} pts`,
    ),
  ]
  return lines.join('\n')
}

export function buildFlowSummaryMarkdown(metrics: KanbanFlowMetrics): string {
  const wipSummary = metrics.wip.byStatus
    .map(item => `${item.status}: ${item.count}${item.limit !== null ? `/${item.limit}` : ''}${item.over ? ' (OVER)' : ''}`)
    .join(', ')

  const lines = [
    `## Flow Metrics (Last ${metrics.days} days)`,
    `- Current WIP: ${metrics.wip.total}${wipSummary ? ` (${wipSummary})` : ''}`,
    `- Throughput: ${metrics.throughput.total} completed items`,
    `- Cycle time: median ${metrics.cycleTime.median}d, avg ${metrics.cycleTime.average}d, p85 ${metrics.cycleTime.p85}d (${metrics.cycleTime.count} finished)`,
    `- Average work item age: ${metrics.workItemAge.average}d`,
  ]
  return lines.join('\n')
}
