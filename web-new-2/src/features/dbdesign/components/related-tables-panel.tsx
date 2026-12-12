import { cn } from 'cn'
import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { type MapLine, MapLines } from '@/components/ui/map-lines'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import type { Link } from '../dbdesign.docs'

// The tables a selected table points to (right) and the tables that point to it (left). Links meet in a bus, so many tables
// into one column draw one line, not one per table. Hovering a table lights its stub and its column. Picking a table moves the diagram.
export function RelatedTablesPanel({
  name,
  references,
  referencedBy,
  onOpen,
}: {
  name: string
  references: Link[]
  referencedBy: Link[]
  onOpen: (tableId: string) => void
}) {
  const { t } = useTranslation()
  const boxRef = useRef<HTMLDivElement>(null)
  const midRef = useRef<HTMLDivElement>(null)
  const chipRefs = useRef(new Map<string, HTMLElement>())
  const rowRefs = useRef(new Map<string, HTMLElement>())
  const [hover, setHover] = useState<string | null>(null)
  const [lines, setLines] = useState<Geo[]>([])
  const columns = [...new Set([...references, ...referencedBy].map((link) => link.column))]

  // Measured after layout. The panel sits in a zoomed canvas, so each rect is divided by the panel's real scale.
  useLayoutEffect(() => {
    const box = boxRef.current
    const mid = midRef.current
    if (!box || !mid) return
    const origin = box.getBoundingClientRect()
    const scale = origin.width / box.offsetWidth || 1
    const x = (px: number) => (px - origin.left) / scale
    const y = (py: number) => (py - origin.top) / scale
    const midRect = mid.getBoundingClientRect()
    const next: Geo[] = []
    for (const [links, side] of [
      [referencedBy, 'left'],
      [references, 'right'],
    ] as const) {
      const trunk = side === 'left' ? x(midRect.left) - BUS : x(midRect.right) + BUS
      const edge = side === 'left' ? x(midRect.left) : x(midRect.right)
      const chips = [...new Set(links.map((link) => link.tableId))].flatMap((tableId) => {
        const rect = chipRefs.current.get(tableId)?.getBoundingClientRect()
        return rect ? [{ tableId, x: x(side === 'left' ? rect.right : rect.left), y: y(rect.top + rect.height / 2) }] : []
      })
      const rows = [...new Set(links.map((link) => link.column))].flatMap((column) => {
        const rect = rowRefs.current.get(column)?.getBoundingClientRect()
        const tables = links.filter((link) => link.column === column).map((link) => link.tableId)
        return rect ? [{ column, y: y(rect.top + rect.height / 2), tables }] : []
      })
      next.push(...busLines(side, chips, rows, trunk, edge))
    }
    setLines(next)
  }, [references, referencedBy])

  const hotLines: MapLine[] = lines.map((line) => ({ key: line.key, d: line.d, hot: hover !== null && line.tables.includes(hover) }))
  const hotColumns = new Set([...references, ...referencedBy].filter((link) => link.tableId === hover).map((link) => link.column))

  return (
    <ProjectStack ref={boxRef} className="relative gap-3 p-3" data-testid="dbdesign-related">
      {references.length + referencedBy.length === 0 ? (
        <ProjectText className="text-xs text-muted-foreground">{t('dbdesign.editor.related.none')}</ProjectText>
      ) : (
        <>
          <ProjectRow className="justify-between gap-2">
            <ProjectText className="text-xs font-medium text-muted-foreground uppercase">
              {t('dbdesign.editor.related.referencedBy')} · {tableCount(referencedBy)}
            </ProjectText>
            <ProjectText className="text-xs font-medium text-muted-foreground uppercase">
              {t('dbdesign.editor.related.references')} · {tableCount(references)}
            </ProjectText>
          </ProjectRow>
          <ProjectRow className="items-start gap-6">
            <Side links={referencedBy} align="end" chipRefs={chipRefs} setHover={setHover} onOpen={onOpen} />
            <ProjectStack
              ref={midRef}
              className="w-max max-w-[200px] min-w-[124px] shrink-0 gap-1 rounded-lg border border-primary bg-primary/15 p-2"
            >
              <ProjectText title={name} className="font-mono text-xs font-semibold wrap-anywhere">
                {name}
              </ProjectText>
              {columns.map((column) => (
                <ProjectText
                  key={column}
                  title={column}
                  ref={(element: HTMLElement | null) => {
                    if (element) rowRefs.current.set(column, element)
                    else rowRefs.current.delete(column)
                  }}
                  className={cn(
                    'truncate rounded-md border bg-card px-1.5 py-0.5 font-mono text-xs',
                    hotColumns.has(column) ? 'border-primary' : 'border-border',
                  )}
                >
                  {column}
                </ProjectText>
              ))}
            </ProjectStack>
            <Side links={references} align="start" chipRefs={chipRefs} setHover={setHover} onOpen={onOpen} />
          </ProjectRow>
          <MapLines lines={hotLines} />
          <ProjectText className="text-center text-xs text-muted-foreground">{t('dbdesign.editor.related.hint')}</ProjectText>
        </>
      )}
    </ProjectStack>
  )
}

