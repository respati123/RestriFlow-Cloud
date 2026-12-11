import type { Column, Database, Index, OnDelete, Table } from './dbdesign.model'

// Reads the DBDesign diagram as documentation. Nothing here changes it.

export function searchTables(tables: Table[], query: string): Table[] {
  const needle = query.trim().toLowerCase()
  return tables
    .filter(
      (table) =>
        !needle || table.name.toLowerCase().includes(needle) || table.columns.some((column) => column.name.toLowerCase().includes(needle)),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
}

export interface Link {
  id: string
  column: string
  tableId: string
  table: string
  tableColumn: string
  onDelete: OnDelete
}

// Both directions of a table's foreign keys. `column` belongs to this table, `table.tableColumn` to the other one.
export function linksOf(database: Database, tableId: string): { references: Link[]; referencedBy: Link[] } {
  const tables = new Map(database.tables.map((table) => [table.id, table]))
  const columnName = (table: string, column: string) => tables.get(table)?.columns.find((item) => item.id === column)?.name ?? '?'
  const references: Link[] = []
  const referencedBy: Link[] = []
  for (const relation of database.relations) {
    const { id, sourceTableId, sourceColumnId, targetTableId, targetColumnId, onDelete } = relation
    const source = columnName(sourceTableId, sourceColumnId)
    const target = columnName(targetTableId, targetColumnId)
    if (sourceTableId === tableId) {
      references.push({
        id,
        column: source,
        tableId: targetTableId,
        table: tables.get(targetTableId)?.name ?? '?',
        tableColumn: target,
        onDelete,
      })
    }
    if (targetTableId === tableId) {
      referencedBy.push({
        id,
        column: target,
        tableId: sourceTableId,
        table: tables.get(sourceTableId)?.name ?? '?',
        tableColumn: source,
        onDelete,
      })
    }
  }
  return { references, referencedBy }
}

export function indexTarget(index: Index, table: Table): string {
  return index.expression ?? index.columnIds.map((id) => table.columns.find((column) => column.id === id)?.name ?? '?').join(', ')
}

export function columnKeys(column: Column, table: Table, database: Database): string[] {
  const unique = column.unique || table.indexes?.some((index) => index.unique && !index.where && index.columnIds.join() === column.id)
  const foreign = database.relations.some((relation) => relation.sourceTableId === table.id && relation.sourceColumnId === column.id)
  return [column.primaryKey && 'PK', foreign && 'FK', unique && 'UQ'].filter((key): key is string => Boolean(key))
}

export function missingDescriptions(tables: Table[]): { tables: number; columns: number } {
  return {
    tables: tables.filter((table) => !table.description?.trim()).length,
    columns: tables.flatMap((table) => table.columns).filter((column) => !column.description?.trim()).length,
  }
}

// The server refuses an index on a column the table no longer has, so a column removed in the editor takes its indexes with it.
export function indexesFor(table: Table, columns: Column[]): Index[] | undefined {
  const ids = new Set(columns.map((column) => column.id))
  return table.indexes?.filter((index) => index.columnIds.every((id) => ids.has(id)))
}
