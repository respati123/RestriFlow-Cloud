import { describe, expect, it } from 'vitest'
import { columnKeys, indexesFor, indexTarget, linksOf, missingDescriptions, searchTables } from './dbdesign.docs'
import type { Column, Database, Table } from './dbdesign.model'

const column = (id: string, name: string, extra: Partial<Column> = {}): Column => ({
  id,
  name,
  type: 'BIGINT',
  primaryKey: false,
  nullable: false,
  unique: false,
  autoIncrement: false,
  defaultValue: '',
  ...extra,
})

const users: Table = {
  id: 't1',
  name: 'users',
  position: { x: 0, y: 0 },
  softDelete: false,
  description: 'Accounts',
  columns: [column('c1', 'id', { primaryKey: true, description: 'Key' }), column('c2', 'email')],
  indexes: [{ id: 'i1', name: 'users_email_key', columnIds: ['c2'], unique: true }],
}
const orders: Table = { id: 't2', name: 'orders', position: { x: 0, y: 0 }, softDelete: false, columns: [column('c3', 'user_id')] }
const database: Database = {
  id: 'd',
  name: 'main',
  dialect: 'postgresql',
  position: 0,
  deletedAt: null,
  tables: [users, orders],
  relations: [{ id: 'r', sourceTableId: 't2', sourceColumnId: 'c3', targetTableId: 't1', targetColumnId: 'c1', onDelete: 'CASCADE' }],
}

describe('database documentation', () => {
  it('finds tables by their own name or a column name, in name order', () => {
    expect(searchTables(database.tables, '').map((table) => table.name)).toEqual(['orders', 'users'])
    expect(searchTables(database.tables, 'EMAIL')).toEqual([users])
  })

  it('reads a foreign key from both ends', () => {
    expect(linksOf(database, 't2').references).toMatchObject([{ column: 'user_id', table: 'users', tableColumn: 'id' }])
    expect(linksOf(database, 't1').referencedBy).toMatchObject([{ column: 'id', table: 'orders', tableColumn: 'user_id' }])
  })

  it('marks keys, counting a unique index', () => {
    expect(columnKeys(users.columns[1], users, database)).toEqual(['UQ'])
    expect(columnKeys(orders.columns[0], orders, database)).toEqual(['FK'])
    expect(users.indexes?.map((index) => indexTarget(index, users))).toEqual(['email'])
  })

  it('counts what has no description', () => {
    expect(missingDescriptions(database.tables)).toEqual({ tables: 1, columns: 2 })
  })

  it('drops an index with its removed column', () => {
    expect(indexesFor(users, [users.columns[0]])).toEqual([])
    expect(indexesFor(users, users.columns)).toHaveLength(1)
    expect(indexesFor(orders, orders.columns)).toBeUndefined()
  })
})