// Distance from the middle box to the bus. The row gap between the chips and the box is twice this.
const BUS = 12

type Geo = { key: string; d: string; tables: string[] }

// One side's bus: a stub from each table chip to a vertical trunk, and a line from the trunk into each column row. The trunk
// spans the chips and the rows together, so a row above or below every chip still connects.
export function busLines(
  side: 'left' | 'right',
  chips: { tableId: string; x: number; y: number }[],
  rows: { column: string; y: number; tables: string[] }[],
  trunk: number,
  edge: number,
): Geo[] {
  if (chips.length === 0) return []
  const ys = [...chips, ...rows].map((point) => point.y)
  return [
    ...chips.map((chip) => ({ key: `stub:${side}:${chip.tableId}`, d: `M${chip.x},${chip.y} H${trunk}`, tables: [chip.tableId] })),
    { key: `bus:${side}`, d: `M${trunk},${Math.min(...ys)} V${Math.max(...ys)}`, tables: chips.map((chip) => chip.tableId) },
    ...rows.map((row) => ({ key: `col:${side}:${row.column}`, d: `M${trunk},${row.y} H${edge}`, tables: row.tables })),
  ]
}

const tableCount = (links: Link[]) => new Set(links.map((link) => link.tableId)).size

// One chip per table on one side. Two foreign keys into the same table share a chip.
function Side({
  links,
  align,
  chipRefs,
  setHover,
  onOpen,
}: {
  links: Link[]
  align: 'start' | 'end'
  chipRefs: React.RefObject<Map<string, HTMLElement>>
  setHover: (id: string | null) => void
  onOpen: (tableId: string) => void
}) {
  const tables = [...new Map(links.map((link) => [link.tableId, link])).values()]
  return (
    <ProjectStack className={cn('min-w-0 flex-1 gap-1.5', align === 'end' ? 'items-end' : 'items-start')}>
      {tables.map((link) => {
        const count = links.filter((item) => item.tableId === link.tableId).length
        return (
          <Button
            key={link.tableId}
            ref={(element: HTMLButtonElement | null) => {
              if (element) chipRefs.current.set(link.tableId, element)
              else chipRefs.current.delete(link.tableId)
            }}
            type="button"
            variant="outline"
            size="sm"
            className="h-auto min-h-7 max-w-full min-w-0 rounded-2xl px-2.5 py-1 font-mono text-xs"
            title={link.table}
            onPointerEnter={() => setHover(link.tableId)}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(link.tableId)}
            onBlur={() => setHover(null)}
            onClick={() => onOpen(link.tableId)}
          >
            <ProjectText className="line-clamp-2 text-left wrap-anywhere whitespace-normal">{link.table}</ProjectText>
            {count > 1 && <ProjectText className="text-muted-foreground">×{count}</ProjectText>}
          </Button>
        )
      })}
    </ProjectStack>
  )
}
