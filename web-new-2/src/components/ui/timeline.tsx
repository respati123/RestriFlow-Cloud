import { cn } from 'cn'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { ScrollArea as ScrollAreaPrimitive } from 'radix-ui'
import type * as React from 'react'
import { ScrollBar } from '@/components/ui/scroll-area'
import type { Tone } from '@/components/ui/tone'

export interface TimelineColumn {
  key: string
  // Day of the month, and the short weekday shown under it. An empty weekday prints the day alone.
  day: string
  weekday: string
  weekStart?: boolean
  weekend?: boolean
  today?: boolean
}

// A label over several day columns, such as a week range in the month scale.
export interface TimelineColumnGroup {
  key: string
  label: string
  span: number
}

export interface TimelineBandItem {
  id: string
  label: string
  offset: number
  span: number
  active?: boolean
}

export interface TimelineBarItem {
  id: string
  code?: string
  label: string
  // Spoken with the bar, so the status is not carried by color alone.
  accessibleLabel?: string
  title?: string
  offset: number
  span: number
  tone: Tone
  overdue?: boolean
  // Dates borrowed from the sprint: the bar is drawn lighter, with the icon the view passes in `leading`.
  tentative?: boolean
  clippedStart?: boolean
  clippedEnd?: boolean
  leading?: React.ReactNode
  // Shown at the end of the bar, such as the assignee's avatar.
  trailing?: React.ReactNode
}

export interface TimelineRowGroup {
  id: string
  label: React.ReactNode
  meta?: string
  bars: TimelineBarItem[]
}

export interface TimelineProps {
  columns: TimelineColumn[]
  columnGroups?: TimelineColumnGroup[]
  bands: TimelineBandItem[]
  groups: TimelineRowGroup[]
  todayOffset: number | null
  // Columns share the free width and never get narrower than this. Below it the timeline scrolls sideways.
  minColumnWidth: number
  labelWidth?: number
  bandsLabel: string
  emptyLabel: string
  overdueLabel: string
  collapsed: ReadonlySet<string>
  onToggleGroup: (id: string) => void
  // The actions menu of a row, rendered at the end of its label.
  rowMenu?: (barId: string) => React.ReactNode
  className?: string
  onSelectBar?: (id: string) => void
}

const ROW_H = 40
const LANE_H = 24

// A 15% tone fill with the full tone as border: the border clears 3:1 against the canvas, and the label stays dark
// for full text contrast while the color still says the status.
const barTone: Record<Tone, string> = {
  slate: 'border-tone-slate bg-tone-slate/15',
  blue: 'border-tone-blue bg-tone-blue/15',
  sky: 'border-tone-sky bg-tone-sky/15',
  indigo: 'border-tone-indigo bg-tone-indigo/15',
  violet: 'border-tone-violet bg-tone-violet/15',
  pink: 'border-tone-pink bg-tone-pink/15',
  red: 'border-tone-red bg-tone-red/15',
  orange: 'border-tone-orange bg-tone-orange/15',
  amber: 'border-tone-amber bg-tone-amber/15',
  green: 'border-tone-green bg-tone-green/15',
  teal: 'border-tone-teal bg-tone-teal/15',
}

// Bands that overlap in time go to separate lanes, so their labels never sit on top of each other.
function laneOf(bands: TimelineBandItem[]): { lanes: number; laneById: Map<string, number> } {
  const ends: number[] = []
  const laneById = new Map<string, number>()
  for (const band of [...bands].sort((a, b) => a.offset - b.offset)) {
    let lane = ends.findIndex((end) => end <= band.offset)
    if (lane === -1) lane = ends.length
    ends[lane] = band.offset + band.span
    laneById.set(band.id, lane)
  }
  return { lanes: Math.max(ends.length, 1), laneById }
}

