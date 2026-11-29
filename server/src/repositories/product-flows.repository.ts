import type { SQL } from 'bun'
import type { ProductFlowDiagramKind, ProductFlowEdge, ProductFlowNode, SequenceData } from '@/models/product-flow'

export interface ProductFlowRow {
  id: string
  projectId: string
  name: string
  description: string
  diagramKind: ProductFlowDiagramKind
  nodes: ProductFlowNode[]
  edges: ProductFlowEdge[]
  sequence: SequenceData | null
  version: number
  createdBy: string | null
  updatedBy: string | null
  createdAt: Date
  updatedAt: Date
}

export interface ProductFlowSummaryRow {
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

const columns = `id, project_id AS "projectId", name, description, diagram_kind AS "diagramKind", nodes, edges, sequence_data AS "sequence", version, created_by AS "createdBy", updated_by AS "updatedBy", created_at AS "createdAt", updated_at AS "updatedAt"`

function parseJsonArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[]
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value)
      return Array.isArray(parsed) ? (parsed as T[]) : []
    } catch {
      return []
    }
  }
  return []
}

function parseSequence(value: unknown): SequenceData | null {
  if (!value) return null
  let obj: unknown = value
  if (typeof value === 'string') {
    try {
      obj = JSON.parse(value)
    } catch {
      return null
    }
  }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null
  const rec = obj as Record<string, unknown>
  return {
    actors: Array.isArray(rec.actors) ? (rec.actors as SequenceData['actors']) : [],
    steps: Array.isArray(rec.steps) ? (rec.steps as SequenceData['steps']) : [],
  }
}

function hydrate(row: Record<string, unknown>): ProductFlowRow {
  return {
    id: String(row.id),
    projectId: String(row.projectId),
    name: String(row.name),
    description: String(row.description ?? ''),
    diagramKind: row.diagramKind === 'sequence' ? 'sequence' : 'flowchart',
    nodes: parseJsonArray<ProductFlowNode>(row.nodes),
    edges: parseJsonArray<ProductFlowEdge>(row.edges),
    sequence: parseSequence(row.sequence),
    version: Number(row.version),
    createdBy: row.createdBy === null ? null : String(row.createdBy),
    updatedBy: row.updatedBy === null ? null : String(row.updatedBy),
    createdAt: row.createdAt instanceof Date ? row.createdAt : new Date(String(row.createdAt)),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt : new Date(String(row.updatedAt)),
  }
}

export async function listProductFlowRows(db: SQL, projectId: string): Promise<ProductFlowSummaryRow[]> {
  const rows = await db`SELECT id, project_id AS "projectId", name, description, diagram_kind AS "diagramKind",
      CASE WHEN diagram_kind = 'sequence' THEN COALESCE(jsonb_array_length(sequence_data->'steps'), 0)::int ELSE jsonb_array_length(nodes)::int END AS "nodeCount",
      CASE WHEN diagram_kind = 'sequence' THEN COALESCE(jsonb_array_length(sequence_data->'actors'), 0)::int ELSE jsonb_array_length(edges)::int END AS "edgeCount",
      version, created_by AS "createdBy", updated_by AS "updatedBy", created_at AS "createdAt", updated_at AS "updatedAt"
    FROM product_flows
    WHERE project_id = ${projectId}
    ORDER BY updated_at DESC, name ASC`
  return rows.map((row: Record<string, unknown>) => ({
    id: String(row.id),
    projectId: String(row.projectId),
    name: String(row.name),
    description: String(row.description ?? ''),
    diagramKind: row.diagramKind === 'sequence' ? 'sequence' : 'flowchart',
    nodeCount: Number(row.nodeCount ?? 0),
    edgeCount: Number(row.edgeCount ?? 0),
    version: Number(row.version),
    createdBy: row.createdBy === null ? null : String(row.createdBy),
    updatedBy: row.updatedBy === null ? null : String(row.updatedBy),
    createdAt: row.createdAt instanceof Date ? row.createdAt : new Date(String(row.createdAt)),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt : new Date(String(row.updatedAt)),
  }))
}

export async function findProductFlowRow(db: SQL, projectId: string, flowId: string): Promise<ProductFlowRow | null> {
  const [row] = await db`SELECT ${db.unsafe(columns)} FROM product_flows WHERE project_id = ${projectId} AND id = ${flowId}`
  return row ? hydrate(row as Record<string, unknown>) : null
}

