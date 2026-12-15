import type { SQL } from 'bun'
import type { ProductFlowDiagramKind, ProductFlowNode, SequenceData } from '@/models/product-flow'

export interface RequestBacklinkEpic {
  id: string
  projectId: string
  projectName: string
  key: string
  featureCode: string | null
  title: string
  status: string | null
}

export interface RequestBacklinkStory {
  id: string
  projectId: string
  projectName: string
  key: string
  type: string
  title: string
  status: string | null
  epicId: string | null
  epicKey: string | null
  epicFeatureCode: string | null
  epicTitle: string | null
}

export interface RequestBacklinkFlow {
  id: string
  projectId: string
  projectName: string
  name: string
  diagramKind: ProductFlowDiagramKind
  matchedLabels: string[]
}

export interface RequestBacklinks {
  epics: RequestBacklinkEpic[]
  stories: RequestBacklinkStory[]
  flows: RequestBacklinkFlow[]
}

export interface RawFlowBacklinkSource {
  id: string
  projectId: string
  projectName: string
  name: string
  diagramKind: ProductFlowDiagramKind
  nodes: unknown
  sequence: unknown
}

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

export function extractFlowBacklinks(
  rows: RawFlowBacklinkSource[],
  requestId: string,
): { flows: RequestBacklinkFlow[]; epicIds: string[] } {
  const flows: RequestBacklinkFlow[] = []
  const epicIds = new Set<string>()

  for (const row of rows) {
    const items: Array<{ label?: unknown; requestId?: unknown; epicId?: unknown }> =
      row.diagramKind === 'sequence'
        ? (parseSequence(row.sequence)?.steps ?? [])
        : parseJsonArray<ProductFlowNode>(row.nodes)

    const matchedLabels: string[] = []
    const seenLabels = new Set<string>()
    let matched = false

    for (const item of items) {
      if (item.requestId !== requestId) continue
      matched = true
      const label = typeof item.label === 'string' ? item.label.trim() : ''
      if (label && !seenLabels.has(label)) {
        seenLabels.add(label)
        matchedLabels.push(label)
      }
      if (typeof item.epicId === 'string' && item.epicId.trim()) {
        epicIds.add(item.epicId.trim())
      }
    }

    if (matched) {
      flows.push({
        id: row.id,
        projectId: row.projectId,
        projectName: row.projectName,
        name: row.name,
        diagramKind: row.diagramKind,
        matchedLabels,
      })
    }
  }

  return { flows, epicIds: [...epicIds] }
}

interface StoryContractBacklinkRow {
  id: string
  projectId: string
  projectName: string
  key: string
  type: string
  title: string
  status: string | null
  epicId: string | null
  epicKey: string | null
  epicFeatureCode: string | null
  epicTitle: string | null
  epicStatus: string | null
}

export async function listRequestBacklinks(db: SQL, workspaceId: string, requestId: string): Promise<RequestBacklinks> {
  const [storyRows, rawFlowRows] = await Promise.all([
    db`SELECT i.id, i.project_id AS "projectId", p.name AS "projectName",
        p.key || '-' || i.number AS key, i.type, i.title, i.status,
        ep.id AS "epicId",
        CASE WHEN ep.id IS NOT NULL THEN p.key || '-' || ep.number END AS "epicKey",
        CASE WHEN ep.feature_prefix IS NOT NULL THEN ep.feature_prefix || '-' || lpad(ep.feature_number::text, 3, '0') END AS "epicFeatureCode",
        ep.title AS "epicTitle", ep.status AS "epicStatus"
      FROM story_contracts sc
      JOIN issues i ON i.id = sc.story_id
      JOIN projects p ON p.id = i.project_id
      LEFT JOIN issues ep ON ep.id = i.parent_id AND ep.type = 'epic'
      WHERE p.workspace_id = ${workspaceId} AND sc.request_id = ${requestId}
      ORDER BY p.name ASC, i.number ASC`,
    db`SELECT pf.id, pf.project_id AS "projectId", p.name AS "projectName",
        pf.name, pf.diagram_kind AS "diagramKind", pf.nodes, pf.sequence_data AS "sequence"
      FROM product_flows pf
      JOIN projects p ON p.id = pf.project_id
      WHERE p.workspace_id = ${workspaceId}
      ORDER BY pf.updated_at DESC, pf.name ASC`,
  ])

  const epicMap = new Map<string, RequestBacklinkEpic>()
  const stories: RequestBacklinkStory[] = (storyRows as StoryContractBacklinkRow[]).map((row) => {
    if (row.epicId && row.epicKey && row.epicTitle) {
      epicMap.set(row.epicId, {
        id: row.epicId,
        projectId: row.projectId,
        projectName: row.projectName,
        key: row.epicKey,
        featureCode: row.epicFeatureCode,
        title: row.epicTitle,
        status: row.epicStatus,
      })
    }
    return {
      id: row.id,
      projectId: row.projectId,
      projectName: row.projectName,
      key: row.key,
      type: row.type,
      title: row.title,
      status: row.status,
      epicId: row.epicId,
      epicKey: row.epicKey,
      epicFeatureCode: row.epicFeatureCode,
      epicTitle: row.epicTitle,
    }
  })

  const flowSources: RawFlowBacklinkSource[] = (rawFlowRows as Array<Record<string, unknown>>).map((row) => ({
    id: String(row.id),
    projectId: String(row.projectId),
    projectName: String(row.projectName),
    name: String(row.name),
    diagramKind: row.diagramKind === 'sequence' ? 'sequence' : 'flowchart',
    nodes: row.nodes,
    sequence: row.sequence,
  }))

  const { flows, epicIds } = extractFlowBacklinks(flowSources, requestId)
  const missingEpicIds = epicIds.filter((id) => !epicMap.has(id))

  if (missingEpicIds.length > 0) {
    const extraEpics = await db`SELECT i.id, i.project_id AS "projectId", p.name AS "projectName",
        p.key || '-' || i.number AS key,
        CASE WHEN i.feature_prefix IS NOT NULL THEN i.feature_prefix || '-' || lpad(i.feature_number::text, 3, '0') END AS "featureCode",
        i.title, i.status
      FROM issues i
      JOIN projects p ON p.id = i.project_id
      WHERE p.workspace_id = ${workspaceId}
        AND i.type = 'epic'
        AND i.id = ANY(ARRAY(SELECT jsonb_array_elements_text((${JSON.stringify(missingEpicIds)}::text)::jsonb)))`
    for (const row of extraEpics as RequestBacklinkEpic[]) {
      epicMap.set(row.id, row)
    }
  }

  return {
    epics: [...epicMap.values()],
    stories,
    flows,
  }
}
