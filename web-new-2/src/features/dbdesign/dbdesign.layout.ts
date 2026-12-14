// Relation routes for the diagram canvas. Each line is a right-angled path on an 8px grid, and every table card is a wall
// (with a margin), so a line runs beside a table but never through it. Each end carries a marker that shows its side of the
// relation: a bar for "one", a crow's foot for "many".
import { columnY, type Diagram, type LayoutRoute, type Point, type Relation, TABLE_WIDTH, type Table, tableHeight } from './dbdesign.model'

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
// While a table is dragged, each search gets this many steps. A route not found in time is a straight line until the drop routes it again.
export const DRAG_SEARCH_STEPS = 2000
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

// `previous` holds routes the caller already has, such as the server's automatic layout. A route is reused when both of its ends are where they were and no card
// sits on it now, so a drag or an edit only re-routes the relations it touches. `only` limits routing to some relations.
export function routeRelations(diagram: Diagram, previous: LayoutRoute[] = [], budget = MAX_STEPS, only?: Set<string>): RelationRoute[] {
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
  const obstacles = obstaclesOf(walls, low, high)
  const junctions = junctionTableIds(diagram)
  const byId = new Map(diagram.tables.map((table) => [table.id, table]))
  const before = new Map(previous.map((route) => [route.id, route]))

  const routes: RelationRoute[] = []
  for (const relation of diagram.relations) {
    if (only && !only.has(relation.id)) continue
    const route = routeOne(byId, relation, obstacles, junctions, before.get(relation.id), budget)
    if (route) routes.push(route)
  }
  return alignTracks(routes, obstacles)
}

interface Run {
  route: number
  index: number
  horizontal: boolean
  at: number
  from: number
  to: number
}

// Parallel runs of different relations that sit one grid step apart and overlap are moved onto one track, so they read as one
// line instead of a bundle of near misses. A move that would put a line on a card, or fold it, is not made.
function alignTracks(routes: RelationRoute[], obstacles: Obstacles): RelationRoute[] {
  const lines = routes.map((route) => route.points.map((point) => ({ ...point })))
  const runs: Run[] = []
  lines.forEach((line, route) => {
    for (let index = 1; index < line.length - 2; index++) {
      const a = line[index]
      const b = line[index + 1]
      if (a.x === b.x && a.y === b.y) continue
      const horizontal = a.y === b.y
      runs.push(
        horizontal
          ? { route, index, horizontal, at: a.y, from: Math.min(a.x, b.x), to: Math.max(a.x, b.x) }
          : { route, index, horizontal, at: a.x, from: Math.min(a.y, b.y), to: Math.max(a.y, b.y) },
      )
    }
  })

  const parent = runs.map((_, index) => index)
  const root = (index: number): number => {
    let current = index
    while (parent[current] !== current) current = parent[current]
    return current
  }
  for (let i = 0; i < runs.length; i++) {
    for (let j = i + 1; j < runs.length; j++) {
      const a = runs[i]
      const b = runs[j]
      if (a.route === b.route || a.horizontal !== b.horizontal) continue
      if (Math.abs(a.at - b.at) > GRID || Math.min(a.to, b.to) - Math.max(a.from, b.from) <= 0) continue
      parent[root(i)] = root(j)
    }
  }

  const groups = new Map<number, Run[]>()
  for (const [index, run] of runs.entries()) {
    const key = root(index)
    const members = groups.get(key)
    if (members) members.push(run)
    else groups.set(key, [run])
  }
  const moved = new Set<number>()
  for (const group of groups.values()) {
    // The track is the one most runs already use, so the fewest lines move.
    const counts = new Map<number, number>()
    for (const run of group) counts.set(run.at, (counts.get(run.at) ?? 0) + 1)
    const track = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
    for (const run of group) {
      if (run.at === track) continue
      const line = lines[run.route]
      for (const point of [line[run.index], line[run.index + 1]]) {
        if (run.horizontal) point.y = track
        else point.x = track
      }
      moved.add(run.route)
    }
  }

  return routes.map((route, index) => {
    if (!moved.has(index) || !fits(lines[index], obstacles)) return route
    return { ...route, points: lines[index], d: roundedPath(lines[index], CORNER) }
  })
}

// A moved line stays off the cards, keeps every corner distinct and does not overlap itself.
function fits(points: Point[], obstacles: Obstacles): boolean {
  for (let index = 0; index < points.length - 1; index++) {
    if (points[index].x === points[index + 1].x && points[index].y === points[index + 1].y) return false
  }
  for (let index = 1; index < points.length - 2; index++) {
    if (obstacles.segment(points[index], points[index + 1])) return false
  }
  return !obstacles.point(points[1].x, points[1].y) && !obstacles.point(points[points.length - 2].x, points[points.length - 2].y)
}

interface Wall {
  x1: number
  y1: number
  x2: number
  y2: number
}

interface Obstacles {
  point: (x: number, y: number) => boolean
  segment: (a: Point, b: Point) => boolean
}

