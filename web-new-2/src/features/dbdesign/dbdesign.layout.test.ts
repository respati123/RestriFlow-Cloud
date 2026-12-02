import { describe, expect, test } from 'vitest'
import { junctionTableIds, routeRelations } from './dbdesign.layout'
import { type Diagram, type Point, type Relation, TABLE_WIDTH, type Table, tableHeight } from './dbdesign.model'

const column = (id: string, name: string) => ({
  id,
  name,
  type: 'integer',
  primaryKey: false,
  nullable: true,
  unique: false,
  autoIncrement: false,
  defaultValue: '',
})

const table = (id: string, name: string, x: number, y: number, columns: Table['columns']): Table => ({
  id,
  name,
  position: { x, y },
  softDelete: false,
  columns,
})

const relation = (id: string, sourceTableId: string, sourceColumnId: string, targetTableId: string, targetColumnId: string): Relation => ({
  id,
  sourceTableId,
  sourceColumnId,
  targetTableId,
  targetColumnId,
  onDelete: 'NO ACTION',
})

// A segment of a right-angled route passes through a card when its box overlaps the card's inside.
function crossesCard(a: Point, b: Point, card: Table): boolean {
  const left = card.position.x
  const top = card.position.y
  const right = left + TABLE_WIDTH
  const bottom = top + tableHeight(card)
  return Math.min(a.x, b.x) < right && Math.max(a.x, b.x) > left && Math.min(a.y, b.y) < bottom && Math.max(a.y, b.y) > top
}

// A six-table sample with a wide spread, the same shape as the one the editor shows when there is no real project.
function sample(): Diagram {
  const id = (name: string) => `${name}-id`
  const cols = (names: string[]) => names.map((name) => column(`${name}`, name))
  const users = table(id('users'), 'users', 64, 64, cols(['u-id', 'u-email', 'u-name', 'u-phone']))
  const addresses = table(id('addresses'), 'addresses', 400, 48, cols(['a-id', 'a-user', 'a-line', 'a-city', 'a-postal']))
  const products = table(id('products'), 'products', 736, 64, cols(['p-id', 'p-sku', 'p-name', 'p-price', 'p-active']))
  const orders = table(id('orders'), 'orders', 64, 360, cols(['o-id', 'o-user', 'o-address', 'o-status', 'o-placed']))
  const items = table(id('order_items'), 'order_items', 400, 360, cols(['i-id', 'i-order', 'i-product', 'i-qty', 'i-price']))
  const payments = table(id('payments'), 'payments', 736, 360, cols(['pay-id', 'pay-order', 'pay-ref', 'pay-amount']))
  return {
    dialect: 'postgresql',
    tables: [users, addresses, products, orders, items, payments],
    relations: [
      relation('r1', id('addresses'), 'a-user', id('users'), 'u-id'),
      relation('r2', id('orders'), 'o-user', id('users'), 'u-id'),
      relation('r3', id('orders'), 'o-address', id('addresses'), 'a-id'),
      relation('r4', id('order_items'), 'i-order', id('orders'), 'o-id'),
      relation('r5', id('order_items'), 'i-product', id('products'), 'p-id'),
      relation('r6', id('payments'), 'pay-order', id('orders'), 'o-id'),
    ],
  }
}

