import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import { parseInput } from '@/lib/parse-input'
import { isRecord } from '@/lib/validation'
import {
  createProductFlowBody,
  flowDiagramToMermaid,
  flowGraphSchema,
  type ProductFlow,
  type ProductFlowNodeLinks,
  type ProductFlowSummary,
  resolveFlowNodeCoords,
  type ResolvedProductFlowNode,
  type ResolvedSequenceData,
  updateProductFlowBody,
} from '@/models/product-flow'
import {
  deleteProductFlowRow,
  findFlowLinkMeta,
  findIssueLinkMeta,
  findProductFlowRow,
  type FlowLinkMeta,
  insertProductFlowRow,
  type IssueLinkMeta,
  listAllProductFlowRows,
  listProductFlowRows,
  type ProductFlowRow,
  updateProductFlowRow,
} from '@/repositories/product-flows.repository'
import { findHeadSnapshot } from '@/repositories/stories.repository'
import { type Actor, type IssueScope } from '@/services/issues'
import { resolveProjectRoles } from '@/services/project-roles'
import { contractPath } from '@/services/stories'

interface SnapshotRequestInfo {
  id: string
  name: string
  method: string
  path: string
}

function indexSnapshotRequests(snapshot: unknown): Map<string, SnapshotRequestInfo> {
  const index = new Map<string, SnapshotRequestInfo>()
  const walk = (nodes: unknown) => {
    if (!Array.isArray(nodes)) return
    for (const node of nodes) {
      if (!isRecord(node)) continue
      if (node.kind === 'folder') walk(node.children)
      if (node.kind !== 'request' || typeof node.id !== 'string') continue
      index.set(node.id, {
        id: node.id,
        name: String(node.name ?? ''),
        method: String(node.method ?? 'GET').toUpperCase(),
        path: contractPath(String(node.url ?? '')),
      })
    }
  }
  if (isRecord(snapshot)) walk(snapshot.tree)
  return index
}

function buildLinks(
  refs: { epicId?: string | null; issueId?: string | null; requestId?: string | null; targetFlowId?: string | null },
  issueById: Map<string, IssueLinkMeta>,
  requestIndex: Map<string, SnapshotRequestInfo>,
  flowById: Map<string, FlowLinkMeta>,
): ProductFlowNodeLinks {
  const epicMeta = refs.epicId ? issueById.get(refs.epicId) : undefined
  const issueMeta = refs.issueId ? issueById.get(refs.issueId) : undefined
  const reqMeta = refs.requestId ? requestIndex.get(refs.requestId) : undefined
  const flowMeta = refs.targetFlowId ? flowById.get(refs.targetFlowId) : undefined
  return {
    epic: refs.epicId
      ? epicMeta
        ? { id: epicMeta.id, key: epicMeta.key, featureCode: epicMeta.featureCode, title: epicMeta.title }
        : { id: refs.epicId, missing: true }
      : null,
    issue: refs.issueId
      ? issueMeta
        ? { id: issueMeta.id, key: issueMeta.key, ticketCode: issueMeta.ticketCode, title: issueMeta.title, status: issueMeta.status }
        : { id: refs.issueId, missing: true }
      : null,
    request: refs.requestId
      ? reqMeta
        ? { id: reqMeta.id, name: reqMeta.name, method: reqMeta.method, path: reqMeta.path }
        : { id: refs.requestId, missing: true }
      : null,
    targetFlow: refs.targetFlowId
      ? flowMeta
        ? { id: flowMeta.id, name: flowMeta.name, diagramKind: flowMeta.diagramKind }
        : { id: refs.targetFlowId, missing: true }
      : null,
  }
}

