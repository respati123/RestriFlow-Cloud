// Undo and redo for the diagram. The server only accepts operations, so undoing a change means sending the operations that
// turn the current diagram back into an earlier one. Each history entry is a diagram the server has already stored.
import type { Diagram, Operation, Relation, Table } from './dbdesign.model'

export const HISTORY_LIMIT = 100

export interface History {
  past: Diagram[]
  future: Diagram[]
}

export const EMPTY_HISTORY: History = { past: [], future: [] }

// Records the diagram as it was before a change. A new change ends any redo.
export function recordHistory(history: History, before: Diagram): History {
  return { past: [...history.past, before].slice(-HISTORY_LIMIT), future: [] }
}

// Steps back to the last recorded diagram. `present` is the diagram now, which redo returns to.
export function undoHistory(history: History, present: Diagram): { history: History; target: Diagram } | null {
  const target = history.past[history.past.length - 1]
  if (!target) return null
  return { history: { past: history.past.slice(0, -1), future: [present, ...history.future] }, target }
}

export function redoHistory(history: History, present: Diagram): { history: History; target: Diagram } | null {
  const [target, ...rest] = history.future
  if (!target) return null
  return { history: { past: [...history.past, present].slice(-HISTORY_LIMIT), future: rest }, target }
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function sameShape(a: Table, b: Table): boolean {
  return a.name === b.name && a.softDelete === b.softDelete && sameJson(a.columns, b.columns)
}

// The operations that take `current` to `target`. Relations go first, so no relation points at a column that is removed;
// tables go last, so no relation is left pointing at a removed table. The dialect is not part of history: it is fixed once tables exist.
// `databaseId` goes on table.upsert, so a table that comes back lands in the database it was in.
export function diffOperations(current: Diagram, target: Diagram, databaseId?: string): Operation[] {
  const operations: Operation[] = []
  const relationAt = (list: Relation[], id: string) => list.find((relation) => relation.id === id)

  for (const relation of current.relations) {
    const next = relationAt(target.relations, relation.id)
    if (!next || !sameJson(next, relation)) operations.push({ type: 'relation.remove', id: relation.id })
  }
  for (const table of target.tables) {
    const now = current.tables.find((item) => item.id === table.id)
    if (!now || !sameShape(now, table))
      operations.push(databaseId ? { type: 'table.upsert', databaseId, table } : { type: 'table.upsert', table })
    else if (!sameJson(now.position, table.position)) operations.push({ type: 'table.move', id: table.id, position: table.position })
  }
  for (const relation of target.relations) {
    const now = relationAt(current.relations, relation.id)
    if (!now || !sameJson(now, relation)) operations.push({ type: 'relation.upsert', relation })
  }
  for (const table of current.tables) {
    if (!target.tables.some((item) => item.id === table.id)) operations.push({ type: 'table.remove', id: table.id })
  }
  return mergeMoves(operations)
}

// Moves of one change go out as one operation, so the server saves and broadcasts once instead of once per table.
function mergeMoves(operations: Operation[]): Operation[] {
  const moves = operations.flatMap((operation) =>
    operation.type === 'table.move' ? [{ id: operation.id, position: operation.position }] : [],
  )
  if (moves.length < 2) return operations
  const merged: Operation[] = []
  let placed = false
  for (const operation of operations) {
    if (operation.type !== 'table.move') merged.push(operation)
    else if (!placed) {
      merged.push({ type: 'table.moveMany', moves })
      placed = true
    }
  }
  return merged
}
