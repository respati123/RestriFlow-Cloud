import { cn } from 'cn'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { type DragEvent, useState } from 'react'
import type { DropZone } from '@/components/ui/design-canvas'

// A flat list of layers drawn as a tree: screens and components at depth 0, their elements below. The caller decides
// which rows exist (a collapsed branch has no rows) and what a click does. Dragging an element onto another row of the
// same screen asks the caller to move it before, inside, or after that row.
export interface LayerRow {
  id: string
  groupId: string
  label: string
  detail?: string
  depth: number
  // A screen or a component master: the head of its group.
  head?: boolean
  instance?: boolean
  expandable: boolean
  open: boolean
  selected: boolean
  hovered: boolean
  // A leaf cannot receive a drop "inside".
  leaf: boolean
  glyph: string
}

export function LayerTree({
  rows,
  draggable,
  labels,
  onSelect,
  onToggle,
  onHover,
  onContextMenu,
  onDrop,
}: {
  rows: LayerRow[]
  draggable: boolean
  labels: { toggle: string }
  onSelect: (row: LayerRow, additive: boolean) => void
  onToggle: (row: LayerRow) => void
  onHover: (row: LayerRow | null) => void
  onContextMenu: (row: LayerRow, point: { x: number; y: number }) => void
  onDrop: (groupId: string, dragId: string, targetId: string, zone: DropZone) => void
}) {
  const [dragging, setDragging] = useState<{ groupId: string; id: string } | null>(null)
  const [over, setOver] = useState<{ id: string; zone: DropZone } | null>(null)

  const zoneOf = (event: DragEvent<HTMLElement>, row: LayerRow): DropZone => {
    const rect = event.currentTarget.getBoundingClientRect()
    const y = (event.clientY - rect.top) / rect.height
    return row.leaf ? (y < 0.5 ? 'before' : 'after') : y < 0.28 ? 'before' : y > 0.72 ? 'after' : 'inside'
  }

  return (
    <div role="tree" className="flex flex-col py-1" data-testid="stitchkit-layers">
      {rows.map((row) => {
        const zone = over?.id === row.id ? over.zone : null
        const canDrag = draggable && !row.head
        return (
          <div
            key={row.id}
            role="treeitem"
            tabIndex={0}
            aria-selected={row.selected}
            aria-expanded={row.expandable ? row.open : undefined}
            data-testid={row.head ? 'stitchkit-layer-head' : 'stitchkit-layer'}
            data-node-id={row.id}
            draggable={canDrag}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move'
              setDragging({ groupId: row.groupId, id: row.id })
            }}
            onDragEnd={() => {
              setDragging(null)
              setOver(null)
            }}
            onDragOver={(event) => {
              if (!dragging || dragging.groupId !== row.groupId || dragging.id === row.id || row.head) return
              event.preventDefault()
              const next = zoneOf(event, row)
              if (over?.id !== row.id || over.zone !== next) setOver({ id: row.id, zone: next })
            }}
            onDragLeave={() => setOver((cur) => (cur?.id === row.id ? null : cur))}
            onDrop={(event) => {
              event.preventDefault()
              if (dragging && zone) onDrop(row.groupId, dragging.id, row.id, zone)
              setOver(null)
            }}
            onClick={(event) => onSelect(row, event.metaKey || event.ctrlKey || event.shiftKey)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onSelect(row, false)
              }
            }}
            onContextMenu={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onContextMenu(row, { x: event.clientX, y: event.clientY })
            }}
            onMouseEnter={() => onHover(row)}
            onMouseLeave={() => onHover(null)}
            className={cn(
              'relative flex h-8 cursor-default items-center gap-1 pr-2 text-sm/5 outline-none focus-visible:ring-2 focus-visible:ring-ring',
              row.head && 'mt-1 font-medium',
              row.selected ? 'bg-selected text-selected-foreground' : row.hovered && 'bg-accent',
              row.instance && !row.selected && 'text-tone-violet',
              zone === 'inside' && 'ring-2 ring-primary ring-inset',
            )}
            style={{ paddingLeft: 8 + row.depth * 12 }}
          >
            {zone === 'before' && <span className="absolute inset-x-0 top-0 h-0.5 bg-primary" />}
            {zone === 'after' && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary" />}
            {row.expandable ? (
              // biome-ignore lint/a11y/useSemanticElements: a nested toggle inside a tree row
              <span
                role="button"
                tabIndex={-1}
                aria-label={labels.toggle}
                className="grid size-5 shrink-0 place-items-center text-muted-foreground"
                onClick={(event) => {
                  event.stopPropagation()
                  onToggle(row)
                }}
                onKeyDown={() => undefined}
              >
                {row.open ? <ChevronDown className="size-3" /> : <ChevronRight className="size-3" />}
              </span>
            ) : (
              <span className="size-5 shrink-0" />
            )}
            <span aria-hidden className="w-3 shrink-0 text-center font-mono text-xs/4 text-muted-foreground">
              {row.glyph}
            </span>
            <span className="min-w-0 truncate">{row.label}</span>
            {row.detail && <span className="ml-auto shrink-0 pl-2 font-mono text-xs/4 text-muted-foreground">{row.detail}</span>}
          </div>
        )
      })}
    </div>
  )
}