export async function insertProductFlowRow(
  db: SQL,
  input: {
    id: string
    projectId: string
    name: string
    description: string
    diagramKind: ProductFlowDiagramKind
    nodes: ProductFlowNode[]
    edges: ProductFlowEdge[]
    sequence: SequenceData | null
    userId: string
  },
): Promise<ProductFlowRow> {
  const sequenceJson = input.sequence ? JSON.stringify(input.sequence) : null
  const [row] = await db`INSERT INTO product_flows (id, project_id, name, description, diagram_kind, nodes, edges, sequence_data, version, created_by, updated_by)
    VALUES (${input.id}, ${input.projectId}, ${input.name}, ${input.description}, ${input.diagramKind}, (${JSON.stringify(input.nodes)}::text)::jsonb, (${JSON.stringify(input.edges)}::text)::jsonb, (${sequenceJson}::text)::jsonb, 1, ${input.userId}, ${input.userId})
    RETURNING ${db.unsafe(columns)}`
  return hydrate(row as Record<string, unknown>)
}

export async function updateProductFlowRow(
  db: SQL,
  projectId: string,
  flowId: string,
  expectedVersion: number,
  patch: {
    name: string
    description: string
    diagramKind: ProductFlowDiagramKind
    nodes: ProductFlowNode[]
    edges: ProductFlowEdge[]
    sequence: SequenceData | null
    userId: string
  },
): Promise<ProductFlowRow | null> {
  const sequenceJson = patch.sequence ? JSON.stringify(patch.sequence) : null
  const [row] = await db`UPDATE product_flows
    SET name = ${patch.name},
        description = ${patch.description},
        diagram_kind = ${patch.diagramKind},
        nodes = (${JSON.stringify(patch.nodes)}::text)::jsonb,
        edges = (${JSON.stringify(patch.edges)}::text)::jsonb,
        sequence_data = (${sequenceJson}::text)::jsonb,
        version = version + 1,
        updated_by = ${patch.userId},
        updated_at = now()
    WHERE project_id = ${projectId} AND id = ${flowId} AND version = ${expectedVersion}
    RETURNING ${db.unsafe(columns)}`
  return row ? hydrate(row as Record<string, unknown>) : null
}

export async function deleteProductFlowRow(db: SQL, projectId: string, flowId: string): Promise<boolean> {
  const rows = await db`DELETE FROM product_flows WHERE project_id = ${projectId} AND id = ${flowId} RETURNING id`
  return rows.length > 0
}

export async function listAllProductFlowRows(db: SQL, projectId: string): Promise<ProductFlowRow[]> {
  const rows = await db`SELECT ${db.unsafe(columns)} FROM product_flows WHERE project_id = ${projectId} ORDER BY updated_at DESC, name ASC`
  return rows.map((row: Record<string, unknown>) => hydrate(row as Record<string, unknown>))
}

export interface IssueLinkMeta {
  id: string
  type: string
  key: string
  featureCode: string | null
  ticketCode: string | null
  title: string
  status: string | null
}

export async function findIssueLinkMeta(db: SQL, projectId: string, ids: string[]): Promise<IssueLinkMeta[]> {
  if (ids.length === 0) return []
  const rows = await db`SELECT i.id, i.type, p.key || '-' || i.number AS key,
      CASE WHEN i.feature_prefix IS NOT NULL THEN i.feature_prefix || '-' || lpad(i.feature_number::text, 3, '0') END AS "featureCode",
      CASE WHEN td.role_code IS NOT NULL THEN tep.feature_prefix || '-' || lpad(tep.feature_number::text, 3, '0') || '-' || td.role_code || '-' || td.ticket_seq END AS "ticketCode",
      i.title, i.status
    FROM issues i
    JOIN projects p ON p.id = i.project_id
    LEFT JOIN issue_ticket_details td ON td.issue_id = i.id
    LEFT JOIN issues tep ON tep.id = td.epic_id
    WHERE i.project_id = ${projectId} AND i.id = ANY(ARRAY(SELECT jsonb_array_elements_text((${JSON.stringify(ids)}::text)::jsonb)))`
  return rows as IssueLinkMeta[]
}

export interface FlowLinkMeta {
  id: string
  name: string
  diagramKind: ProductFlowDiagramKind
}

export async function findFlowLinkMeta(db: SQL, projectId: string, ids: string[]): Promise<FlowLinkMeta[]> {
  if (ids.length === 0) return []
  const rows = await db`SELECT id, name, diagram_kind AS "diagramKind"
    FROM product_flows
    WHERE project_id = ${projectId} AND id = ANY(ARRAY(SELECT jsonb_array_elements_text((${JSON.stringify(ids)}::text)::jsonb)))`
  return rows.map((row: Record<string, unknown>) => ({
    id: String(row.id),
    name: String(row.name),
    diagramKind: row.diagramKind === 'sequence' ? 'sequence' : 'flowchart',
  }))
}
