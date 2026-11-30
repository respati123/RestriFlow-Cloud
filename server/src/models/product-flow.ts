import { z } from 'zod'

export const PRODUCT_FLOW_DIAGRAM_KINDS = ['flowchart', 'sequence'] as const
export type ProductFlowDiagramKind = (typeof PRODUCT_FLOW_DIAGRAM_KINDS)[number]

export const PRODUCT_FLOW_NODE_KINDS = ['start', 'screen', 'decision', 'api', 'subflow', 'end'] as const
export type ProductFlowNodeKind = (typeof PRODUCT_FLOW_NODE_KINDS)[number]

export const FLOW_LAYOUT_DIRECTIONS = ['TB', 'LR'] as const
export type FlowLayoutDirection = (typeof FLOW_LAYOUT_DIRECTIONS)[number]

export const SEQUENCE_STEP_KINDS = ['note', 'message'] as const
export type SequenceStepKind = (typeof SEQUENCE_STEP_KINDS)[number]

export const SEQUENCE_ARROW_STYLES = ['solid', 'dashed'] as const
export type SequenceArrowStyle = (typeof SEQUENCE_ARROW_STYLES)[number]

export const MAX_FLOW_NODES = 200
export const MAX_FLOW_EDGES = 400
export const MAX_SEQUENCE_ACTORS = 20
export const MAX_SEQUENCE_STEPS = 200

const idPattern = /^[\w-]+$/

const nullableId = z
  .union([z.string().trim().min(1).max(120), z.null()])
  .optional()
  .transform((v) => (v === undefined ? null : v))

const coordSchema = z.number().finite().min(-10000).max(10000)

export const productFlowNodeInputSchema = z.object({
  id: z.string().trim().min(1).max(64).regex(idPattern),
  kind: z.enum(PRODUCT_FLOW_NODE_KINDS),
  label: z.string().trim().min(1).max(120),
  description: z.string().max(500).optional().default(''),
  x: coordSchema.optional(),
  y: coordSchema.optional(),
  epicId: nullableId,
  issueId: nullableId,
  requestId: nullableId,
  targetFlowId: nullableId,
})

export const productFlowNodeSchema = productFlowNodeInputSchema.extend({
  x: coordSchema,
  y: coordSchema,
})

export const productFlowEdgeSchema = z.object({
  id: z.string().trim().min(1).max(64).regex(idPattern),
  from: z.string().trim().min(1).max(64).regex(idPattern),
  to: z.string().trim().min(1).max(64).regex(idPattern),
  label: z.string().trim().max(80).optional().default(''),
})

export const sequenceActorSchema = z.object({
  id: z.string().trim().min(1).max(64).regex(idPattern),
  name: z.string().trim().min(1).max(80),
})

export const sequenceStepSchema = z.object({
  id: z.string().trim().min(1).max(64).regex(idPattern),
  kind: z.enum(SEQUENCE_STEP_KINDS),
  label: z.string().trim().min(1).max(200),
  fromActorId: z.string().trim().min(1).max(64).regex(idPattern),
  toActorId: z.string().trim().min(1).max(64).regex(idPattern),
  style: z.enum(SEQUENCE_ARROW_STYLES).optional().default('solid'),
  epicId: nullableId,
  issueId: nullableId,
  requestId: nullableId,
  targetFlowId: nullableId,
})

export const sequenceDataSchema = z
  .object({
    actors: z.array(sequenceActorSchema).max(MAX_SEQUENCE_ACTORS),
    steps: z.array(sequenceStepSchema).max(MAX_SEQUENCE_STEPS),
  })
  .superRefine((data, ctx) => {
    const actorIds = new Set<string>()
    for (let i = 0; i < data.actors.length; i++) {
      const id = data.actors[i].id
      if (actorIds.has(id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['actors', i, 'id'], message: `Duplicate actor id: ${id}` })
      }
      actorIds.add(id)
    }
    const stepIds = new Set<string>()
    for (let i = 0; i < data.steps.length; i++) {
      const step = data.steps[i]
      if (stepIds.has(step.id)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['steps', i, 'id'], message: `Duplicate step id: ${step.id}` })
      }
      stepIds.add(step.id)
      if (!actorIds.has(step.fromActorId)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['steps', i, 'fromActorId'], message: `Unknown actor: ${step.fromActorId}` })
      }
      if (!actorIds.has(step.toActorId)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['steps', i, 'toActorId'], message: `Unknown actor: ${step.toActorId}` })
      }
    }
  })

export type ProductFlowNodeInput = z.infer<typeof productFlowNodeInputSchema>
export type ProductFlowNode = z.infer<typeof productFlowNodeSchema>
export type ProductFlowEdge = z.infer<typeof productFlowEdgeSchema>
export type SequenceActor = z.infer<typeof sequenceActorSchema>
export type SequenceStep = z.infer<typeof sequenceStepSchema>
export type SequenceData = z.infer<typeof sequenceDataSchema>