// Walls are filed under each 256px bucket they overlap, so a check only looks at the walls in the buckets it touches.
const BUCKET = 256
const bucketKey = (bx: number, by: number) => bx * 2 ** 26 + by
function obstaclesOf(walls: Wall[], low: Point, high: Point): Obstacles {
  const buckets = new Map<number, Wall[]>()
  for (const wall of walls) {
    for (let bx = Math.floor(wall.x1 / BUCKET); bx <= Math.floor(wall.x2 / BUCKET); bx++) {
      for (let by = Math.floor(wall.y1 / BUCKET); by <= Math.floor(wall.y2 / BUCKET); by++) {
        const key = bucketKey(bx, by)
        const list = buckets.get(key)
        if (list) list.push(wall)
        else buckets.set(key, [wall])
      }
    }
  }
  const hits = (x1: number, y1: number, x2: number, y2: number) => {
    for (let bx = Math.floor(x1 / BUCKET); bx <= Math.floor(x2 / BUCKET); bx++) {
      for (let by = Math.floor(y1 / BUCKET); by <= Math.floor(y2 / BUCKET); by++) {
        if ((buckets.get(bucketKey(bx, by)) ?? []).some((wall) => wall.x1 <= x2 && wall.x2 >= x1 && wall.y1 <= y2 && wall.y2 >= y1))
          return true
      }
    }
    return false
  }
  const outside = (x1: number, y1: number, x2: number, y2: number) => x1 < low.x || y1 < low.y || x2 > high.x || y2 > high.y
  return {
    point: (x, y) => outside(x, y, x, y) || hits(x, y, x, y),
    segment: (a, b) => {
      const x1 = Math.min(a.x, b.x)
      const y1 = Math.min(a.y, b.y)
      const x2 = Math.max(a.x, b.x)
      const y2 = Math.max(a.y, b.y)
      return outside(x1, y1, x2, y2) || hits(x1, y1, x2, y2)
    },
  }
}

// A kept route has the same ends and no segment inside a card. Its two end segments start on a card edge, so they are not checked.
function stillClear(points: Point[], obstacles: Obstacles): boolean {
  for (let index = 1; index < points.length - 2; index++) {
    if (obstacles.segment(points[index], points[index + 1])) return false
  }
  return true
}

function sameSpot(a: Point | undefined, b: Point): boolean {
  return a !== undefined && a.x === b.x && a.y === b.y
}

function routeOne(
  byId: Map<string, Table>,
  relation: Relation,
  obstacles: Obstacles,
  junctions: Set<string>,
  previous: LayoutRoute | undefined,
  budget: number,
): RelationRoute | null {
  const source = byId.get(relation.sourceTableId)
  const target = byId.get(relation.targetTableId)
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

  // shortcut: a kept route can keep a detour after the card it went around has moved away; a reload routes it again. Upgrade: store the walls each route depends on.
  // shortcut: a straight line (no corridor) is never kept, so it is searched again on every change; upgrade: keep it when its span stays clear.
  const kept =
    previous &&
    previous.points.length > 2 &&
    sameSpot(previous.points[0], start) &&
    sameSpot(previous.points.at(-1), end) &&
    stillClear(previous.points, obstacles)
      ? previous.points
      : null
  const simplified = kept ?? simplify(searchPoints(start, end, sourceOutward, endOutward, obstacles, budget))

  const kind = junctions.has(source.id) ? 'junction' : isUnique(source, sourceIndex) ? 'one-to-one' : 'one-to-many'
  const sourceMarker = kind === 'one-to-many' || kind === 'junction' ? crowsFoot(start, sourceOutward) : bar(start, sourceOutward)
  const targetMarker = bar(end, endOutward)
  return { id: relation.id, kind, points: simplified, d: roundedPath(simplified, CORNER), markers: `${sourceMarker} ${targetMarker}` }
}

// The grid starts a little way out from each card, where the walls do not reach.
function searchPoints(start: Point, end: Point, sourceOutward: number, endOutward: number, obstacles: Obstacles, budget: number): Point[] {
  const from = { x: snap(start.x + sourceOutward * PORT), y: snap(start.y) }
  const to = { x: snap(end.x + endOutward * PORT), y: snap(end.y) }
  const corridor = findPath(from, to, obstacles.point, budget)
  // shortcut: when no free corridor exists between the two cards, the line is straight and may cross a card; widen the search or move the tables.
  return corridor ? [start, { x: from.x, y: start.y }, ...corridor, { x: to.x, y: end.y }, end] : [start, end]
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
function findPath(start: Point, goal: Point, blocked: (x: number, y: number) => boolean, budget: number): Point[] | null {
  // Grid points are whole numbers, so one number identifies a point and is cheaper to hash than a string.
  const key = (x: number, y: number) => x * 2 ** 26 + y
  const heuristic = (x: number, y: number) => Math.abs(x - goal.x) + Math.abs(y - goal.y)
  const steps = [
    [GRID, 0],
    [-GRID, 0],
    [0, GRID],
    [0, -GRID],
  ]
  const cost = new Map<number, number>([[key(start.x, start.y), 0]])
  const came = new Map<number, Point>()
  const open: Array<Heap & { g: number; x: number; y: number; direction: number }> = []
  heapPush(open, { f: heuristic(start.x, start.y), g: 0, x: start.x, y: start.y, direction: -1 })

  for (let count = 0; open.length > 0 && count < budget; count++) {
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
