import type { SQL } from 'bun'

export interface DeletableIssue {
  id: string
  key: string
  type: string
  title: string
  status: string | null
  inSprint: boolean
}

export interface DeletableDocument {
  id: string
  kind: string
  title: string
  status: string
  sourceDocumentId: string | null
}

const list = (ids: string[]) => JSON.stringify(ids)

// The issues named and everything that goes with them: their children, and the tickets still numbered under a deleted
// epic, whose ticket fields the database would drop.
export async function listIssueSubtrees(db: SQL, projectId: string, rootIds: string[]): Promise<DeletableIssue[]> {
  return db`
    WITH RECURSIVE gone AS (
      SELECT id FROM issues WHERE project_id = ${projectId} AND id IN (SELECT jsonb_array_elements_text((${list(rootIds)}::text)::jsonb))
      UNION
      SELECT i.id FROM gone g JOIN issues i ON i.parent_id = g.id OR i.id IN (SELECT issue_id FROM issue_ticket_details WHERE epic_id = g.id)
    )
    SELECT i.id, p.key || '-' || i.number AS key, i.type, i.title, i.status, (i.sprint_id IS NOT NULL) AS "inSprint"
    FROM issues i JOIN projects p ON p.id = i.project_id
    WHERE i.id IN (SELECT id FROM gone) ORDER BY i.number`
}

export async function listDocumentsOfEpics(db: SQL, epicIds: string[]): Promise<DeletableDocument[]> {
  return db`SELECT id, kind, title, status, source_document_id AS "sourceDocumentId" FROM planning_documents
    WHERE epic_id IN (SELECT jsonb_array_elements_text((${list(epicIds)}::text)::jsonb)) ORDER BY created_at, id`
}

export async function countIssueRecords(db: SQL, workspaceId: string, issueIds: string[]): Promise<{ acceptanceCriteria: number; comments: number }> {
  const [row] = await db`
    WITH gone AS (SELECT jsonb_array_elements_text((${list(issueIds)}::text)::jsonb) AS id)
    SELECT (SELECT count(*) FROM acceptance_criteria WHERE epic_id IN (SELECT id FROM gone))::int AS "acceptanceCriteria",
      (SELECT count(*) FROM planning_comments WHERE workspace_id = ${workspaceId} AND target_id IN (SELECT id FROM gone))::int AS comments`
  return row
}

// The keys of the issues that stay but wait for one that goes.
export async function listUnblockedKeys(db: SQL, issueIds: string[]): Promise<string[]> {
  const rows: Array<{ key: string }> = await db`
    WITH gone AS (SELECT jsonb_array_elements_text((${list(issueIds)}::text)::jsonb) AS id)
    SELECT DISTINCT i.number, p.key || '-' || i.number AS key
    FROM issue_links l JOIN issues i ON i.id = l.to_id JOIN projects p ON p.id = i.project_id
    WHERE l.kind = 'blocks' AND l.from_id IN (SELECT id FROM gone) AND l.to_id NOT IN (SELECT id FROM gone) ORDER BY i.number`
  return rows.map((row) => row.key)
}

// Comments have no foreign key to their target. Every other record of an issue is removed by the database.
export async function deleteIssueRows(db: SQL, workspaceId: string, issueIds: string[]): Promise<void> {
  await db`DELETE FROM planning_comments WHERE workspace_id = ${workspaceId} AND target_id IN (SELECT jsonb_array_elements_text((${list(issueIds)}::text)::jsonb))`
  await db`DELETE FROM issues WHERE id IN (SELECT jsonb_array_elements_text((${list(issueIds)}::text)::jsonb))`
}