async function resolveFlow(db: SQL, scope: IssueScope, row: ProductFlowRow): Promise<ProductFlow> {
  const issueIds = new Set<string>()
  const requestIds = new Set<string>()
  const flowIds = new Set<string>()

  const collectRefs = (item: { epicId?: string | null; issueId?: string | null; requestId?: string | null; targetFlowId?: string | null }) => {
    if (item.epicId) issueIds.add(item.epicId)
    if (item.issueId) issueIds.add(item.issueId)
    if (item.requestId) requestIds.add(item.requestId)
    if (item.targetFlowId) flowIds.add(item.targetFlowId)
  }

  for (const node of row.nodes) collectRefs(node)
  for (const step of row.sequence?.steps ?? []) collectRefs(step)

  const [issueRows, requestIndex, flowRows] = await Promise.all([
    findIssueLinkMeta(db, scope.projectId, [...issueIds]),
    requestIds.size > 0 ? findHeadSnapshot(db, scope.workspaceId).then(indexSnapshotRequests) : Promise.resolve(new Map<string, SnapshotRequestInfo>()),
    findFlowLinkMeta(db, scope.projectId, [...flowIds]),
  ])

  const issueById = new Map(issueRows.map((item) => [item.id, item]))
  const flowById = new Map(flowRows.map((item) => [item.id, item]))

  const resolvedNodes: ResolvedProductFlowNode[] = row.nodes.map((node) => ({
    ...node,
    targetFlowId: node.targetFlowId ?? null,
    links: buildLinks(node, issueById, requestIndex, flowById),
  }))

  const resolvedSequence: ResolvedSequenceData | null = row.sequence
    ? {
        actors: row.sequence.actors,
        steps: row.sequence.steps.map((step) => ({
          ...step,
          epicId: step.epicId ?? null,
          issueId: step.issueId ?? null,
          requestId: step.requestId ?? null,
          targetFlowId: step.targetFlowId ?? null,
          links: buildLinks(step, issueById, requestIndex, flowById),
        })),
      }
    : null

  return {
    id: row.id,
    projectId: row.projectId,
    name: row.name,
    description: row.description,
    diagramKind: row.diagramKind,
    nodes: resolvedNodes,
    edges: row.edges,
    sequence: resolvedSequence,
    version: row.version,
    mermaid: flowDiagramToMermaid(row.diagramKind, row.nodes, row.edges, row.sequence),
    createdBy: row.createdBy,
    updatedBy: row.updatedBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export async function listProductFlows(db: SQL, scope: IssueScope, actor: Actor): Promise<ProductFlowSummary[]> {
  await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  return listProductFlowRows(db, scope.projectId)
}

export async function getProductFlow(db: SQL, scope: IssueScope, actor: Actor, flowId: string): Promise<ProductFlow> {
  await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const row = await findProductFlowRow(db, scope.projectId, flowId)
  if (!row) throw new AppError('PRODUCT_FLOW_NOT_FOUND')
  return resolveFlow(db, scope, row)
}

export async function createProductFlow(db: SQL, scope: IssueScope, actor: Actor, input: unknown): Promise<ProductFlow> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  const parsed = parseInput(createProductFlowBody, input, 'PRODUCT_FLOW_INPUT_INVALID')
  const nodes = parsed.diagramKind === 'sequence'
    ? []
    : resolveFlowNodeCoords(parsed.nodes, parsed.edges, parsed.autoLayout)
  const edges = parsed.diagramKind === 'sequence' ? [] : parsed.edges
  const row = await insertProductFlowRow(db, {
    id: randomUUID(),
    projectId: scope.projectId,
    name: parsed.name,
    description: parsed.description,
    diagramKind: parsed.diagramKind,
    nodes,
    edges,
    sequence: parsed.diagramKind === 'sequence' ? (parsed.sequence ?? { actors: [], steps: [] }) : null,
    userId: actor.userId,
  })
  return resolveFlow(db, scope, row)
}

export async function updateProductFlow(db: SQL, scope: IssueScope, actor: Actor, flowId: string, input: unknown): Promise<ProductFlow> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  const parsed = parseInput(updateProductFlowBody, input, 'PRODUCT_FLOW_INPUT_INVALID')
  const existing = await findProductFlowRow(db, scope.projectId, flowId)
  if (!existing) throw new AppError('PRODUCT_FLOW_NOT_FOUND')
  const nextKind = parsed.diagramKind ?? existing.diagramKind
  const nextSequence = nextKind === 'sequence'
    ? (parsed.sequence !== undefined ? parsed.sequence : existing.sequence ?? { actors: [], steps: [] })
    : null
  let nextNodes = existing.nodes
  let nextEdges = existing.edges
  if (nextKind === 'sequence') {
    nextNodes = []
    nextEdges = []
  } else {
    const mergedEdges = parsed.edges ?? existing.edges
    const resolvedNodes = resolveFlowNodeCoords(parsed.nodes ?? existing.nodes, mergedEdges, parsed.autoLayout)
    const validated = parseInput(flowGraphSchema, { nodes: resolvedNodes, edges: mergedEdges }, 'PRODUCT_FLOW_INPUT_INVALID')
    nextNodes = validated.nodes
    nextEdges = validated.edges
  }
  const updated = await updateProductFlowRow(db, scope.projectId, flowId, parsed.version, {
    name: parsed.name ?? existing.name,
    description: parsed.description ?? existing.description,
    diagramKind: nextKind,
    nodes: nextNodes,
    edges: nextEdges,
    sequence: nextSequence,
    userId: actor.userId,
  })
  if (!updated) throw new AppError('PRODUCT_FLOW_VERSION_CONFLICT')
  return resolveFlow(db, scope, updated)
}

export async function deleteProductFlow(db: SQL, scope: IssueScope, actor: Actor, flowId: string): Promise<void> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  const deleted = await deleteProductFlowRow(db, scope.projectId, flowId)
  if (!deleted) throw new AppError('PRODUCT_FLOW_NOT_FOUND')
}

export interface LinkedFlowSummary {
  id: string
  name: string
  version: number
  mermaid: string
}

// Product flows that contain at least one node or sequence step pointing at the ticket or its parent epic.
export async function linkedFlowsForTicket(
  db: SQL,
  projectId: string,
  issueId: string,
  parentEpicId: string | null,
): Promise<LinkedFlowSummary[]> {
  const matches = (item: { epicId?: string | null; issueId?: string | null }) =>
    item.issueId === issueId || (parentEpicId !== null && (item.epicId === parentEpicId || item.issueId === parentEpicId))

  const rows = await listAllProductFlowRows(db, projectId)
  return rows
    .filter((row) => row.nodes.some(matches) || (row.sequence?.steps.some(matches) ?? false))
    .map((row) => ({
      id: row.id,
      name: row.name,
      version: row.version,
      mermaid: flowDiagramToMermaid(row.diagramKind, row.nodes, row.edges, row.sequence),
    }))
}