function Timeline({
  columns,
  columnGroups,
  bands,
  groups,
  todayOffset,
  minColumnWidth,
  labelWidth = 300,
  bandsLabel,
  emptyLabel,
  overdueLabel,
  collapsed,
  onToggleGroup,
  rowMenu,
  className,
  onSelectBar,
}: TimelineProps) {
  const count = Math.max(columns.length, 1)
  const percent = (days: number) => `${(days / count) * 100}%`
  // A bar keeps a 3px gap on both sides and never shrinks below 10px, so a one-day item stays clickable.
  const barStyle = (offset: number, span: number) => ({
    left: `calc(${percent(offset)} + 3px)`,
    width: `max(calc(${percent(span)} - 6px), 10px)`,
  })
  const { lanes, laneById } = laneOf(bands)
  const headerHeight = columnGroups ? 64 : 52

  return (
    <ScrollAreaPrimitive.Root
      data-slot="timeline"
      type="scroll"
      scrollHideDelay={600}
      className={cn('relative overflow-hidden rounded-lg border border-border bg-card', className)}
    >
      <ScrollAreaPrimitive.Viewport className="size-full rounded-[inherit]">
        <div className="relative w-full" style={{ minWidth: labelWidth + columns.length * minColumnWidth }}>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex" style={{ left: labelWidth }} aria-hidden>
            {columns.map((column) => (
              <div
                key={column.key}
                className={cn(
                  'h-full min-w-0 flex-1 basis-0 border-l',
                  column.weekStart ? 'border-border' : 'border-border/25',
                  column.weekend && 'bg-muted/50',
                )}
              />
            ))}
            {todayOffset !== null && (
              <div className="absolute inset-y-0 z-20 w-0.5 bg-primary/70" style={{ left: percent(todayOffset + 0.5) }} />
            )}
          </div>

          <div className="sticky top-0 z-30 flex border-b border-border bg-card" style={{ height: headerHeight }}>
            <div className="sticky left-0 z-10 shrink-0 border-r border-border bg-card" style={{ width: labelWidth }} />
            <div className="flex min-w-0 flex-1 flex-col">
              {columnGroups && (
                <div className="flex h-7 border-b border-border/60">
                  {columnGroups.map((group) => (
                    <div
                      key={group.key}
                      className="flex min-w-0 items-center truncate border-l border-border px-2 text-xs/4 text-muted-foreground tabular-nums first:border-l-0"
                      style={{ flex: `${group.span} ${group.span} 0%` }}
                    >
                      {group.label}
                    </div>
                  ))}
                </div>
              )}
              <div className="flex min-h-0 flex-1">
                {columns.map((column) => (
                  <div key={column.key} className="flex min-w-0 flex-1 basis-0 items-center justify-center">
                    <div
                      className={cn(
                        'flex flex-col items-center rounded-md px-1.5 py-1',
                        column.today ? 'bg-primary text-primary-foreground' : column.weekend ? 'text-muted-foreground' : 'text-foreground',
                      )}
                    >
                      <span className={cn('font-medium tabular-nums', column.weekday ? 'text-sm/4' : 'text-xs/4')}>{column.day}</span>
                      {column.weekday && (
                        <span className={cn('text-xs/4', column.today ? 'text-primary-foreground/80' : 'text-muted-foreground')}>
                          {column.weekday}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {bands.length > 0 && (
            <div className="flex border-b border-border">
              <div
                className="sticky left-0 z-10 flex shrink-0 items-center border-r border-border bg-card px-3 text-xs/4 text-muted-foreground"
                style={{ width: labelWidth, height: lanes * LANE_H + 12 }}
              >
                {bandsLabel}
              </div>
              <div className="relative min-w-0 flex-1" style={{ height: lanes * LANE_H + 12 }}>
                {bands.map((band) => (
                  <div
                    key={band.id}
                    title={band.label}
                    className={cn(
                      'absolute flex h-5 items-center truncate rounded-md border px-2 text-xs/4',
                      band.active ? 'border-primary/50 bg-primary/10 text-foreground' : 'border-border bg-muted text-muted-foreground',
                    )}
                    style={{ ...barStyle(band.offset, band.span), top: 6 + (laneById.get(band.id) ?? 0) * LANE_H }}
                  >
                    {band.label}
                  </div>
                ))}
              </div>
            </div>
          )}

          {groups.length === 0 && <div className="sticky left-0 px-3 py-10 text-sm text-muted-foreground">{emptyLabel}</div>}

          {groups.map((group) => {
            const isCollapsed = collapsed.has(group.id)
            return (
              <div key={group.id || '__none'} role="rowgroup">
                <div className="flex border-y border-border/60 bg-muted">
                  <button
                    type="button"
                    onClick={() => onToggleGroup(group.id)}
                    aria-expanded={!isCollapsed}
                    className="sticky left-0 z-10 flex shrink-0 cursor-pointer items-center gap-2 border-r border-border bg-muted px-3 text-left text-sm/5 font-medium text-foreground outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    style={{ width: labelWidth, height: ROW_H }}
                  >
                    {isCollapsed ? (
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                    )}
                    <span className="flex min-w-0 flex-1 items-center gap-2 truncate">{group.label}</span>
                    {group.meta && <span className="shrink-0 text-xs/4 font-normal text-muted-foreground tabular-nums">{group.meta}</span>}
                  </button>
                  <div className="flex-1" />
                </div>
                {!isCollapsed &&
                  group.bars.map((bar) => (
                    <div key={bar.id} className="group/row flex border-b border-border/40 last:border-b-0" role="row">
                      <div
                        className="sticky left-0 z-10 flex shrink-0 items-center gap-1 border-r border-border bg-card pl-9 pr-1 group-hover/row:bg-muted"
                        style={{ width: labelWidth, height: ROW_H }}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectBar?.(bar.id)}
                          className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                        >
                          <span className="min-w-0 flex-1 truncate text-sm/5 text-foreground">{bar.label}</span>
                          {bar.code && <span className="shrink-0 font-mono text-xs/4 text-muted-foreground">{bar.code}</span>}
                        </button>
                        {rowMenu?.(bar.id)}
                      </div>
                      <div className="relative min-w-0 flex-1 group-hover/row:bg-muted/30" style={{ height: ROW_H }}>
                        <div className="absolute top-1 flex h-8 items-center gap-1" style={barStyle(bar.offset, bar.span)}>
                          <button
                            type="button"
                            title={bar.title ?? bar.label}
                            aria-label={bar.accessibleLabel}
                            onClick={() => onSelectBar?.(bar.id)}
                            className={cn(
                              'flex h-full min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-md border pl-2 pr-1 text-sm/5 font-medium text-foreground outline-none transition-[filter] hover:brightness-95 focus-visible:ring-[3px] focus-visible:ring-ring/50',
                              barTone[bar.tone],
                              bar.tentative && 'opacity-75',
                              bar.clippedStart && 'rounded-l-none border-l-0',
                              bar.clippedEnd && 'rounded-r-none border-r-0',
                            )}
                          >
                            {bar.leading}
                            <span className="min-w-0 flex-1 truncate text-left">{bar.label}</span>
                            {bar.trailing}
                          </button>
                          {bar.overdue && (
                            <span
                              title={overdueLabel}
                              aria-label={overdueLabel}
                              className="inline-flex size-4 shrink-0 items-center justify-center rounded-full bg-destructive text-xs font-medium leading-none text-destructive-foreground"
                            >
                              !
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            )
          })}
        </div>
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar orientation="vertical" />
      <ScrollBar orientation="horizontal" />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  )
}

export { Timeline }