describe('relation routes', () => {
  test('every relation of the sample gets a route, each made of right angles', () => {
    const routes = routeRelations(sample())
    expect(routes.map((route) => route.id).sort()).toEqual(['r1', 'r2', 'r3', 'r4', 'r5', 'r6'])
    for (const route of routes) {
      for (let index = 1; index < route.points.length; index++) {
        const a = route.points[index - 1]
        const b = route.points[index]
        expect(a.x === b.x || a.y === b.y).toBe(true)
      }
    }
  })

  test('no route passes through a card', () => {
    const diagram = sample()
    for (const route of routeRelations(diagram)) {
      for (let index = 1; index < route.points.length; index++) {
        for (const card of diagram.tables) {
          expect(crossesCard(route.points[index - 1], route.points[index], card), `${route.id} crosses ${card.name}`).toBe(false)
        }
      }
    }
  })

  test('a route goes around a card that sits between its two tables', () => {
    const left = table('u', 'users', 0, 0, [column('id', 'id')])
    const middle = table('m', 'middle', 350, 0, [column('x', 'x')])
    const right = table('o', 'orders', 700, 0, [column('uid', 'user_id')])
    const diagram: Diagram = {
      dialect: 'postgresql',
      tables: [left, middle, right],
      relations: [relation('r', 'o', 'uid', 'u', 'id')],
    }
    const [route] = routeRelations(diagram)
    expect(route.points[0]).toEqual({ x: 700, y: 0 + 48 + 4 + 14 })
    expect(route.points[route.points.length - 1]).toEqual({ x: TABLE_WIDTH, y: 0 + 48 + 4 + 14 })
    for (let index = 1; index < route.points.length; index++) {
      expect(crossesCard(route.points[index - 1], route.points[index], middle)).toBe(false)
    }
  })

  test('relations whose tables or columns are gone are skipped', () => {
    const diagram: Diagram = {
      dialect: 'postgresql',
      tables: [table('u', 'users', 0, 0, [column('id', 'id')]), table('o', 'orders', 400, 0, [column('uid', 'user_id')])],
      relations: [relation('ok', 'o', 'uid', 'u', 'id'), relation('gone', 'o', 'missing', 'u', 'id')],
    }
    expect(routeRelations(diagram).map((route) => route.id)).toEqual(['ok'])
  })

  test('the rounded path starts at the first point and ends at the last one', () => {
    const [route] = routeRelations(sample())
    const first = route.points[0]
    const last = route.points[route.points.length - 1]
    expect(route.d.startsWith(`M${first.x} ${first.y}`)).toBe(true)
    expect(route.d.endsWith(`L${last.x} ${last.y}`)).toBe(true)
  })

  test('a foreign key to a unique column is one-to-one, and any other is one-to-many', () => {
    const diagram: Diagram = {
      dialect: 'postgresql',
      tables: [
        table('u', 'users', 0, 0, [column('id', 'id')]),
        table('p', 'profiles', 400, 0, [column('pid', 'user_id')]),
        table('o', 'orders', 400, 300, [column('oid', 'user_id')]),
      ],
      relations: [
        { ...relation('one', 'p', 'pid', 'u', 'id'), id: 'one' },
        { ...relation('many', 'o', 'oid', 'u', 'id'), id: 'many' },
      ],
    }
    diagram.tables[1] = { ...diagram.tables[1], columns: [{ ...column('pid', 'user_id'), unique: true }] }
    const kinds = Object.fromEntries(routeRelations(diagram).map((route) => [route.id, route.kind]))
    expect(kinds).toEqual({ one: 'one-to-one', many: 'one-to-many' })
  })

  test('a junction table is one side of a many-to-many, and only its own relations are marked as such', () => {
    const diagram: Diagram = {
      dialect: 'postgresql',
      tables: [
        table('s', 'students', 0, 0, [column('s-id', 'id')]),
        table('c', 'courses', 0, 300, [column('c-id', 'id')]),
        table('e', 'enrolments', 400, 150, [
          { ...column('e-s', 'student_id'), primaryKey: true },
          { ...column('e-c', 'course_id'), primaryKey: true },
        ]),
      ],
      relations: [relation('es', 'e', 'e-s', 's', 's-id'), relation('ec', 'e', 'e-c', 'c', 'c-id')],
    }
    expect(junctionTableIds(diagram)).toEqual(new Set(['e']))
    expect(routeRelations(diagram).map((route) => route.kind)).toEqual(['junction', 'junction'])
  })

  test('two cards side by side in one column are joined on their right sides, not around the left', () => {
    const diagram: Diagram = {
      dialect: 'postgresql',
      tables: [table('u', 'users', 64, 64, [column('id', 'id')]), table('o', 'orders', 64, 360, [column('uid', 'user_id')])],
      relations: [relation('r', 'o', 'uid', 'u', 'id')],
    }
    const [route] = routeRelations(diagram)
    for (const point of route.points) expect(point.x).toBeGreaterThanOrEqual(64 + TABLE_WIDTH)
  })

  test("markers put a bar at the one end and a crow's foot at the many end", () => {
    const [route] = routeRelations(sample())
    // A many-to-one relation: the source end is a crow's foot (three prongs), the target end is a single bar.
    const prongs = route.markers.split('M').filter(Boolean).length
    expect(prongs).toBe(4)
  })
})

