// The DBDesign diagram as the DBDesign server stores it. The server checks every change; these helpers only lay out and
// build the data the editor sends.

export const DIALECTS = ['postgresql', 'mysql', 'sqlite'] as const
export type Dialect = (typeof DIALECTS)[number]

export const DIALECT_LABELS: Record<Dialect, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MySQL 8.4',
  sqlite: 'SQLite 3',
}

export const COLUMN_TYPES: Record<Dialect, string[]> = {
  postgresql: [
    'uuid',
    'text',
    'varchar(255)',
    'integer',
    'bigint',
    'boolean',
    'date',
    'timestamp',
    'timestamptz',
    'numeric(12,2)',
    'jsonb',
    'bytea',
  ],
  mysql: ['char(36)', 'varchar(255)', 'text', 'integer', 'bigint', 'boolean', 'date', 'datetime', 'timestamp', 'decimal(12,2)', 'json'],
  sqlite: ['integer', 'real', 'text', 'blob', 'numeric'],
}

export const ON_DELETE_OPTIONS = ['NO ACTION', 'CASCADE', 'SET NULL', 'RESTRICT', 'SET DEFAULT'] as const
export type OnDelete = (typeof ON_DELETE_OPTIONS)[number]

export interface Point {
  x: number
  y: number
}

export interface Column {
  id: string
  name: string
  type: string
  primaryKey: boolean
  nullable: boolean
  unique: boolean
  autoIncrement: boolean
  defaultValue: string
  description?: string
}

// Written by an agent through MCP; the portal only reads them. An index has columns or an expression.
export interface Index {
  id: string
  name: string
  columnIds: string[]
  expression?: string
  unique: boolean
  method?: string
  where?: string
}

export interface Check {
  id: string
  name: string
  expression: string
}

export interface Table {
  id: string
  name: string
  position: Point
  softDelete: boolean
  columns: Column[]
  description?: string
  indexes?: Index[]
  checks?: Check[]
}

export interface Relation {
  id: string
  sourceTableId: string
  sourceColumnId: string
  targetTableId: string
  targetColumnId: string
  onDelete: OnDelete
}

// One database: its dialect, tables, and relations. The canvas, layout, and history work on one database at a time.
export interface Diagram {
  dialect: Dialect
  tables: Table[]
  relations: Relation[]
}

export interface DatabaseInfo {
  id: string
  name: string
  dialect: Dialect
  position: number
}

// A database inside the workspace DBDesign. One with deletedAt is in the trash and can be restored.
export interface Database extends Diagram, DatabaseInfo {
  deletedAt: string | null
  schemaUpdatedAt?: string
}

// What the DBDesign server stores for a project: every database of the workspace.
export interface DbdesignDiagram {
  format: 2
  databases: Database[]
}

export interface ProjectDetail {
  id: string
  name: string
  diagram_json: DbdesignDiagram
  version: number
  updated_at: string
  owner_id: string
  // What the caller may do: owner and editors change the diagram, viewers only read it.
  role: 'owner' | 'editor' | 'viewer'
}

// The workspace DBDesign as the portal summarizes it. A trashed one has no databases until it is restored.
export interface WorkspaceDbdesign {
  linkId: string
  projectId: string
  name: string
  trashed: boolean
  databases: Array<{ id: string; name: string; dialect: Dialect; tableCount: number; deletedAt: string | null }>
}

// One saved version that changed a table, as the DBDesign server records it. `author` is the member's email, or null when
// the account is gone. `via` is 'mcp' when an agent wrote it through the MCP tools.
export interface HistoryChange {
  kind: 'added' | 'removed' | 'changed'
  tableId: string
  tableName: string
  columnId?: string
  columnName?: string
  field: string
  before?: unknown
  after?: unknown
}

// A relation line the server routed with its automatic layout, from the source table to the target.
export interface LayoutRoute {
  id: string
  points: Point[]
}

export interface HistoryEntry {
  version: number
  via: 'editor' | 'mcp'
  createdAt: string
  author: string | null
  changes: HistoryChange[]
}

export type Operation =
  | { type: 'dialect.set'; databaseId?: string; dialect: Dialect }
  | { type: 'database.upsert'; database: DatabaseInfo }
  | { type: 'database.remove'; id: string }
  | { type: 'database.restore'; id: string }
  | { type: 'table.upsert'; databaseId?: string; table: Table }
  | { type: 'table.remove'; id: string }
  | { type: 'table.move'; id: string; position: Point }
  | { type: 'table.moveMany'; moves: { id: string; position: Point }[] }
  | { type: 'relation.upsert'; relation: Relation }
  | { type: 'relation.remove'; id: string }