function validateGraph(nodes: Pick<ProductFlowNodeInput, 'id'>[], edges: ProductFlowEdge[], ctx: z.RefinementCtx) {
  const seenNodes = new Set<string>()
  for (let i = 0; i < nodes.length; i++) {
    const id = nodes[i].id
    if (seenNodes.has(id)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['nodes', i, 'id'], message: `Duplicate node id: ${id}` })
    }
    seenNodes.add(id)
  }

  const seenEdges = new Set<string>()
  for (let i = 0; i < edges.length; i++) {
    const edge = edges[i]
    if (seenEdges.has(edge.id)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['edges', i, 'id'], message: `Duplicate edge id: ${edge.id}` })
    }
    seenEdges.add(edge.id)
    if (!seenNodes.has(edge.from)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['edges', i, 'from'], message: `Unknown source node: ${edge.from}` })
    }
    if (!seenNodes.has(edge.to)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['edges', i, 'to'], message: `Unknown target node: ${edge.to}` })
    }
  }
}

export const flowGraphSchema = z
  .object({
    nodes: z.array(productFlowNodeSchema).max(MAX_FLOW_NODES),
    edges: z.array(productFlowEdgeSchema).max(MAX_FLOW_EDGES),
  })
  .superRefine((data, ctx) => validateGraph(data.nodes, data.edges, ctx))

export const createProductFlowBody = z
  .object({
    name: z.string().trim().min(1).max(120),
    description: z.string().max(2000).optional().default(''),
    diagramKind: z.enum(PRODUCT_FLOW_DIAGRAM_KINDS).optional().default('flowchart'),
    nodes: z.array(productFlowNodeInputSchema).max(MAX_FLOW_NODES).optional().default([]),
    edges: z.array(productFlowEdgeSchema).max(MAX_FLOW_EDGES).optional().default([]),
    autoLayout: z.enum(FLOW_LAYOUT_DIRECTIONS).optional(),
    sequence: sequenceDataSchema.nullable().optional().default(null),
  })
  .superRefine((data, ctx) => validateGraph(data.nodes, data.edges, ctx))

export const updateProductFlowBody = z
  .object({
    version: z.number().int().min(1),
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().max(2000).optional(),
    diagramKind: z.enum(PRODUCT_FLOW_DIAGRAM_KINDS).optional(),
    nodes: z.array(productFlowNodeInputSchema).max(MAX_FLOW_NODES).optional(),
    edges: z.array(productFlowEdgeSchema).max(MAX_FLOW_EDGES).optional(),
    autoLayout: z.enum(FLOW_LAYOUT_DIRECTIONS).optional(),
    sequence: sequenceDataSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.nodes && data.edges) {
      validateGraph(data.nodes, data.edges, ctx)
    }
  })

export type CreateProductFlowInput = z.infer<typeof createProductFlowBody>
export type UpdateProductFlowInput = z.infer<typeof updateProductFlowBody>

/** Layer-based BFS layout matching frontend autoLayoutFlow spacing (TB: 240x128, LR: 256x112). */
export function autoLayoutFlowNodes<T extends Pick<ProductFlowNodeInput, 'id'>>(
  nodes: T[],
  edges: Pick<ProductFlowEdge, 'from' | 'to'>[],
  direction: FlowLayoutDirection = 'TB',
): Array<Omit<T, 'x' | 'y'> & { x: number; y: number }> {
  if (nodes.length === 0) return []
  const inDegree = new Map<string, number>()
  const outgoing = new Map<string, string[]>()
  for (const node of nodes) {
    inDegree.set(node.id, 0)
    outgoing.set(node.id, [])
  }
  for (const edge of edges) {
    if (!inDegree.has(edge.from) || !inDegree.has(edge.to) || edge.from === edge.to) continue
    outgoing.get(edge.from)!.push(edge.to)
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
    const id = queue.shift()!
    if (visited.has(id)) continue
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
    const next = coords.get(node.id) ?? { x: 0, y: 0 }
    return { ...node, x: next.x, y: next.y }
  })
}

export function resolveFlowNodeCoords(
  nodes: ProductFlowNodeInput[],
  edges: ProductFlowEdge[],
  autoLayout?: FlowLayoutDirection,
): ProductFlowNode[] {
  const needsLayout = Boolean(autoLayout) || nodes.some((node) => node.x === undefined || node.y === undefined)
  if (needsLayout) {
    return autoLayoutFlowNodes(nodes, edges, autoLayout ?? 'TB')
  }
  return nodes.map((node) => ({ ...node, x: node.x ?? 0, y: node.y ?? 0 }))
}

export interface ResolvedEpicLink {
  id: string
  key?: string
  featureCode?: string | null
  title?: string
  missing?: boolean
}

export interface ResolvedIssueLink {
  id: string
  key?: string
  ticketCode?: string | null
  title?: string
  status?: string | null
  missing?: boolean
}

