import type { SQL } from 'bun'

export interface WorkEpicRow {
  id: string
  code: string
  title: string
  published: boolean
  createdBy: string
  specStatus: string | null
  contractStatus: string | null
  hasUiDesign: boolean
  tickets: number
  // Backend, frontend and mobile tickets, which QA waits for before testing the epic.
  buildTickets: number
  openBuildTickets: number
  unreleasedBuildTickets: number
  criteriaWithoutTestCase: number
}

const documentStatus = (kind: 'spec' | 'contract') => `(SELECT d.status FROM planning_documents d WHERE d.epic_id = i.id AND d.kind = '${kind}' AND d.status NOT IN ('superseded', 'discarded'))`
const buildTickets = (where: string) => `(SELECT count(*)::int FROM issues t LEFT JOIN project_releases r ON r.id = t.release_id WHERE t.parent_id = i.id AND t.type = 'task' AND t.role IN ('backend', 'frontend', 'mobile') ${where})`

// Every epic of a project with what the work list needs to know about it.
export async function listWorkEpics(db: SQL, projectId: string): Promise<WorkEpicRow[]> {
  return db`SELECT i.id, i.feature_prefix || '-' || lpad(i.feature_number::text, 3, '0') AS code, i.title, i.published_at IS NOT NULL AS published, i.created_by AS "createdBy",
    ${db.unsafe(documentStatus('spec'))} AS "specStatus", ${db.unsafe(documentStatus('contract'))} AS "contractStatus",
    EXISTS (SELECT 1 FROM story_designs sd WHERE sd.story_id = i.id) AS "hasUiDesign",
    (SELECT count(*)::int FROM issues t WHERE t.parent_id = i.id AND t.type = 'task') AS tickets,
    ${db.unsafe(buildTickets(''))} AS "buildTickets",
    ${db.unsafe(buildTickets("AND t.status <> 'done'"))} AS "openBuildTickets",
    ${db.unsafe(buildTickets("AND r.status IS DISTINCT FROM 'released'"))} AS "unreleasedBuildTickets",
    (SELECT count(*)::int FROM acceptance_criteria ac WHERE ac.epic_id = i.id AND ac.status = 'active' AND NOT EXISTS (SELECT 1 FROM story_test_cases tc WHERE tc.ac_id = ac.id)) AS "criteriaWithoutTestCase"
    FROM issues i WHERE i.project_id = ${projectId} AND i.type = 'epic' ORDER BY i.number`
}

// The members of a project who hold a role there, or one role. Viewers hold none.
export async function listRoleHolderIds(db: SQL, workspaceId: string, projectId: string, discipline: string | null): Promise<string[]> {
  const rows: Array<{ id: string }> = await db`SELECT DISTINCT pm.user_id AS id FROM project_members pm JOIN memberships m ON m.user_id = pm.user_id AND m.workspace_id = ${workspaceId}
    WHERE pm.project_id = ${projectId} AND m.role <> 'viewer' AND (${discipline}::text IS NULL OR pm.discipline = ${discipline})`
  return rows.map((row) => row.id)
}

// The tickets and bugs that waited for this one, have an assignee, and wait for nothing else.
export async function listUnblockedIssueIds(db: SQL, blockerId: string): Promise<string[]> {
  const rows: Array<{ id: string }> = await db`SELECT i.id FROM issue_links l JOIN issues i ON i.id = l.to_id
    WHERE l.from_id = ${blockerId} AND l.kind = 'blocks' AND i.type IN ('task', 'bug') AND i.status <> 'done' AND i.assignee_id IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM issue_links o JOIN issues b ON b.id = o.from_id WHERE o.to_id = i.id AND o.kind = 'blocks' AND b.status IS DISTINCT FROM 'done')
    ORDER BY i.number`
  return rows.map((row) => row.id)
}

export async function listEpicAssigneeIds(db: SQL, epicId: string): Promise<string[]> {
  const rows: Array<{ id: string }> = await db`SELECT DISTINCT assignee_id AS id FROM issues WHERE parent_id = ${epicId} AND type = 'task' AND status <> 'done' AND assignee_id IS NOT NULL`
  return rows.map((row) => row.id)
}
