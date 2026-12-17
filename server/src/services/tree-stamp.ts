import type { SQL } from 'bun'
import type { TreeNode } from '@/models/workspace'
import { findCommitInWorkspace } from '@/repositories/commits.repository'
import { parseSnapshot } from '@/lib/validation'

type Seen = { state: string; updatedAt?: string }

// What a node is, apart from its children and from when it changed. A folder is compared by its own fields and its place.
function stateOf(node: TreeNode, parentId: string): string {
  const { updatedAt: _updatedAt, ...rest } = node
  if (rest.kind === 'folder') {
    const { children: _children, ...folder } = rest
    return JSON.stringify({ parentId, folder })
  }
  return JSON.stringify({ parentId, request: rest })
}

function indexTree(tree: TreeNode[], parentId: string, into: Map<string, Seen[]>) {
  for (const node of tree) {
    into.set(node.id, [...(into.get(node.id) ?? []), { state: stateOf(node, parentId), updatedAt: node.updatedAt }])
    if (node.kind === 'folder') indexTree(node.children, node.id, into)
  }
}

function latest(times: Array<string | undefined>): string | undefined {
  return times.reduce<string | undefined>((best, time) => (time && (!best || time > best) ? time : best), undefined)
}

function stampLevel(nodes: TreeNode[], parentId: string, known: Map<string, Seen[]>, now: string): TreeNode[] {
  return nodes.map((node) => {
    const state = stateOf(node, parentId)
    const seen = known.get(node.id) ?? []
    const same = seen.filter((item) => item.state === state)
    // A node the parents already have, unchanged, keeps the time it was last changed. Anything else changed now.
    const time = same.length > 0 ? latest(same.map((item) => item.updatedAt)) : now
    if (node.kind === 'folder') {
      const { children, updatedAt: _updatedAt, ...folder } = node
      return { ...folder, ...(time ? { updatedAt: time } : {}), children: stampLevel(children, node.id, known, now) }
    }
    const { updatedAt: _updatedAt, ...request } = node
    return time ? { ...request, updatedAt: time } : request
  })
}

// Sets updatedAt on every node a commit changes, against its parent commits. A time sent by the client is ignored.
export function stampTree(tree: TreeNode[], parentTrees: TreeNode[][], now: string): TreeNode[] {
  const known = new Map<string, Seen[]>()
  for (const parent of parentTrees) indexTree(parent, '', known)
  return stampLevel(tree, '', known, now)
}

// The snapshot of a new commit, with its tree stamped against the parent commits in this workspace.
export async function stampSnapshot<T extends { tree: TreeNode[] }>(db: SQL, workspaceId: string, parentIds: string[], snapshot: T, now = new Date().toISOString()): Promise<T> {
  const parentTrees: TreeNode[][] = []
  for (const parentId of parentIds) {
    const parent = await findCommitInWorkspace(db, workspaceId, parentId)
    parentTrees.push(parent ? parseSnapshot(parent.snapshot).tree : [])
  }
  return { ...snapshot, tree: stampTree(snapshot.tree, parentTrees, now) }
}
