// Automatic layout: tables are placed by their foreign keys. A table that is referenced by others (the parent) sits in a
// column to the left, and a table that holds a key to it (the child) sits one column to the right. Within a column,
// tables follow their parents' order, so relation lines cross as little as the order allows.
import { type Diagram, type Point, TABLE_WIDTH, tableHeight } from './dbdesign.model'

const ORIGIN = 64
const COLUMN_GAP = 120
const ROW_GAP = 48
// Positions land on the same 16px grid that dragging snaps to.
const GRID = 16

const snap = (value: number) => Math.ceil(value / GRID) * GRID

export function autoLayout(diagram: Diagram): Map<string, Point> {
  const tables = diagram.tables
  const ids = new Set(tables.map((table) => table.id))
  // A relation that points to a table that is gone, or to the table itself, does not place anything.
  const links = diagram.relations.filter(
    (relation) => ids.has(relation.sourceTableId) && ids.has(relation.targetTableId) && relation.sourceTableId !== relation.targetTableId,
  )

  // Column of each table: the longest chain of parents above it. A cycle stops growing after one pass per table.
  const column = new Map(tables.map((table) => [table.id, 0]))
  for (let pass = 0; pass < tables.length; pass++) {
    let changed = false
    for (const link of links) {
      const next = (column.get(link.targetTableId) ?? 0) + 1
      if (next > (column.get(link.sourceTableId) ?? 0)) {
        column.set(link.sourceTableId, next)
        changed = true
      }
    }
    if (!changed) break
  }

  const columns = new Map<number, string[]>()
  for (const table of tables) {
    const index = column.get(table.id) ?? 0
    columns.set(index, [...(columns.get(index) ?? []), table.id])
  }

  // Column 0 keeps the diagram's own order. Each later column sorts by the average row of its parents, so lines keep their order.
  const row = new Map<string, number>()
  const sorted = [...columns.keys()].sort((a, b) => a - b)
  for (const index of sorted) {
    const members = columns.get(index) ?? []
    const parentRow = (id: string) => {
      const parents = links.filter((link) => link.sourceTableId === id).map((link) => row.get(link.targetTableId))
      const known = parents.filter((value): value is number => value !== undefined)
      return known.length === 0 ? Number.MAX_SAFE_INTEGER : known.reduce((sum, value) => sum + value, 0) / known.length
    }
    const ordered = index === 0 ? members : [...members].sort((a, b) => parentRow(a) - parentRow(b))
    ordered.forEach((id, position) => {
      row.set(id, position)
    })
    columns.set(index, ordered)
  }

  const positions = new Map<string, Point>()
  for (const index of sorted) {
    const x = ORIGIN + index * (TABLE_WIDTH + COLUMN_GAP)
    let y = ORIGIN
    for (const id of columns.get(index) ?? []) {
      const table = tables.find((item) => item.id === id)
      if (!table) continue
      positions.set(id, { x, y })
      y = snap(y + tableHeight(table) + ROW_GAP)
    }
  }
  return positions
}
