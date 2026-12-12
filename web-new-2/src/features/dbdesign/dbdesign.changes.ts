import type { Column, HistoryChange, Operation, Table } from './dbdesign.model'

// Fields a member can put back from the history. Added or removed columns, relations, indexes and checks are left to the agent.
const COLUMN_FIELDS = new Set(['name', 'type', 'description', 'nullable', 'defaultValue', 'primaryKey', 'unique', 'autoIncrement'])
const TABLE_FIELDS = new Set(['name', 'description', 'softDelete'])

// A description that was never written comes back as empty text, so it reads the same as before.
const valueBefore = (change: HistoryChange) => change.before ?? (change.field === 'description' ? '' : undefined)
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '')

// The change that sets one field back to its value before `change`, or null when there is nothing to put back.
export function restoreOperation(databaseId: string, table: Table, change: HistoryChange): Operation | null {
  const before = valueBefore(change)
  if (change.kind !== 'changed' || before === undefined) return null
  if (!change.columnId) {
    if (!TABLE_FIELDS.has(change.field) || same(table[change.field as keyof Table], before)) return null
    return { type: 'table.upsert', databaseId, table: { ...table, [change.field]: before } }
  }
  const column = table.columns.find((item) => item.id === change.columnId)
  if (!column || !COLUMN_FIELDS.has(change.field) || same(column[change.field as keyof Column], before)) return null
  const columns = table.columns.map((item) => (item.id === column.id ? { ...item, [change.field]: before } : item))
  return { type: 'table.upsert', databaseId, table: { ...table, columns } }
}
