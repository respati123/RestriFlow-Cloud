// Relation routes for the diagram canvas. Each line is a right-angled path on an 8px grid, and every table card is a wall
// (with a margin), so a line runs beside a table but never through it. Each end carries a marker that shows its side of the
// relation: a bar for "one", a crow's foot for "many".
import { columnY, type Diagram, type Point, type Relation, TABLE_WIDTH, type Table, tableHeight } from './dbdesign.model'

// one-to-one: the foreign key column is unique. one-to-many: the usual case, many rows point at one row.
// junction: the source table is a junction (its primary key is made of foreign keys), so the line is one side of a many-to-many.
export type RelationKind = 'one-to-one' | 'one-to-many' | 'junction'

export interface RelationRoute {
  id: string
  kind: RelationKind
  points: Point[]
  d: string
  markers: string
}

const GRID = 8
// Keeps a line off the card's border, and gives the route room to bend before it reaches the next card.
const MARGIN = 8
const PORT = 24
const MARGIN_SEARCH = 64
const MAX_STEPS = 60000
const CORNER = 10
const MARKER_SPAN = 7
const MARKER_REACH = 14
const BAR_OFFSET = 8

const snap = (value: number) => Math.round(value / GRID) * GRID

// A junction table has at least two relations out, and every primary key column is one of them.
export function junctionTableIds(diagram: Diagram): Set<string> {
  const ids = new Set<string>()
  for (const table of diagram.tables) {
    const outgoing = diagram.relations.filter((relation) => relation.sourceTableId === table.id)
    const keys = table.columns.filter((column) => column.primaryKey)
    if (outgoing.length >= 2 && keys.length > 0 && keys.every((key) => outgoing.some((relation) => relation.sourceColumnId === key.id))) {
      ids.add(table.id)
    }
  }
  return ids
}

export function routeRelations(diagram: Diagram): RelationRoute[] {
  if (diagram.tables.length === 0) return []
  const walls = diagram.tables.map((table) => ({
    x1: table.position.x - MARGIN,
    y1: table.position.y - MARGIN,
    x2: table.position.x + TABLE_WIDTH + MARGIN,
    y2: table.position.y + tableHeight(table) + MARGIN,
  }))
  const low = { x: Math.min(...walls.map((wall) => wall.x1)) - MARGIN_SEARCH, y: Math.min(...walls.map((wall) => wall.y1)) - MARGIN_SEARCH }
  const high = {
    x: Math.max(...walls.map((wall) => wall.x2)) + MARGIN_SEARCH,
    y: Math.max(...walls.map((wall) => wall.y2)) + MARGIN_SEARCH,
  }
  const blocked = (x: number, y: number) =>
    x < low.x || y < low.y || x > high.x || y > high.y || walls.some((wall) => x >= wall.x1 && x <= wall.x2 && y >= wall.y1 && y <= wall.y2)
  const junctions = junctionTableIds(diagram)

  const routes: RelationRoute[] = []
  for (const relation of diagram.relations) {
    const route = routeOne(diagram, relation, blocked, junctions)
    if (route) routes.push(route)
  }
  return routes
}

function routeOne(
  diagram: Diagram,
  relation: Relation,
  blocked: (x: number, y: number) => boolean,
  junctions: Set<string>,
): RelationRoute | null {
  const source = diagram.tables.find((table) => table.id === relation.sourceTableId)
  const target = diagram.tables.find((table) => table.id === relation.targetTableId)
  if (!source || !target) return null
  const sourceIndex = source.columns.findIndex((column) => column.id === relation.sourceColumnId)
  const targetIndex = target.columns.findIndex((column) => column.id === relation.targetColumnId)
  if (sourceIndex < 0 || targetIndex < 0) return null

  // Each end leaves from the side that faces the other card. When the two cards overlap side by side, both ends use the
  // right side, so the line does not loop around the left of the pair.
  // `outward` is the side of each card a line leaves from: +1 for the right, -1 for the left.
  const overlapping = Math.abs(target.position.x - source.position.x) < TABLE_WIDTH
  const sourceOutward = overlapping || target.position.x > source.position.x ? 1 : -1
  const endOutward = overlapping ? 1 : -sourceOutward
  const startX = sourceOutward > 0 ? source.position.x + TABLE_WIDTH : source.position.x
  const endX = endOutward > 0 ? target.position.x + TABLE_WIDTH : target.position.x
  const startY = columnY(source, sourceIndex)
  const endY = columnY(target, targetIndex)
  const start = { x: startX, y: startY }
  const end = { x: endX, y: endY }

  // The grid starts a little way out from each card, where the walls do not reach.
  const from = { x: snap(startX + sourceOutward * PORT), y: snap(startY) }
  const to = { x: snap(endX + endOutward * PORT), y: snap(endY) }
  const corridor = findPath(from, to, blocked)
  // shortcut: when no free corridor exists between the two cards, the line is straight and may cross a card; widen the search or move the tables.
  const points = corridor ? [start, { x: from.x, y: startY }, ...corridor, { x: to.x, y: endY }, end] : [start, end]
  const simplified = simplify(points)

  const kind = junctions.has(source.id) ? 'junction' : isUnique(source, sourceIndex) ? 'one-to-one' : 'one-to-many'
  const sourceMarker = kind === 'one-to-many' || kind === 'junction' ? crowsFoot(start, sourceOutward) : bar(start, sourceOutward)
  const targetMarker = bar(end, endOutward)
  return { id: relation.id, kind, points: simplified, d: roundedPath(simplified, CORNER), markers: `${sourceMarker} ${targetMarker}` }
}

