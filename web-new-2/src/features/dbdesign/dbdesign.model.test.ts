import { describe, expect, test } from 'vitest'
import {
  activeDatabases,
  columnY,
  type Database,
  databaseNameProblem,
  freePosition,
  newTable,
  TABLE_WIDTH,
  type Table,
  tableHeight,
  tableNameProblem,
} from './dbdesign.model'

const table = (id: string, name: string, x: number, y: number, columns: Table['columns'] = []): Table => ({
  id,
  name,
  position: { x, y },
  softDelete: false,
  columns,
})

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

describe('table layout', () => {
  test('height grows with each column and includes soft delete', () => {
    const plain = table('t', 'users', 0, 0, [column('a', 'id'), column('b', 'email')])
    expect(tableHeight(plain)).toBe(48 + 2 * 28 + 8 + 2)
    expect(tableHeight({ ...plain, softDelete: true })).toBe(48 + 3 * 28 + 8 + 2)
  })

  test('a column row is centred on its line of the card', () => {
    expect(columnY(table('o', 'orders', 100, 200, [column('id', 'id'), column('uid', 'user_id')]), 1)).toBe(200 + 48 + 4 + 28 + 14)
  })
})

describe('new tables', () => {
  test('a new table starts with an id column for the dialect', () => {
    expect(newTable('postgresql', 'customers', []).columns[0]).toMatchObject({ name: 'id', type: 'uuid', primaryKey: true })
    expect(newTable('mysql', 'customers', []).columns[0].type).toBe('char(36)')
    expect(newTable('sqlite', 'customers', []).columns[0].type).toBe('integer')
  })

  test('a new table never lands on an existing card', () => {
    const existing = [table('a', 'a', 64, 64, [column('x', 'x')])]
    const spot = freePosition(existing)
    expect(
      existing.some(
        (other) => Math.abs(other.position.x - spot.x) < TABLE_WIDTH && Math.abs(other.position.y - spot.y) < tableHeight(other),
      ),
    ).toBe(false)
  })

  test('table names must be unique ignoring case and fit the server limit', () => {
    const others = [table('a', 'Orders', 0, 0)]
    expect(tableNameProblem('orders', others)).toBe('duplicate')
    expect(tableNameProblem('Orders', others, 'Orders')).toBeNull()
    expect(tableNameProblem('   ', others)).toBe('empty')
    expect(tableNameProblem('x'.repeat(64), others)).toBe('long')
  })
})

describe('databases', () => {
  const database = (id: string, name: string, deletedAt: string | null = null): Database => ({
    id,
    name,
    dialect: 'postgresql',
    position: 0,
    deletedAt,
    tables: [],
    relations: [],
  })
  const databases = [database('a', 'main'), database('b', 'old', '2026-12-01T00:00:00.000Z')]

  test('trashed databases are not active', () => {
    expect(activeDatabases({ format: 2, databases }).map((item) => item.id)).toEqual(['a'])
  })

  test('a database name is unique ignoring case, trashed ones included, except the database itself', () => {
    expect(databaseNameProblem('  ', databases)).toBe('empty')
    expect(databaseNameProblem('x'.repeat(64), databases)).toBe('long')
    expect(databaseNameProblem('MAIN', databases)).toBe('duplicate')
    expect(databaseNameProblem('Old', databases)).toBe('duplicate')
    expect(databaseNameProblem('main', databases, 'a')).toBeNull()
    expect(databaseNameProblem('analytics', databases)).toBeNull()
  })
})