describe('routeRelations with the routes it already has', () => {
  test('a move that does not touch a relation keeps its route as it was', () => {
    const diagram = sample()
    const before = routeRelations(diagram)
    const moved = {
      ...diagram,
      tables: diagram.tables.map((item) => (item.id === 'payments-id' ? { ...item, position: { x: 736, y: 760 } } : item)),
    }
    const after = routeRelations(moved, before)
    expect(after.find((route) => route.id === 'r1')?.points).toEqual(before.find((route) => route.id === 'r1')?.points)
  })

  test('a card that moves onto a route makes the route go around it', () => {
    const diagram = sample()
    const before = routeRelations(diagram)
    const route = before.find((item) => item.id === 'r2')
    if (!route) throw new Error('r2 has no route')
    // Each card goes on the middle of one segment. Where a card would seal the route in, the route stays straight, so the first spot that leaves a bend is used.
    const spots = route.points.slice(0, -1).map((point, index) => ({
      x: (point.x + route.points[index + 1].x) / 2,
      y: (point.y + route.points[index + 1].y) / 2,
    }))
    const detours = spots.map((spot) => {
      const probe = table('probe-id', 'probe', spot.x - 20, spot.y - 20, [column('pr-id', 'id')])
      const after = routeRelations({ ...diagram, tables: [...diagram.tables, probe] }, before).find((item) => item.id === 'r2')
      return { probe, after }
    })
    const detour = detours.find((item) => item.after && item.after.points.length > 2)
    if (!detour?.after) throw new Error('no probe spot leaves a bend')
    for (let index = 0; index < detour.after.points.length - 1; index++) {
      expect(crossesCard(detour.after.points[index], detour.after.points[index + 1], detour.probe)).toBe(false)
    }
  })

  test('with nothing moved, the routes are the same as a fresh routing', () => {
    const diagram = sample()
    expect(routeRelations(diagram, routeRelations(diagram))).toEqual(routeRelations(diagram))
  })
})

// The middle segments of a route: the ends run along a card's edge, so they are left out.
function middleSegments(route: { points: Point[] }) {
  const segments: Array<{ horizontal: boolean; at: number; from: number; to: number; route: string }> = []
  for (let index = 1; index < route.points.length - 2; index++) {
    const a = route.points[index]
    const b = route.points[index + 1]
    const horizontal = a.y === b.y
    segments.push(
      horizontal
        ? { horizontal, at: a.y, from: Math.min(a.x, b.x), to: Math.max(a.x, b.x), route: '' }
        : { horizontal, at: a.x, from: Math.min(a.y, b.y), to: Math.max(a.y, b.y), route: '' },
    )
  }
  return segments
}

describe('relation lines that run together', () => {
  test('only the relations asked for are routed', () => {
    const routes = routeRelations(sample(), [], undefined, new Set(['r2']))
    expect(routes.map((route) => route.id)).toEqual(['r2'])
  })

  test('no two lines run side by side one grid step apart: parallel runs share one track or stay clear of each other', () => {
    const routes = routeRelations(sample())
    const runs = routes.flatMap((route) => middleSegments(route).map((segment) => ({ ...segment, route: route.id })))
    for (const a of runs) {
      for (const b of runs) {
        if (a.route === b.route || a.horizontal !== b.horizontal) continue
        const overlap = Math.min(a.to, b.to) - Math.max(a.from, b.from) > 0
        const gap = Math.abs(a.at - b.at)
        if (overlap) expect(gap === 0 || gap > 8).toBe(true)
      }
    }
  })
})