export interface ResolvedRequestLink {
  id: string
  name?: string
  method?: string
  path?: string
  missing?: boolean
}

export interface ResolvedFlowLink {
  id: string
  name?: string
  diagramKind?: ProductFlowDiagramKind
  missing?: boolean
}

export interface ProductFlowNodeLinks {
  epic: ResolvedEpicLink | null
  issue: ResolvedIssueLink | null
  request: ResolvedRequestLink | null
  targetFlow: ResolvedFlowLink | null
}

export interface ResolvedProductFlowNode extends ProductFlowNode {
  links: ProductFlowNodeLinks
}

export interface ResolvedSequenceStep extends SequenceStep {
  links: ProductFlowNodeLinks
}

export interface ResolvedSequenceData {
  actors: SequenceActor[]
  steps: ResolvedSequenceStep[]
}

export interface ProductFlowSummary {
  id: string
  projectId: string
  name: string
  description: string
  diagramKind: ProductFlowDiagramKind
  nodeCount: number
  edgeCount: number
  version: number
  createdBy: string | null
  updatedBy: string | null
  createdAt: Date
  updatedAt: Date
}

export interface ProductFlow {
  id: string
  projectId: string
  name: string
  description: string
  diagramKind: ProductFlowDiagramKind
  nodes: ResolvedProductFlowNode[]
  edges: ProductFlowEdge[]
  sequence: ResolvedSequenceData | null
  version: number
  mermaid: string
  createdBy: string | null
  updatedBy: string | null
  createdAt: Date
  updatedAt: Date
}

function escapeMermaidLabel(value: string): string {
  return value.replace(/"/g, "'").replace(/\r?\n/g, ' ').trim()
}

function safeMermaidId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_')
}

function formatMermaidNode(node: Pick<ProductFlowNode, 'id' | 'kind' | 'label'>): string {
  const id = safeMermaidId(node.id)
  const label = escapeMermaidLabel(node.label)
  switch (node.kind) {
    case 'start':
    case 'end':
      return `${id}(["${label}"])`
    case 'decision':
      return `${id}{"${label}"}`
    case 'api':
      return `${id}[["${label}"]]`
    case 'subflow':
      return `${id}[["↗ ${label}"]]`
    case 'screen':
    default:
      return `${id}["${label}"]`
  }
}

function detectMermaidDirection(nodes: Array<Pick<ProductFlowNode, 'id'> & Partial<Pick<ProductFlowNode, 'x' | 'y'>>>): 'TD' | 'LR' {
  if (nodes.length < 2) return 'LR'
  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  for (const node of nodes) {
    if (typeof node.x !== 'number' || typeof node.y !== 'number') return 'LR'
    minX = Math.min(minX, node.x)
    maxX = Math.max(maxX, node.x)
    minY = Math.min(minY, node.y)
    maxY = Math.max(maxY, node.y)
  }
  return maxY - minY > maxX - minX ? 'TD' : 'LR'
}

export function productFlowToMermaid(
  nodes: Array<Pick<ProductFlowNode, 'id' | 'kind' | 'label'> & Partial<Pick<ProductFlowNode, 'x' | 'y'>>>,
  edges: ProductFlowEdge[],
): string {
  const lines = [`flowchart ${detectMermaidDirection(nodes)}`]
  for (const node of nodes) {
    lines.push(`  ${formatMermaidNode(node)}`)
  }
  for (const edge of edges) {
    const from = safeMermaidId(edge.from)
    const to = safeMermaidId(edge.to)
    const label = edge.label ? escapeMermaidLabel(edge.label) : ''
    lines.push(label ? `  ${from} -->|"${label}"| ${to}` : `  ${from} --> ${to}`)
  }
  return lines.join('\n')
}

export function sequenceToMermaid(sequence: Pick<SequenceData, 'actors' | 'steps'>): string {
  const lines = ['sequenceDiagram']
  const actorIndex = new Map<string, number>()
  sequence.actors.forEach((actor, idx) => {
    actorIndex.set(actor.id, idx)
    lines.push(`  participant ${safeMermaidId(actor.id)} as ${escapeMermaidLabel(actor.name)}`)
  })
  for (const step of sequence.steps) {
    const from = safeMermaidId(step.fromActorId)
    const to = safeMermaidId(step.toActorId)
    const label = escapeMermaidLabel(step.label).replace(/:/g, ' -')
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

export function flowDiagramToMermaid(
  diagramKind: ProductFlowDiagramKind,
  nodes: Array<Pick<ProductFlowNode, 'id' | 'kind' | 'label'> & Partial<Pick<ProductFlowNode, 'x' | 'y'>>>,
  edges: ProductFlowEdge[],
  sequence: Pick<SequenceData, 'actors' | 'steps'> | null,
): string {
  if (diagramKind === 'sequence') {
    return sequenceToMermaid(sequence ?? { actors: [], steps: [] })
  }
  return productFlowToMermaid(nodes, edges)
}
