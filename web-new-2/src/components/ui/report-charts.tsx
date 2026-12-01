import { useState, type ReactNode } from 'react'
import {
  formatShortDate,
  niceYAxisTicks,
} from '@/features/portal/utils/project-reports.utils'
import type {
  CumulativeFlowPoint,
  SprintBurndownDay,
  VelocitySprint,
} from '@/features/portal/models/portal.model'

const VB_W = 720
const VB_H = 260
const PAD = { top: 16, right: 18, bottom: 32, left: 42 }
const PLOT_W = VB_W - PAD.left - PAD.right
const PLOT_H = VB_H - PAD.top - PAD.bottom

function plotX(index: number, count: number): number {
  if (count <= 1) return PAD.left + PLOT_W / 2
  return PAD.left + (index / (count - 1)) * PLOT_W
}

function plotY(value: number, maxVal: number): number {
  const ratio = maxVal > 0 ? Math.max(0, Math.min(1, value / maxVal)) : 0
  return PAD.top + PLOT_H - ratio * PLOT_H
}

function bandX(index: number, count: number): { x: number; width: number; center: number } {
  const step = count > 0 ? PLOT_W / count : PLOT_W
  const x = PAD.left + index * step
  return { x, width: step, center: x + step / 2 }
}

function pickLabelStep(count: number, maxLabels = 7): number {
  return Math.max(1, Math.ceil(count / maxLabels))
}

function ChartGrid({ ticks, maxVal }: { ticks: number[]; maxVal: number }) {
  return (
    <g>
      {ticks.map(tick => {
        const y = plotY(tick, maxVal)
        return (
          <g key={tick}>
            <line
              x1={PAD.left}
              y1={y}
              x2={VB_W - PAD.right}
              y2={y}
              stroke="var(--border)"
              strokeDasharray={tick === 0 ? undefined : '3 3'}
              strokeWidth={1}
            />
            <text
              x={PAD.left - 8}
              y={y}
              textAnchor="end"
              dominantBaseline="central"
              fontSize={11}
              fill="var(--muted-foreground)"
            >
              {tick}
            </text>
          </g>
        )
      })}
    </g>
  )
}

