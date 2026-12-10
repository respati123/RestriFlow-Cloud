import type { SQL } from 'bun'
import type { TicketDetails } from '@/models/ticket'

export interface TicketDetailsRow extends TicketDetails {
  issueId: string
  epicId: string
  roleCode: string | null
  ticketSeq: number | null
  readinessOverrideBy?: string | null
  readinessOverrideAt?: Date | null
  readinessOverrideReason?: string
  approvedBy?: string | null
  approvedAt?: Date | null
}

const columns = `issue_id AS "issueId", epic_id AS "epicId", role_code AS "roleCode", ticket_seq AS "ticketSeq", repo, goal, scope, design_notes AS "designNotes", code_follow AS "codeFollow", code_touch AS "codeTouch", ticket_acs AS "ticketAcs", required_tests AS "requiredTests", out_of_scope AS "outOfScope", skills, size, uses_api AS "usesApi", open_questions AS "openQuestions", readiness_override_by AS "readinessOverrideBy", readiness_override_at AS "readinessOverrideAt", readiness_override_reason AS "readinessOverrideReason", approved_by AS "approvedBy", approved_at AS "approvedAt"`

export async function findTicketDetails(db: SQL, issueId: string): Promise<TicketDetailsRow | undefined> {
  const [row] = await db`SELECT ${db.unsafe(columns)} FROM issue_ticket_details WHERE issue_id = ${issueId}`
  return row
}

// The next number for a role in an epic. The caller locks the epic row first, so two tickets never share one.
export async function nextTicketSeq(db: SQL, epicId: string, roleCode: string): Promise<number> {
  const [row] = await db`SELECT coalesce(max(ticket_seq), 0) + 1 AS seq FROM issue_ticket_details WHERE epic_id = ${epicId} AND role_code = ${roleCode}`
  return Number(row.seq)
}

export async function saveTicketDetails(db: SQL, row: TicketDetailsRow): Promise<void> {
  const ticketAcs = JSON.stringify(row.ticketAcs)
  const requiredTests = JSON.stringify(row.requiredTests)
  const skills = JSON.stringify(row.skills)
  await db`INSERT INTO issue_ticket_details (issue_id, epic_id, role_code, ticket_seq, repo, goal, scope, design_notes, code_follow, code_touch, ticket_acs, required_tests, out_of_scope, skills, size, uses_api, open_questions)
    VALUES (${row.issueId}, ${row.epicId}, ${row.roleCode}, ${row.ticketSeq}, ${row.repo}, ${row.goal}, ${row.scope}, ${row.designNotes}, ${row.codeFollow}, ${row.codeTouch},
      (${ticketAcs}::text)::jsonb, (${requiredTests}::text)::jsonb, ${row.outOfScope}, ARRAY(SELECT jsonb_array_elements_text((${skills}::text)::jsonb)), ${row.size}, ${row.usesApi}, ${row.openQuestions})
    ON CONFLICT (issue_id) DO UPDATE SET epic_id = EXCLUDED.epic_id, role_code = EXCLUDED.role_code, ticket_seq = EXCLUDED.ticket_seq, repo = EXCLUDED.repo, goal = EXCLUDED.goal,
      scope = EXCLUDED.scope, design_notes = EXCLUDED.design_notes, code_follow = EXCLUDED.code_follow, code_touch = EXCLUDED.code_touch, ticket_acs = EXCLUDED.ticket_acs,
      required_tests = EXCLUDED.required_tests, out_of_scope = EXCLUDED.out_of_scope, skills = EXCLUDED.skills, size = EXCLUDED.size, uses_api = EXCLUDED.uses_api,
      open_questions = EXCLUDED.open_questions, updated_at = now()`
}

export async function setTicketReadinessOverride(db: SQL, issueId: string, by: string, reason: string): Promise<void> {
  await db`UPDATE issue_ticket_details
    SET readiness_override_by = ${by}, readiness_override_at = now(), readiness_override_reason = ${reason}, updated_at = now()
    WHERE issue_id = ${issueId}`
}

export async function setTicketApproval(db: SQL, issueId: string, by: string): Promise<void> {
  await db`UPDATE issue_ticket_details SET approved_by = ${by}, approved_at = now(), updated_at = now() WHERE issue_id = ${issueId}`
}

export async function clearTicketApproval(db: SQL, issueId: string): Promise<void> {
  await db`UPDATE issue_ticket_details SET approved_by = NULL, approved_at = NULL, updated_at = now() WHERE issue_id = ${issueId}`
}

export async function clearTicketReadinessOverride(db: SQL, issueId: string): Promise<void> {
  await db`UPDATE issue_ticket_details
    SET readiness_override_by = NULL, readiness_override_at = NULL, readiness_override_reason = '', updated_at = now()
    WHERE issue_id = ${issueId}`
}

// The issues that block a ticket, that is, what it depends on.
export async function listBlockerIds(db: SQL, issueId: string): Promise<string[]> {
  const rows: Array<{ id: string }> = await db`SELECT from_id AS id FROM issue_links WHERE to_id = ${issueId} AND kind = 'blocks'`
  return rows.map((row) => row.id)
}

export async function deleteBlockersOf(db: SQL, issueId: string): Promise<void> {
  await db`DELETE FROM issue_links WHERE to_id = ${issueId} AND kind = 'blocks'`
}

// The points each member carries in work that is not done yet, across the project. Sub-tasks carry no points.
export async function openPointsByAssignee(db: SQL, projectId: string): Promise<Array<{ userId: string; points: number; count: number }>> {
  const rows: Array<{ userId: string; points: string | number; count: string | number }> = await db`
    SELECT assignee_id AS "userId", COALESCE(SUM(points), 0) AS points, COUNT(*) AS count
    FROM issues
    WHERE project_id = ${projectId} AND assignee_id IS NOT NULL AND type IN ('task', 'bug', 'story')
      AND status <> 'done'
    GROUP BY assignee_id`
  return rows.map((row) => ({ userId: row.userId, points: Number(row.points), count: Number(row.count) }))
}
