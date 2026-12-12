import { describe, expect, it } from 'vitest'
import { restoreOperation } from './dbdesign.changes'
import type { Column, HistoryChange, Table } from './dbdesign.model'

const column = (name: string, extra: Partial<Column> = {}): Column => ({
  id: `c-${name}`,
  name,
  type: 'text',
  primaryKey: false,
  nullable: false,
  unique: false,
  autoIncrement: false,
  defaultValue: '',
  ...extra,
})
const orders: Table = {
  id: 't1',
  name: 'orders',
  position: { x: 0, y: 0 },
  softDelete: false,
  description: 'Satu baris per checkout.',
  columns: [column('id'), column('total', { type: 'numeric(14,2)', description: 'Total dalam rupiah.' })],
}
const change = (extra: Partial<HistoryChange>): HistoryChange => ({
  kind: 'changed',
  tableId: 't1',
  tableName: 'orders',
  field: 'type',
  ...extra,
})

describe('restoreOperation', () => {
  it('puts a column value back and keeps the rest of the table', () => {
    const operation = restoreOperation(
      'db1',
      orders,
      change({ columnId: 'c-total', field: 'type', before: 'integer', after: 'numeric(14,2)' }),
    )
    expect(operation).toEqual({
      type: 'table.upsert',
      databaseId: 'db1',
      table: { ...orders, columns: [orders.columns[0], { ...orders.columns[1], type: 'integer' }] },
    })
  })

  it('restores a description that was empty before', () => {
    const operation = restoreOperation('db1', orders, change({ columnId: 'c-total', field: 'description', after: 'Total dalam rupiah.' }))
    expect(operation?.type === 'table.upsert' && operation.table.columns[1].description).toBe('')
  })

  it('restores a table field', () => {
    const operation = restoreOperation('db1', orders, change({ field: 'description', before: 'Pesanan.' }))
    expect(operation?.type === 'table.upsert' && operation.table.description).toBe('Pesanan.')
  })

  it('offers nothing when the value is already back, the column is gone, or the change is not a field edit', () => {
    expect(restoreOperation('db1', orders, change({ columnId: 'c-total', field: 'type', before: 'numeric(14,2)' }))).toBeNull()
    expect(restoreOperation('db1', orders, change({ columnId: 'c-gone', field: 'type', before: 'integer' }))).toBeNull()
    expect(restoreOperation('db1', orders, change({ kind: 'removed', columnId: 'c-x', field: 'column', before: column('x') }))).toBeNull()
    expect(restoreOperation('db1', orders, change({ field: 'indexes', before: [] }))).toBeNull()
  })
})