// Layout of a table card on the canvas. The canvas positions cards by their top-left corner in these units.
export const TABLE_WIDTH = 248
// These match EntityCard: a 48px header, a 4px inset above and below the rows, 28px rows, and a 1px border on each side.
const HEADER_HEIGHT = 48
const BODY_PADDING = 4
const ROW_HEIGHT = 28
const BORDER = 2

export function tableRowCount(table: Table): number {
  return table.columns.length + (table.softDelete ? 1 : 0)
}

export function tableHeight(table: Table): number {
  return HEADER_HEIGHT + Math.max(1, tableRowCount(table)) * ROW_HEIGHT + 2 * BODY_PADDING + BORDER
}

// The height of a column's row centre. A relation line leaves the card at this height.
export function columnY(table: Table, columnIndex: number): number {
  return table.position.y + HEADER_HEIGHT + BODY_PADDING + columnIndex * ROW_HEIGHT + ROW_HEIGHT / 2
}

export function newId(): string {
  return crypto.randomUUID()
}

export function idColumn(dialect: Dialect): Column {
  const type = dialect === 'postgresql' ? 'uuid' : dialect === 'mysql' ? 'char(36)' : 'integer'
  return { id: newId(), name: 'id', type, primaryKey: true, nullable: false, unique: false, autoIncrement: false, defaultValue: '' }
}

export function newColumn(dialect: Dialect, name = 'column'): Column {
  return {
    id: newId(),
    name,
    type: COLUMN_TYPES[dialect][0],
    primaryKey: false,
    nullable: true,
    unique: false,
    autoIncrement: false,
    defaultValue: '',
  }
}

// A new table starts with an id column and goes to the first free grid position, so it never lands on another card.
export function newTable(dialect: Dialect, name: string, existing: Table[]): Table {
  return { id: newId(), name, position: freePosition(existing), softDelete: false, columns: [idColumn(dialect)] }
}

export function freePosition(existing: Table[]): Point {
  const step = 40
  for (let row = 0; row < 50; row++) {
    for (let column = 0; column < 4; column++) {
      const candidate = { x: 64 + column * (TABLE_WIDTH + step), y: 64 + row * 240 }
      const taken = existing.some(
        (table) => Math.abs(table.position.x - candidate.x) < TABLE_WIDTH && Math.abs(table.position.y - candidate.y) < tableHeight(table),
      )
      if (!taken) return candidate
    }
  }
  return { x: 64, y: 64 }
}

// A table name the server accepts: one to 63 characters, no duplicate of another table's name (ignoring case).
export function tableNameProblem(name: string, others: Table[], current?: string): string | null {
  const trimmed = name.trim()
  if (!trimmed) return 'empty'
  if (trimmed.length > 63) return 'long'
  const lower = trimmed.toLowerCase()
  if (others.some((table) => table.name.toLowerCase() === lower && table.name !== current)) return 'duplicate'
  return null
}

export function relationLabel(relation: Relation, diagram: Diagram): string {
  const source = diagram.tables.find((table) => table.id === relation.sourceTableId)
  const target = diagram.tables.find((table) => table.id === relation.targetTableId)
  const sourceColumn = source?.columns.find((column) => column.id === relation.sourceColumnId)
  const targetColumn = target?.columns.find((column) => column.id === relation.targetColumnId)
  return `${source?.name ?? '?'}.${sourceColumn?.name ?? '?'} → ${target?.name ?? '?'}.${targetColumn?.name ?? '?'}`
}

export function activeDatabases(diagram: DbdesignDiagram): Database[] {
  return diagram.databases.filter((database) => !database.deletedAt)
}

// A database name the server accepts: one to 63 characters, unique in the DBDesign (ignoring case), trashed ones included.
export function databaseNameProblem(name: string, databases: Database[], currentId?: string): 'empty' | 'long' | 'duplicate' | null {
  const trimmed = name.trim()
  if (!trimmed) return 'empty'
  if (trimmed.length > 63) return 'long'
  const lower = trimmed.toLowerCase()
  if (databases.some((database) => database.id !== currentId && database.name.toLowerCase() === lower)) return 'duplicate'
  return null
}
