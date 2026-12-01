import { describe, expect, test } from 'vitest'
import { autoLayout } from './dbdesign.arrange'
import { type Diagram, type Point, type Relation, TABLE_WIDTH, type Table, tableHeight } from './dbdesign.model'

const column = (id: string, name: string, extra: Partial<Table['columns'][number]> = {}) => ({
  id,
  name,
  type: 'integer',
  primaryKey: false,
  nullable: true,
  unique: false,
  autoIncrement: false,
  defaultValue: '',
  ...extra,
})

const table = (id: string, columns: Table['columns']): Table => ({
  id,
  name: id,
  position: { x: 0, y: 0 },
  softDelete: false,
  columns,
})

const relation = (id: string, sourceTableId: string, sourceColumnId: string, targetTableId: string): Relation => ({
  id,
  sourceTableId,
  sourceColumnId,
  targetTableId,
  targetColumnId: `${targetTableId}-id`,
  onDelete: 'NO ACTION',
})

const withId = (id: string) => column(`${id}-id`, 'id', { primaryKey: true, nullable: false })

const at = (positions: Map<string, Point>, id: string): Point => {
  const point = positions.get(id)
  if (!point) throw new Error(`no position for `)
  return point
}

describe('automatic layout', () => {
  test('a parent sits left of the tables that point to it', () => {
    const diagram: Diagram = {
      dialect: 'postgresql',
      tables: [
        table('users', [withId('users')]),
        table('orders', [withId('orders'), column('orders-user', 'user_id')]),
        table('items', [withId('items'), column('items-order', 'order_id')]),
      ],
      relations: [relation('r1', 'orders', 'orders-user', 'users'), relation('r2', 'items', 'items-order', 'orders')],
    }
    const positions = autoLayout(diagram)
    expect(at(positions, 'users').x).toBeLessThan(at(positions, 'orders').x)
    expect(at(positions, 'orders').x).toBeLessThan(at(positions, 'items').x)
  })

  test('a junction table sits to the right of both of the tables it links', () => {
    const diagram: Diagram = {
      dialect: 'postgresql',
      tables: [
        table('students', [withId('students')]),
        table('courses', [withId('courses')]),
        table('enrolments', [column('e-s', 'student_id', { primaryKey: true }), column('e-c', 'course_id', { primaryKey: true })]),
      ],
      relations: [relation('es', 'enrolments', 'e-s', 'students'), relation('ec', 'enrolments', 'e-c', 'courses')],
    }
    const positions = autoLayout(diagram)
    expect(at(positions, 'enrolments').x).toBeGreaterThan(at(positions, 'students').x)
    expect(at(positions, 'enrolments').x).toBeGreaterThan(at(positions, 'courses').x)
  })

  test('no two cards overlap', () => {
    const diagram: Diagram = {
      dialect: 'postgresql',
      tables: [
        table('a', [withId('a'), column('a-b', 'b_id'), column('a-c', 'c_id')]),
        table('b', [withId('b')]),
        table('c', [withId('c'), column('c-b', 'b_id')]),
        table('d', [withId('d')]),
      ],
      relations: [relation('r1', 'a', 'a-b', 'b'), relation('r2', 'a', 'a-c', 'c'), relation('r3', 'c', 'c-b', 'b')],
    }
    const positions = autoLayout(diagram)
    const boxes = diagram.tables.map((item) => {
      const point = at(positions, item.id)
      return { x1: point.x, y1: point.y, x2: point.x + TABLE_WIDTH, y2: point.y + tableHeight(item) }
    })
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]
        const b = boxes[j]
        const apart = a.x2 <= b.x1 || b.x2 <= a.x1 || a.y2 <= b.y1 || b.y2 <= a.y1
        expect(apart, `${diagram.tables[i].id} and ${diagram.tables[j].id} overlap`).toBe(true)
      }
    }
  })

  test('children follow the order of their parents within a column', () => {
    const diagram: Diagram = {
      dialect: 'postgresql',
      tables: [
        table('p1', [withId('p1')]),
        table('p2', [withId('p2')]),
        table('c1', [withId('c1'), column('c1-p2', 'p2_id')]),
        table('c2', [withId('c2'), column('c2-p1', 'p1_id')]),
      ],
      relations: [relation('r1', 'c1', 'c1-p2', 'p2'), relation('r2', 'c2', 'c2-p1', 'p1')],
    }
    const positions = autoLayout(diagram)
    expect(at(positions, 'c2').y).toBeLessThan(at(positions, 'c1').y)
  })

  test('a cycle of foreign keys still gets a position for every table', () => {
    const diagram: Diagram = {
      dialect: 'postgresql',
      tables: [table('a', [withId('a'), column('a-b', 'b_id')]), table('b', [withId('b'), column('b-a', 'a_id')])],
      relations: [relation('ab', 'a', 'a-b', 'b'), relation('ba', 'b', 'b-a', 'a')],
    }
    const positions = autoLayout(diagram)
    expect(positions.size).toBe(2)
  })
})
