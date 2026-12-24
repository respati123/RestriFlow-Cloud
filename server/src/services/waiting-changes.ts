import { isDeepStrictEqual } from 'node:util'
import { AppError } from '@/lib/errors/app-error'
import type { TreeNode } from '@/models/workspace'
import type { PendingChangeRecord } from '@/repositories/branch-pending-changes.repository'
import { applyApiOperations, parseApiOperations } from '@/services/api-operations'

// One waiting change, with the tree before it and after it. after is null for a change that no longer fits, for example
// because its folder was deleted. It is skipped, so it does not stop the branch.
export interface WaitingStep {
  change: PendingChangeRecord
  before: TreeNode[]
  after: TreeNode[] | null
}

export function replayWaiting(head: TreeNode[], waiting: PendingChangeRecord[]): WaitingStep[] {
  let tree = head
  return waiting.map((change) => {
    const before = tree
    try {
      tree = applyApiOperations(before, parseApiOperations(change.operations), change.id, true)
      return { change, before, after: tree }
    } catch (error) {
      if (error instanceof AppError) return { change, before, after: null }
      throw error
    }
  })
}

// The tree with every waiting change that fits.
export const treeAfter = (head: TreeNode[], steps: WaitingStep[]): TreeNode[] => steps.filter((step) => step.after).at(-1)?.after ?? head

type Fields = Record<string, unknown>
type Rows = Array<{ name: string; value: string; enabled: boolean; description?: string }>
type ResponseRow = { statusCode?: unknown; description?: unknown; content?: Array<{ mediaType?: unknown; schema?: unknown; example?: unknown }> }

const rows = (items: Rows) => items.map(({ name, value, enabled, description = '' }) => ({ name, value, enabled, description }))

// A request the way the desktop app would save it. It fills in empty fields and writes the params into the url as well,
// so without this an untouched request looks edited.
function requestFields({ id: _id, updatedAt: _updatedAt, ...request }: Extract<TreeNode, { kind: 'request' }>): Fields {
  const [address, query = ''] = request.url.split('#')[0].split('?')
  const fromUrl = [...new URLSearchParams(query)].map(([name, value]) => ({ name, value, enabled: true }))
  const { responses, ...rest } = request as typeof request & { responses?: ResponseRow[] }
  return {
    ...rest,
    url: address,
    params: rows(request.params?.length ? request.params : fromUrl),
    headers: rows(request.headers ?? [{ name: 'Accept', value: '*/*', enabled: true }]),
    auth: request.auth ?? { type: 'none' },
    bodyMode: request.bodyMode ?? (request.body.trim() ? 'json' : 'none'),
    bodyFields: request.bodyFields ?? [],
    pathParams: (rest as Fields).pathParams ?? [],
    documentation: request.documentation ?? '',
    responses: (responses ?? []).map(({ statusCode, description, content = [] }) => ({
      statusCode,
      description,
      content: content.map(({ mediaType, schema = '', example = '' }) => ({ mediaType, schema, example })),
    })),
  }
}

function fieldsById(nodes: TreeNode[], parentId = '', into = new Map<string, Fields>()): Map<string, Fields> {
  for (const node of nodes) {
    into.set(node.id, node.kind === 'folder' ? { parentId, name: node.name } : { parentId, ...requestFields(node) })
    if (node.kind === 'folder') fieldsById(node.children, node.id, into)
  }
  return into
}

// The waiting changes a pushed tree holds. named are the ones the pusher had pulled: there, a field the pusher changed
// further counts as well. For the others only the exact change does, because a teammate may have edited the same field.
// shortcut: a change is held as a whole. When a commit takes only a part, all of it is offered again. Split the change if that gets in the way.
export function committedBy(steps: WaitingStep[], pushed: TreeNode[], named: string[]): string[] {
  const now = fieldsById(pushed)
  const earlier: Array<Map<string, Fields>> = []
  const held: string[] = []
  for (const { change, before, after } of steps) {
    const was = fieldsById(before)
    earlier.push(was)
    if (after && holds(was, fieldsById(after), now, earlier, named.includes(change.id))) held.push(change.id)
  }
  return held
}

function holds(was: Map<string, Fields>, wanted: Map<string, Fields>, now: Map<string, Fields>, earlier: Array<Map<string, Fields>>, pulled: boolean): boolean {
  let touched = false
  for (const id of new Set([...was.keys(), ...wanted.keys()])) {
    const from = was.get(id)
    const to = wanted.get(id)
    if (isDeepStrictEqual(from, to)) continue
    touched = true
    const current = now.get(id)
    if (!from || !to) {
      if (Boolean(current) !== Boolean(to)) return false
      continue
    }
    if (!current) {
      if (pulled) continue
      return false
    }
    for (const key of new Set([...Object.keys(from), ...Object.keys(to)])) {
      if (isDeepStrictEqual(from[key], to[key]) || isDeepStrictEqual(current[key], to[key])) continue
      if (!pulled || earlier.some((tree) => tree.has(id) && isDeepStrictEqual(tree.get(id)?.[key], current[key]))) return false
    }
  }
  // Only the order of items changed, which the fields do not show.
  return touched || pulled
}
