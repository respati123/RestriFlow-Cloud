import { describe, expect, test } from 'vitest'
import { diffOperations, EMPTY_HISTORY, recordHistory, redoHistory, undoHistory } from './dbdesign.history'
import type { Diagram, Operation, Relation, Table } from './dbdesign.model'

const column = (id: string, name: string, type = 'integer') => ({
  id,
  name,
  type,
  primaryKey: false,
  nullable: true,
  unique: false,
  autoIncrement: false,
  defaultValue: '',
})

const table = (id: string, name: string, x: number, y: number, columns: Table['columns'] = [column(`${id}-c`, 'id')]): Table => ({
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

// The server's rules for each operation, so a test can check that the operations really reach the target diagram.
function apply(diagram: Diagram, operation: Operation): Diagram {
  switch (operation.type) {
    case 'table.upsert':
      return { ...diagram, tables: [...diagram.tables.filter((item) => item.id !== operation.table.id), operation.table] }
    case 'table.move':
      return {
        ...diagram,
        tables: diagram.tables.map((item) => (item.id === operation.id ? { ...item, position: operation.position } : item)),
      }
    case 'table.remove':
      return {
        ...diagram,
        tables: diagram.tables.filter((item) => item.id !== operation.id),
        relations: diagram.relations.filter((item) => item.sourceTableId !== operation.id && item.targetTableId !== operation.id),
      }
    case 'relation.upsert':
      return { ...diagram, relations: [...diagram.relations.filter((item) => item.id !== operation.relation.id), operation.relation] }
    case 'relation.remove':
      return { ...diagram, relations: diagram.relations.filter((item) => item.id !== operation.id) }
    case 'dialect.set':
      return { ...diagram, dialect: operation.dialect }
  }
}

// Order does not matter for the result, so both sides are sorted by id before the comparison.
function canonical(diagram: Diagram) {
  const byId = <T extends { id: string }>(items: T[]) => [...items].sort((a, b) => a.id.localeCompare(b.id))
  return { dialect: diagram.dialect, tables: byId(diagram.tables), relations: byId(diagram.relations) }
}

const base = (): Diagram => ({
  dialect: 'postgresql',
  tables: [
    table('users', 'users', 0, 0, [column('u-id', 'id'), column('u-email', 'email', 'text')]),
    table('orders', 'orders', 400, 0, [column('o-id', 'id'), column('o-user', 'user_id')]),
  ],
  relations: [relation('r', 'orders', 'o-user', 'users', 'u-id')],
})

describe('diffOperations', () => {
  test('a position change is a move, and nothing else', () => {
    const target = base()
    target.tables[1] = { ...target.tables[1], position: { x: 500, y: 40 } }
    expect(diffOperations(base(), target)).toEqual([{ type: 'table.move', id: 'orders', position: { x: 500, y: 40 } }])
  })

  test('a table that comes back carries the database it belongs to', () => {
    const current = base()
    const removed = { ...current, tables: current.tables.slice(1), relations: [] }
    const ops = diffOperations(removed, current, 'db-analytics')
    expect(ops).toContainEqual({ type: 'table.upsert', databaseId: 'db-analytics', table: current.tables[0] })
  })

  test('a column change is an upsert of the table', () => {
    const target = base()
    target.tables[0] = { ...target.tables[0], columns: [column('u-id', 'id'), column('u-email', 'email', 'varchar(255)')] }
    const ops = diffOperations(base(), target)
    expect(ops).toEqual([{ type: 'table.upsert', table: target.tables[0] }])
  })

  test('the reverse of a diff brings the diagram back', () => {
    const current = base()
    const changed: Diagram = {
      dialect: 'postgresql',
      tables: [
        table('users', 'users', 0, 0, [column('u-id', 'id'), column('u-email', 'email', 'text'), column('u-name', 'name')]),
        table('payments', 'payments', 800, 0, [column('p-id', 'id')]),
      ],
      relations: [relation('r2', 'payments', 'p-id', 'users', 'u-id')],
    }
    const forward = diffOperations(current, changed).reduce(apply, current)
    expect(canonical(forward)).toEqual(canonical(changed))
    const backward = diffOperations(changed, current).reduce(apply, changed)
    expect(canonical(backward)).toEqual(canonical(current))
  })

  test('removing a table also removes the relations that use it', () => {
    const current = base()
    const target: Diagram = { ...base(), tables: [current.tables[0]], relations: [] }
    const ops = diffOperations(current, target)
    expect(ops).toEqual([
      { type: 'relation.remove', id: 'r' },
      { type: 'table.remove', id: 'orders' },
    ])
    expect(canonical(ops.reduce(apply, current))).toEqual(canonical(target))
  })
})

describe('history', () => {
  test('undo returns the last recorded diagram and redo returns the one it replaced', () => {
    const first = base()
    const second: Diagram = { ...base(), tables: [table('users', 'users', 10, 10, first.tables[0].columns)] }
    const history = recordHistory(EMPTY_HISTORY, first)
    const undone = undoHistory(history, second)
    expect(undone?.target).toBe(first)
    expect(undone?.history.future).toEqual([second])
    const redone = redoHistory(undone?.history ?? EMPTY_HISTORY, first)
    expect(redone?.target).toBe(second)
  })

  test('a new change clears the redo stack', () => {
    const first = base()
    const history = { past: [first], future: [base()] }
    expect(recordHistory(history, base()).future).toEqual([])
  })

  test('undo and redo do nothing when there is nothing to step to', () => {
    expect(undoHistory(EMPTY_HISTORY, base())).toBeNull()
    expect(redoHistory(EMPTY_HISTORY, base())).toBeNull()
  })

  test('history keeps the most recent entries only', () => {
    let history = EMPTY_HISTORY
    for (let index = 0; index < 150; index++)
      history = recordHistory(history, { ...base(), dialect: 'postgresql', tables: [table('t', 'x', index, 0)] })
    expect(history.past).toHaveLength(100)
  })
})

describe('diffOperations with several moves', () => {
  test('the moves of one change are one table.moveMany operation', () => {
    const target = base()
    target.tables[0] = { ...target.tables[0], position: { x: 10, y: 20 } }
    target.tables[1] = { ...target.tables[1], position: { x: 500, y: 40 } }
    expect(diffOperations(base(), target)).toEqual([
      {
        type: 'table.moveMany',
        moves: [
          { id: 'users', position: { x: 10, y: 20 } },
          { id: 'orders', position: { x: 500, y: 40 } },
        ],
      },
    ])
  })
})
