import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'

export interface PlanningEventInput {
  workspaceId: string
  actorId: string
  apiKeyId: string | null
  targetKind: string
  targetId: string
  action: string
  details?: Record<string, unknown>
}

export interface PlanningEventRow {
  id: string
  actorId: string
  apiKeyId: string | null
  apiKeyName: string | null
  targetKind: string
  targetId: string
  action: string
  createdAt: Date
}

export async function insertPlanningEvent(db: SQL, input: PlanningEventInput): Promise<void> {
  await db`INSERT INTO planning_events (id, workspace_id, actor_id, api_key_id, api_key_name, target_kind, target_id, action, details) VALUES (${randomUUID()}, ${input.workspaceId}, ${input.actorId}, ${input.apiKeyId}, (SELECT name FROM mcp_keys WHERE id = ${input.apiKeyId}), ${input.targetKind}, ${input.targetId}, ${input.action}, (${JSON.stringify(input.details ?? {})}::text)::jsonb)`
}

export interface TargetEventRow {
  id: string
  action: string
  details: Record<string, unknown>
  createdAt: Date
  actorId: string
  actorEmail: string | null
  actorName: string | null
  apiKeyName: string | null
}

// The events of one target, newest first, with who did each.
export async function listTargetEventRows(db: SQL, workspaceId: string, targetKind: string, targetId: string, limit: number): Promise<TargetEventRow[]> {
  return db`SELECT e.id, e.action, e.details, e.created_at AS "createdAt", e.actor_id AS "actorId", u.email AS "actorEmail", u.name AS "actorName", e.api_key_name AS "apiKeyName"
    FROM planning_events e LEFT JOIN users u ON u.id = e.actor_id
    WHERE e.workspace_id = ${workspaceId} AND e.target_kind = ${targetKind} AND e.target_id = ${targetId}
    ORDER BY e.created_at DESC, e.id DESC LIMIT ${limit}`
}

export async function listPlanningEventRows(db: SQL, workspaceId: string, limit: number): Promise<PlanningEventRow[]> {
  return db`SELECT id, actor_id AS "actorId", api_key_id AS "apiKeyId", api_key_name AS "apiKeyName", target_kind AS "targetKind", target_id AS "targetId", action, created_at AS "createdAt" FROM planning_events WHERE workspace_id = ${workspaceId} ORDER BY created_at DESC LIMIT ${limit}`
}
