import { ScrollArea as ScrollAreaPrimitive } from 'radix-ui'
import { cn } from 'cn'
import { ScrollBar } from '@/components/ui/scroll-area'

export type TimelineTone = 'todo' | 'progress' | 'done'

export interface TimelineColumn {
  key: string
  label?: string
  weekStart?: boolean
  muted?: boolean
  today?: boolean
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
  label: string
  code?: string
  title?: string
  offset: number
  span: number
  tone: TimelineTone
  overdue?: boolean
  // Dates borrowed from the sprint draw dashed, since nobody planned them for this item.
  tentative?: boolean
  clippedStart?: boolean
  clippedEnd?: boolean
}

export interface TimelineRowGroup {
  id: string
  label: string
  meta?: string
  bars: TimelineBarItem[]
}

export interface TimelineProps {
  columns: TimelineColumn[]
  bands: TimelineBandItem[]
  groups: TimelineRowGroup[]
  todayOffset: number | null
  // Columns share the free width and never get narrower than this. Below it the timeline scrolls sideways.
  minColumnWidth: number
  labelWidth?: number
  bandsLabel: string
  emptyLabel: string
  className?: string
  onSelectBar?: (id: string) => void
}

const ROW_H = 36

const toneClass: Record<TimelineTone, string> = {
  todo: 'border-border bg-muted text-foreground',
  progress: 'border-primary bg-primary/15 text-foreground',
  done: 'border-success bg-success/15 text-muted-foreground',
}

function Timeline({
  columns,
  bands,
  groups,
  todayOffset,
  minColumnWidth,
  labelWidth = 240,
  bandsLabel,
  emptyLabel,
  className,
  onSelectBar,
}: TimelineProps) {
  const count = Math.max(columns.length, 1)
  const percent = (days: number) => `${(days / count) * 100}%`
  // A bar keeps a 2px gap on both sides and never shrinks below 8px, so a one-day item stays clickable.
  const barStyle = (offset: number, span: number) => ({
    left: `calc(${percent(offset)} + 2px)`,
    width: `max(calc(${percent(span)} - 4px), 8px)`,
  })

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
            {columns.map(column => (
              <div
                key={column.key}
                className={cn('h-full min-w-0 flex-1 basis-0 border-l border-transparent', column.muted && 'bg-muted/40', column.weekStart && 'border-border')}
              />
            ))}
            {todayOffset !== null && (
              <div className="absolute inset-y-0 z-20 w-px bg-primary" style={{ left: percent(todayOffset + 0.5) }} />
            )}
          </div>

          <div className="sticky top-0 z-30 flex border-b border-border bg-card">
            <div className="sticky left-0 z-10 shrink-0 bg-card" style={{ width: labelWidth }} />
            <div className="flex min-w-0 flex-1">
              {columns.map(column => (
                <div
                  key={column.key}
                  className={cn(
                    // A label may run into the next columns, so a week label fits over its narrow day columns.
                    'min-w-0 flex-1 basis-0 overflow-visible whitespace-nowrap px-1 py-2 text-xs text-muted-foreground',
                    column.today && 'font-medium text-primary',
                  )}
                >
                  {column.label}
                </div>
              ))}
            </div>
          </div>

          <div className="flex border-b border-border">
            <div className="sticky left-0 z-10 flex shrink-0 items-center bg-card px-3 text-xs text-muted-foreground" style={{ width: labelWidth, height: ROW_H }}>
              {bandsLabel}
            </div>
            <div className="relative min-w-0 flex-1" style={{ height: ROW_H }}>
              {bands.map(band => (
                <div
                  key={band.id}
                  className={cn(
                    'absolute top-1.5 flex h-6 items-center truncate rounded-md border px-2 text-xs',
                    band.active ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-muted/60 text-muted-foreground',
                  )}
                  style={barStyle(band.offset, band.span)}
                  title={band.label}
                >
                  {band.label}
                </div>
              ))}
            </div>
          </div>

          {groups.length === 0 && (
            <div className="sticky left-0 px-3 py-8 text-sm text-muted-foreground">{emptyLabel}</div>
          )}

          {groups.map(group => (
            <div key={group.id} role="rowgroup">
              <div className="flex border-b border-border bg-muted/30">
                <div className="sticky left-0 z-10 flex shrink-0 items-center gap-2 bg-muted px-3 text-sm font-medium text-foreground" style={{ width: labelWidth, height: ROW_H }}>
                  <span className="truncate">{group.label}</span>
                  {group.meta && <span className="shrink-0 text-xs font-normal text-muted-foreground">{group.meta}</span>}
                </div>
                <div className="flex-1" />
              </div>
              {group.bars.map(bar => (
                <div key={bar.id} className="flex border-b border-border/60" role="row">
                  <button
                    type="button"
                    className="sticky left-0 z-10 flex shrink-0 cursor-pointer items-center gap-2 bg-card px-3 text-left text-sm text-foreground outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
                    style={{ width: labelWidth, height: ROW_H }}
                    onClick={() => onSelectBar?.(bar.id)}
                  >
                    {bar.code && <span className="shrink-0 font-mono text-xs text-muted-foreground">{bar.code}</span>}
                    <span className="truncate">{bar.label}</span>
                  </button>
                  <div className="relative min-w-0 flex-1" style={{ height: ROW_H }}>
                    <button
                      type="button"
                      title={bar.title ?? bar.label}
                      onClick={() => onSelectBar?.(bar.id)}
                      className={cn(
                        'absolute top-1.5 flex h-6 cursor-pointer items-center truncate rounded-md border px-2 text-xs outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
                        toneClass[bar.tone],
                        bar.tentative && 'border-dashed',
                        bar.overdue && 'border-destructive text-destructive',
                        bar.clippedStart && 'rounded-l-none border-l-0',
                        bar.clippedEnd && 'rounded-r-none border-r-0',
                      )}
                      style={barStyle(bar.offset, bar.span)}
                    >
                      {bar.label}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar orientation="vertical" />
      <ScrollBar orientation="horizontal" />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  )
}

export { Timeline }