function isUnique(table: Table, index: number): boolean {
  const column = table.columns[index]
  return column.unique || column.primaryKey
}

// A bar across the line at the "one" end.
function bar(point: Point, outward: number): string {
  const x = point.x + outward * BAR_OFFSET
  return `M${x} ${point.y - MARKER_SPAN}L${x} ${point.y + MARKER_SPAN}`
}

// Three prongs spreading out from the card edge at the "many" end.
function crowsFoot(point: Point, outward: number): string {
  const x = point.x + outward * MARKER_REACH
  return [-MARKER_SPAN, 0, MARKER_SPAN].map((dy) => `M${x} ${point.y + dy}L${point.x} ${point.y}`).join('')
}

interface Heap {
  f: number
}

// A* over the grid. A turn costs more than a straight step, so a route prefers long straight runs.
function findPath(start: Point, goal: Point, blocked: (x: number, y: number) => boolean): Point[] | null {
  const key = (x: number, y: number) => `${x},${y}`
  const heuristic = (x: number, y: number) => Math.abs(x - goal.x) + Math.abs(y - goal.y)
  const steps = [
    [GRID, 0],
    [-GRID, 0],
    [0, GRID],
    [0, -GRID],
  ]
  const cost = new Map<string, number>([[key(start.x, start.y), 0]])
  const came = new Map<string, Point>()
  const open: Array<Heap & { g: number; x: number; y: number; direction: number }> = []
  heapPush(open, { f: heuristic(start.x, start.y), g: 0, x: start.x, y: start.y, direction: -1 })

  for (let count = 0; open.length > 0 && count < MAX_STEPS; count++) {
    const current = heapPop(open)
    if (current.x === goal.x && current.y === goal.y) {
      const path: Point[] = [{ x: current.x, y: current.y }]
      let at = key(current.x, current.y)
      while (came.has(at)) {
        const previous = came.get(at) as Point
        path.unshift(previous)
        at = key(previous.x, previous.y)
      }
      return path
    }
    if (current.g > (cost.get(key(current.x, current.y)) ?? Infinity)) continue
    steps.forEach(([dx, dy], direction) => {
      const x = current.x + dx
      const y = current.y + dy
      if (blocked(x, y)) return
      const turn = current.direction !== -1 && current.direction !== direction ? 2 * GRID : 0
      const g = current.g + GRID + turn
      const next = key(x, y)
      if (g < (cost.get(next) ?? Infinity)) {
        cost.set(next, g)
        came.set(next, { x: current.x, y: current.y })
        heapPush(open, { f: g + heuristic(x, y), g, x, y, direction })
      }
    })
  }
  return null
}

// Drops repeated points and the middle of each straight run, so the path has only its corners.
function simplify(points: Point[]): Point[] {
  const unique: Point[] = []
  for (const point of points) {
    const last = unique[unique.length - 1]
    if (!last || last.x !== point.x || last.y !== point.y) unique.push(point)
  }
  return unique.filter((point, index) => {
    if (index === 0 || index === unique.length - 1) return true
    const before = unique[index - 1]
    const after = unique[index + 1]
    return !((before.x === point.x && point.x === after.x) || (before.y === point.y && point.y === after.y))
  })
}

// The path with each corner rounded: a line stops short of the corner and a quadratic curve turns through it.
export function roundedPath(points: Point[], radius: number): string {
  if (points.length === 0) return ''
  let d = `M${points[0].x} ${points[0].y}`
  for (let index = 1; index < points.length - 1; index++) {
    const before = points[index - 1]
    const corner = points[index]
    const after = points[index + 1]
    const inLength = Math.hypot(corner.x - before.x, corner.y - before.y)
    const outLength = Math.hypot(after.x - corner.x, after.y - corner.y)
    const r = Math.min(radius, inLength / 2, outLength / 2)
    const enter = { x: corner.x + ((before.x - corner.x) / inLength) * r, y: corner.y + ((before.y - corner.y) / inLength) * r }
    const leave = { x: corner.x + ((after.x - corner.x) / outLength) * r, y: corner.y + ((after.y - corner.y) / outLength) * r }
    d += `L${enter.x} ${enter.y}Q${corner.x} ${corner.y} ${leave.x} ${leave.y}`
  }
  const last = points[points.length - 1]
  return points.length > 1 ? `${d}L${last.x} ${last.y}` : d
}

function heapPush<T extends Heap>(heap: T[], item: T) {
  heap.push(item)
  let index = heap.length - 1
  while (index > 0) {
    const parent = (index - 1) >> 1
    if (heap[parent].f <= heap[index].f) break
    ;[heap[parent], heap[index]] = [heap[index], heap[parent]]
    index = parent
  }
}

function heapPop<T extends Heap>(heap: T[]): T {
  const top = heap[0]
  const last = heap.pop() as T
  if (heap.length > 0) {
    heap[0] = last
    let index = 0
    for (;;) {
      const left = 2 * index + 1
      const right = left + 1
      let smallest = index
      if (left < heap.length && heap[left].f < heap[smallest].f) smallest = left
      if (right < heap.length && heap[right].f < heap[smallest].f) smallest = right
      if (smallest === index) break
      ;[heap[smallest], heap[index]] = [heap[index], heap[smallest]]
      index = smallest
    }
  }
  return top
}