function ChartFrame({
  legend,
  tooltip,
  hoverFraction,
  ariaLabel,
  empty,
  emptyLabel,
  children,
}: {
  legend: Array<{ label: string; color: string; dashed?: boolean }>
  tooltip: ReactNode
  hoverFraction: number | null
  ariaLabel: string
  empty?: boolean
  emptyLabel?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-end gap-4 text-xs text-muted-foreground">
        {legend.map(item => (
          <div key={item.label} className="flex items-center gap-1.5">
            {item.dashed ? (
              <svg width="16" height="8" aria-hidden="true">
                <line x1="0" y1="4" x2="16" y2="4" stroke={item.color} strokeWidth="2" strokeDasharray="4 2" />
              </svg>
            ) : (
              <span className="size-2.5 rounded-xs" style={{ backgroundColor: item.color }} />
            )}
            <span>{item.label}</span>
          </div>
        ))}
      </div>

      {empty ? (
        <div className="flex h-56 items-center justify-center rounded-md border border-dashed border-border text-sm text-muted-foreground">
          {emptyLabel}
        </div>
      ) : (
        <div className="relative w-full">
          <svg
            viewBox={`0 0 ${VB_W} ${VB_H}`}
            className="h-auto w-full overflow-visible select-none"
            role="img"
            aria-label={ariaLabel}
          >
            {children}
          </svg>
          {tooltip && hoverFraction !== null && (
            <div
              className="pointer-events-none absolute top-2 z-20 min-w-36 rounded-md border border-border bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md"
              style={
                hoverFraction > 0.62
                  ? { right: `${Math.max(4, (1 - hoverFraction) * 90 + 4)}%` }
                  : { left: `${Math.min(72, hoverFraction * 90 + 8)}%` }
              }
            >
              {tooltip}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export interface BurndownChartProps {
  days: SprintBurndownDay[]
  idealLabel: string
  remainingLabel: string
  emptyLabel: string
  ariaLabel: string
}

export function BurndownChart({
  days,
  idealLabel,
  remainingLabel,
  emptyLabel,
  ariaLabel,
}: BurndownChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const rawMax = Math.max(
    1,
    ...days.flatMap(d => [d.ideal, d.remaining ?? 0]),
  )
  const { max, ticks } = niceYAxisTicks(rawMax)
  const labelStep = pickLabelStep(days.length)

  const idealPoints = days.map((d, i) => `${plotX(i, days.length)},${plotY(d.ideal, max)}`).join(' ')
  const actualCoords = days
    .map((d, i) => (d.remaining !== null ? { idx: i, x: plotX(i, days.length), y: plotY(d.remaining, max), val: d.remaining } : null))
    .filter((pt): pt is NonNullable<typeof pt> => pt !== null)

  const actualPolyline = actualCoords.map(pt => `${pt.x},${pt.y}`).join(' ')
  const actualArea =
    actualCoords.length > 0
      ? `M ${actualCoords[0].x} ${plotY(0, max)} ` +
        actualCoords.map(pt => `L ${pt.x} ${pt.y}`).join(' ') +
        ` L ${actualCoords[actualCoords.length - 1].x} ${plotY(0, max)} Z`
      : ''

  const hovered = hoverIdx !== null ? days[hoverIdx] ?? null : null

  return (
    <ChartFrame
      ariaLabel={ariaLabel}
      empty={days.length === 0}
      emptyLabel={emptyLabel}
      hoverFraction={hoverIdx !== null && days.length > 0 ? (days.length === 1 ? 0.5 : hoverIdx / (days.length - 1)) : null}
      legend={[
        { label: remainingLabel, color: 'var(--tone-blue)' },
        { label: idealLabel, color: 'var(--tone-slate)', dashed: true },
      ]}
      tooltip={
        hovered && (
          <div className="space-y-1">
            <div className="font-medium">{formatShortDate(hovered.date)}</div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">{remainingLabel}</span>
              <span className="font-mono font-medium">
                {hovered.remaining !== null ? `${hovered.remaining} pts` : '—'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">{idealLabel}</span>
              <span className="font-mono">{`${hovered.ideal} pts`}</span>
            </div>
          </div>
        )
      }
    >
      <ChartGrid ticks={ticks} maxVal={max} />

      {actualArea && <path d={actualArea} fill="var(--tone-blue)" fillOpacity={0.1} />}

      {days.length > 1 && (
        <polyline
          fill="none"
          stroke="var(--tone-slate)"
          strokeWidth={1.6}
          strokeDasharray="5 4"
          points={idealPoints}
        />
      )}

      {actualCoords.length > 1 && (
        <polyline
          fill="none"
          stroke="var(--tone-blue)"
          strokeWidth={2.4}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={actualPolyline}
        />
      )}

      {actualCoords.map(pt => (
        <circle
          key={pt.idx}
          cx={pt.x}
          cy={pt.y}
          r={hoverIdx === pt.idx ? 4.5 : 3}
          fill="var(--tone-blue)"
          stroke="var(--card)"
          strokeWidth={1.5}
        />
      ))}

      {hoverIdx !== null && days[hoverIdx] && (
        <line
          x1={plotX(hoverIdx, days.length)}
          y1={PAD.top}
          x2={plotX(hoverIdx, days.length)}
          y2={PAD.top + PLOT_H}
          stroke="var(--border)"
          strokeWidth={1}
        />
      )}

      {days.map((d, i) => {
        const showLabel = i === 0 || i === days.length - 1 || (i % labelStep === 0 && days.length - 1 - i >= labelStep)
        const { x, width } = bandX(i, days.length)
        return (
          <g key={d.date}>
            {showLabel && (
              <text
                x={plotX(i, days.length)}
                y={VB_H - 10}
                textAnchor="middle"
                fontSize={11}
                fill="var(--muted-foreground)"
              >
                {formatShortDate(d.date)}
              </text>
            )}
            <rect
              x={x}
              y={PAD.top}
              width={width}
              height={PLOT_H}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(prev => (prev === i ? null : prev))}
            />
          </g>
        )
      })}
    </ChartFrame>
  )
}

export interface VelocityChartProps {
  sprints: VelocitySprint[]
  averageCompleted: number
  committedLabel: string
  completedLabel: string
  addedLabel: string
  averageLabel: string
  emptyLabel: string
  ariaLabel: string
}

export function VelocityChart({
  sprints,
  averageCompleted,
  committedLabel,
  completedLabel,
  addedLabel,
  averageLabel,
  emptyLabel,
  ariaLabel,
}: VelocityChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const rawMax = Math.max(
    1,
    averageCompleted,
    ...sprints.flatMap(s => [s.committedPoints, s.completedPoints]),
  )
  const { max, ticks } = niceYAxisTicks(rawMax)
  const hovered = hoverIdx !== null ? sprints[hoverIdx] ?? null : null
  const avgY = plotY(averageCompleted, max)

  return (
    <ChartFrame
      ariaLabel={ariaLabel}
      empty={sprints.length === 0}
      emptyLabel={emptyLabel}
      hoverFraction={hoverIdx !== null && sprints.length > 0 ? (hoverIdx + 0.5) / sprints.length : null}
      legend={[
        { label: committedLabel, color: 'var(--tone-slate)' },
        { label: completedLabel, color: 'var(--tone-green)' },
        { label: `${averageLabel} (${averageCompleted})`, color: 'var(--tone-violet)', dashed: true },
      ]}
      tooltip={
        hovered && (
          <div className="space-y-1">
            <div className="font-medium">{hovered.name}</div>
            <div className="text-muted-foreground">{`${hovered.startsOn} → ${hovered.endsOn}`}</div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">{committedLabel}</span>
              <span className="font-mono">{`${hovered.committedPoints} pts`}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">{completedLabel}</span>
              <span className="font-mono font-medium">{`${hovered.completedPoints} pts`}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">{addedLabel}</span>
              <span className="font-mono">{`+${hovered.addedPoints} pts`}</span>
            </div>
          </div>
        )
      }
    >
      <ChartGrid ticks={ticks} maxVal={max} />

      {sprints.map((sprint, i) => {
        const { x, width, center } = bandX(i, sprints.length)
        const groupW = Math.min(54, width * 0.64)
        const barW = Math.max(8, (groupW - 4) / 2)
        const committedH = PLOT_H - (plotY(sprint.committedPoints, max) - PAD.top)
        const completedH = PLOT_H - (plotY(sprint.completedPoints, max) - PAD.top)
        const isHovered = hoverIdx === i

        return (
          <g key={sprint.sprintId}>
            {isHovered && (
              <rect
                x={x + 4}
                y={PAD.top}
                width={Math.max(0, width - 8)}
                height={PLOT_H}
                rx={4}
                fill="var(--accent)"
                fillOpacity={0.35}
              />
            )}
            <rect
              x={center - barW - 2}
              y={plotY(sprint.committedPoints, max)}
              width={barW}
              height={Math.max(committedH, sprint.committedPoints > 0 ? 2 : 0)}
              rx={3}
              fill="var(--tone-slate)"
              fillOpacity={0.45}
            />
            <rect
              x={center + 2}
              y={plotY(sprint.completedPoints, max)}
              width={barW}
              height={Math.max(completedH, sprint.completedPoints > 0 ? 2 : 0)}
              rx={3}
              fill="var(--tone-green)"
            />
            <text
              x={center}
              y={VB_H - 10}
              textAnchor="middle"
              fontSize={11}
              fill="var(--muted-foreground)"
            >
              {sprint.name.length > 14 ? `${sprint.name.slice(0, 13)}…` : sprint.name}
            </text>
            <rect
              x={x}
              y={PAD.top}
              width={width}
              height={PLOT_H}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(prev => (prev === i ? null : prev))}
            />
          </g>
        )
      })}

      {sprints.length > 0 && (
        <line
          x1={PAD.left}
          y1={avgY}
          x2={VB_W - PAD.right}
          y2={avgY}
          stroke="var(--tone-violet)"
          strokeWidth={1.8}
          strokeDasharray="5 4"
          pointerEvents="none"
        />
      )}
    </ChartFrame>
  )
}

export interface CumulativeFlowChartProps {
  points: CumulativeFlowPoint[]
  todoLabel: string
  inProgressLabel: string
  doneLabel: string
  emptyLabel: string
  ariaLabel: string
}

export function CumulativeFlowChart({
  points,
  todoLabel,
  inProgressLabel,
  doneLabel,
  emptyLabel,
  ariaLabel,
}: CumulativeFlowChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const totals = points.map(p => p.done + p.in_progress + p.todo)
  const rawMax = Math.max(1, ...totals)
  const { max, ticks } = niceYAxisTicks(rawMax)
  const labelStep = pickLabelStep(points.length)

  const buildAreaPath = (upperValues: number[], lowerValues: number[]) => {
    if (points.length === 0) return ''
    const topEdge = upperValues
      .map((v, i) => `${i === 0 ? 'M' : 'L'} ${plotX(i, points.length)} ${plotY(v, max)}`)
      .join(' ')
    const bottomEdge = [...lowerValues]
      .reverse()
      .map((v, revIdx) => {
        const i = points.length - 1 - revIdx
        return `L ${plotX(i, points.length)} ${plotY(v, max)}`
      })
      .join(' ')
    return `${topEdge} ${bottomEdge} Z`
  }

  const zeros = points.map(() => 0)
  const doneTop = points.map(p => p.done)
  const inProgTop = points.map(p => p.done + p.in_progress)
  const todoTop = points.map(p => p.done + p.in_progress + p.todo)

  const hovered = hoverIdx !== null ? points[hoverIdx] ?? null : null

  return (
    <ChartFrame
      ariaLabel={ariaLabel}
      empty={points.length === 0}
      emptyLabel={emptyLabel}
      hoverFraction={hoverIdx !== null && points.length > 0 ? (points.length === 1 ? 0.5 : hoverIdx / (points.length - 1)) : null}
      legend={[
        { label: todoLabel, color: 'var(--tone-slate)' },
        { label: inProgressLabel, color: 'var(--tone-blue)' },
        { label: doneLabel, color: 'var(--tone-green)' },
      ]}
      tooltip={
        hovered && (
          <div className="space-y-1">
            <div className="font-medium">{formatShortDate(hovered.date)}</div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">{todoLabel}</span>
              <span className="font-mono">{hovered.todo}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">{inProgressLabel}</span>
              <span className="font-mono">{hovered.in_progress}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">{doneLabel}</span>
              <span className="font-mono font-medium">{hovered.done}</span>
            </div>
          </div>
        )
      }
    >
      <ChartGrid ticks={ticks} maxVal={max} />

      {points.length > 1 && (
        <>
          <path d={buildAreaPath(todoTop, inProgTop)} fill="var(--tone-slate)" fillOpacity={0.22} />
          <path d={buildAreaPath(inProgTop, doneTop)} fill="var(--tone-blue)" fillOpacity={0.35} />
          <path d={buildAreaPath(doneTop, zeros)} fill="var(--tone-green)" fillOpacity={0.35} />
        </>
      )}

      {hoverIdx !== null && points[hoverIdx] && (
        <line
          x1={plotX(hoverIdx, points.length)}
          y1={PAD.top}
          x2={plotX(hoverIdx, points.length)}
          y2={PAD.top + PLOT_H}
          stroke="var(--foreground)"
          strokeOpacity={0.35}
          strokeWidth={1}
        />
      )}

      {points.map((p, i) => {
        const showLabel = i === 0 || i === points.length - 1 || i % labelStep === 0
        const { x, width } = bandX(i, points.length)
        return (
          <g key={p.date}>
            {showLabel && (
              <text
                x={plotX(i, points.length)}
                y={VB_H - 10}
                textAnchor="middle"
                fontSize={11}
                fill="var(--muted-foreground)"
              >
                {formatShortDate(p.date)}
              </text>
            )}
            <rect
              x={x}
              y={PAD.top}
              width={width}
              height={PLOT_H}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(prev => (prev === i ? null : prev))}
            />
          </g>
        )
      })}
    </ChartFrame>
  )
}

export interface ThroughputChartProps {
  perDay: Array<{ date: string; done: number }>
  doneLabel: string
  emptyLabel: string
  ariaLabel: string
}

export function ThroughputChart({
  perDay,
  doneLabel,
  emptyLabel,
  ariaLabel,
}: ThroughputChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)
  const rawMax = Math.max(1, ...perDay.map(d => d.done))
  const { max, ticks } = niceYAxisTicks(rawMax)
  const labelStep = pickLabelStep(perDay.length)
  const hovered = hoverIdx !== null ? perDay[hoverIdx] ?? null : null

  return (
    <ChartFrame
      ariaLabel={ariaLabel}
      empty={perDay.length === 0}
      emptyLabel={emptyLabel}
      hoverFraction={hoverIdx !== null && perDay.length > 0 ? (hoverIdx + 0.5) / perDay.length : null}
      legend={[{ label: doneLabel, color: 'var(--tone-green)' }]}
      tooltip={
        hovered && (
          <div className="space-y-1">
            <div className="font-medium">{formatShortDate(hovered.date)}</div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-muted-foreground">{doneLabel}</span>
              <span className="font-mono font-medium">{hovered.done}</span>
            </div>
          </div>
        )
      }
    >
      <ChartGrid ticks={ticks} maxVal={max} />

      {perDay.map((day, i) => {
        const { x, width, center } = bandX(i, perDay.length)
        const barW = Math.max(3, Math.min(20, width * 0.65))
        const y = plotY(day.done, max)
        const h = PLOT_H - (y - PAD.top)
        const showLabel = i === 0 || i === perDay.length - 1 || i % labelStep === 0
        return (
          <g key={day.date}>
            <rect
              x={center - barW / 2}
              y={y}
              width={barW}
              height={Math.max(h, day.done > 0 ? 2 : 0)}
              rx={2}
              fill="var(--tone-green)"
              fillOpacity={hoverIdx === i ? 1 : 0.78}
            />
            {showLabel && (
              <text
                x={center}
                y={VB_H - 10}
                textAnchor="middle"
                fontSize={11}
                fill="var(--muted-foreground)"
              >
                {formatShortDate(day.date)}
              </text>
            )}
            <rect
              x={x}
              y={PAD.top}
              width={width}
              height={PLOT_H}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(prev => (prev === i ? null : prev))}
            />
          </g>
        )
      })}
    </ChartFrame>
  )
}
