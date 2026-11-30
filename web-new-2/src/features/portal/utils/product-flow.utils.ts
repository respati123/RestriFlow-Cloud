import type { ApiNode, ProductFlowEdge, ProductFlowNode, SequenceData } from '../models/portal.model'

export type FlowLayoutDirection = 'TB' | 'LR'

export interface CollectionRequestOption {
  id: string
  name: string
  method: string
  url: string
}

export function flattenCollectionRequests(tree: ApiNode[] | undefined): CollectionRequestOption[] {
  if (!tree) return []
  const result: CollectionRequestOption[] = []
  const walk = (nodes: ApiNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'folder') {
        walk(node.children ?? [])
      } else if (node.kind === 'request') {
        result.push({
          id: node.id,
          name: node.name,
          method: (node.method ?? 'GET').toUpperCase(),
          url: node.url ?? '',
        })
      }
    }
  }
  walk(tree)
  return result
}

export function autoLayoutFlow<T extends Pick<ProductFlowNode, 'id' | 'x' | 'y'>>(
  nodes: T[],
  edges: ProductFlowEdge[],
  direction: FlowLayoutDirection = 'TB',
): T[] {
  if (nodes.length === 0) return nodes
  const inDegree = new Map<string, number>()
  const outgoing = new Map<string, string[]>()
  for (const node of nodes) {
    inDegree.set(node.id, 0)
    outgoing.set(node.id, [])
  }
  for (const edge of edges) {
    if (!inDegree.has(edge.from) || !inDegree.has(edge.to) || edge.from === edge.to) continue
    outgoing.get(edge.from)?.push(edge.to)
    inDegree.set(edge.to, (inDegree.get(edge.to) ?? 0) + 1)
  }

  const layer = new Map<string, number>()
  const queue: string[] = []
  for (const node of nodes) {
    if ((inDegree.get(node.id) ?? 0) === 0) {
      layer.set(node.id, 0)
      queue.push(node.id)
    }
  }
  if (queue.length === 0) {
    layer.set(nodes[0].id, 0)
    queue.push(nodes[0].id)
  }

  const visited = new Set<string>()
  while (queue.length > 0) {
    const id = queue.shift()
    if (id === undefined || visited.has(id)) continue
    visited.add(id)
    const currentLayer = layer.get(id) ?? 0
    for (const next of outgoing.get(id) ?? []) {
      const candidate = currentLayer + 1
      if ((layer.get(next) ?? -1) < candidate) {
        layer.set(next, candidate)
      }
      if (!visited.has(next)) queue.push(next)
    }
  }

  for (const node of nodes) {
    if (!layer.has(node.id)) layer.set(node.id, 0)
  }

  const groups = new Map<number, string[]>()
  for (const node of nodes) {
    const level = layer.get(node.id) ?? 0
    const list = groups.get(level) ?? []
    list.push(node.id)
    groups.set(level, list)
  }

  const coords = new Map<string, { x: number; y: number }>()
  for (const [level, ids] of groups.entries()) {
    ids.forEach((id, siblingIdx) => {
      if (direction === 'TB') {
        const offset = (siblingIdx - (ids.length - 1) / 2) * 240
        coords.set(id, { x: Math.round(offset), y: level * 128 })
      } else {
        const offset = (siblingIdx - (ids.length - 1) / 2) * 112
        coords.set(id, { x: level * 256, y: Math.round(offset) })
      }
    })
  }

  return nodes.map((node) => {
    const next = coords.get(node.id)
    return next ? { ...node, x: next.x, y: next.y } : node
  })
}

function escapeMermaid(value: string): string {
  return value.replace(/"/g, "'").replace(/\r?\n/g, ' ').trim()
}

function safeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_')
}

export function flowToMermaid(
  nodes: Pick<ProductFlowNode, 'id' | 'kind' | 'label'>[],
  edges: ProductFlowEdge[],
  direction: FlowLayoutDirection = 'TB',
): string {
  const lines = [direction === 'TB' ? 'flowchart TD' : 'flowchart LR']
  for (const node of nodes) {
    const id = safeId(node.id)
    const label = escapeMermaid(node.label)
    if (node.kind === 'start' || node.kind === 'end') lines.push(`  ${id}(["${label}"])`)
    else if (node.kind === 'decision') lines.push(`  ${id}{"${label}"}`)
    else if (node.kind === 'api') lines.push(`  ${id}[["${label}"]]`)
    else if (node.kind === 'subflow') lines.push(`  ${id}[["↗ ${label}"]]`)
    else lines.push(`  ${id}["${label}"]`)
  }
  for (const edge of edges) {
    const from = safeId(edge.from)
    const to = safeId(edge.to)
    const label = edge.label ? escapeMermaid(edge.label) : ''
    lines.push(label ? `  ${from} -->|"${label}"| ${to}` : `  ${from} --> ${to}`)
  }
  return lines.join('\n')
}

export function sequenceToMermaid(sequence: Pick<SequenceData, 'actors' | 'steps'>): string {
  const lines = ['sequenceDiagram']
  const actorIndex = new Map<string, number>()
  sequence.actors.forEach((actor, idx) => {
    actorIndex.set(actor.id, idx)
    lines.push(`  participant ${safeId(actor.id)} as ${escapeMermaid(actor.name)}`)
  })
  for (const step of sequence.steps) {
    const from = safeId(step.fromActorId)
    const to = safeId(step.toActorId)
    const label = escapeMermaid(step.label).replace(/:/g, ' -')
    if (step.kind === 'note') {
      const fromIdx = actorIndex.get(step.fromActorId) ?? 0
      const toIdx = actorIndex.get(step.toActorId) ?? fromIdx
      const span = fromIdx <= toIdx ? `${from},${to}` : `${to},${from}`
      lines.push(`  Note over ${span}: ${label}`)
    } else {
      const arrow = step.style === 'dashed' ? '-->>' : '->>'
      lines.push(`  ${from}${arrow}${to}: ${label}`)
    }
  }
  return lines.join('\n')
}
