import { cn } from 'cn'
import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'

export interface EntityCardRow {
  id: string
  name: string
  detail?: string
  badges?: string[]
}

// A titled card that lists rows of a record, such as a table and its columns. Each row shows a name, a quiet detail
// (a type, for example) and optional badges (a key or a flag). The card is a display surface only; the caller owns selection.
export function EntityCard({
  title,
  detail,
  rows,
  selected = false,
  emptyLabel,
  headerAction,
  className,
  testId,
}: {
  title: string
  detail?: string
  rows: EntityCardRow[]
  selected?: boolean
  emptyLabel?: string
  headerAction?: ReactNode
  className?: string
  testId?: string
}) {
  return (
    <div
      data-testid={testId}
      data-selected={selected ? 'true' : undefined}
      className={cn(
        'flex h-full flex-col overflow-hidden rounded-lg border bg-card text-card-foreground',
        selected ? 'border-primary' : 'border-border',
        className,
      )}
    >
      <div className="flex h-12 min-w-0 items-center justify-between gap-2 border-b border-border px-3">
        <div className="flex min-w-0 flex-col">
          <span title={title} className="truncate text-sm/5 font-medium text-foreground">
            {title}
          </span>
          {detail && <span className="truncate font-mono text-xs/4 text-muted-foreground">{detail}</span>}
        </div>
        {headerAction}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden py-1">
        {rows.length === 0 && emptyLabel && <span className="px-3 py-1.5 text-xs/4 text-muted-foreground">{emptyLabel}</span>}
        {rows.map((row) => (
          <div key={row.id} data-row-id={row.id} className="flex h-7 min-w-0 items-center gap-2 px-3">
            <span title={row.name} className="min-w-0 flex-1 truncate font-mono text-xs/4 text-foreground">
              {row.name}
            </span>
            {row.detail && <span className="shrink-0 font-mono text-xs/4 text-muted-foreground">{row.detail}</span>}
            {row.badges?.map((badge) => (
              <Badge key={badge} variant="outline" className="h-5 shrink-0 px-1.5 text-[10px] font-medium">
                {badge}
              </Badge>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
