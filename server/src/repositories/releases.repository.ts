import type { SQL } from 'bun'
import type { IssueRow } from '@/models/issue'
import type { ProjectReleaseSummary, ReleaseChecklistItem, ReleaseStatus } from '@/models/release'

export interface ProjectReleaseRow extends ProjectReleaseSummary {
  releaseNotes: string
  checklist: ReleaseChecklistItem[]
}

const issueSelect = `i.id, i.project_id AS "projectId", i.number, p.key || '-' || i.number AS key, i.type, i.parent_id AS "parentId", i.title, i.description, i.acceptance_criteria AS "acceptanceCriteria", i.user_story_role AS "userStoryRole", i.user_story_action AS "userStoryAction", i.user_story_benefit AS "userStoryBenefit", i.flow, i.status, i.points, i.priority, i.rank::float8 AS rank, i.sprint_id AS "sprintId", i.release_id AS "releaseId", rel.name AS "releaseName", i.role, i.assignee_id AS "assigneeId", u.email AS "assigneeEmail", i.start_date::text AS "startDate", i.due_date::text AS "dueDate", i.source_document_id AS "sourceDocumentId", i.source_version AS "sourceVersion", i.source_section AS "sourceSection", i.source_reviewed_version AS "sourceReviewedVersion", (src.current_version > i.source_version AND coalesce(i.source_reviewed_version, i.source_version) < src.current_version) AS "sourceOutdated", i.design_approved_by AS "designApprovedBy", i.design_approved_at AS "designApprovedAt", i.test_case_id AS "testCaseId", i.feature_prefix AS "featurePrefix", i.feature_number AS "featureNumber", CASE WHEN i.feature_prefix IS NOT NULL THEN i.feature_prefix || '-' || lpad(i.feature_number::text, 3, '0') END AS "featureCode", CASE WHEN td.role_code IS NOT NULL THEN tep.feature_prefix || '-' || lpad(tep.feature_number::text, 3, '0') || '-' || td.role_code || '-' || td.ticket_seq END AS "ticketCode", td.size, (td.issue_id IS NOT NULL) AS "isTicket", i.published_at AS "publishedAt", i.created_by AS "createdBy", i.created_at AS "createdAt", i.updated_at AS "updatedAt"`
const issueFrom = 'FROM issues i JOIN projects p ON p.id = i.project_id LEFT JOIN project_releases rel ON rel.id = i.release_id LEFT JOIN users u ON u.id = i.assignee_id LEFT JOIN planning_documents src ON src.id = i.source_document_id LEFT JOIN issue_ticket_details td ON td.issue_id = i.id LEFT JOIN issues tep ON tep.id = td.epic_id'

function parseChecklist(value: unknown): ReleaseChecklistItem[] {
  let raw: unknown = value
  if (typeof value === 'string') {
    try {
      raw = JSON.parse(value)
    } catch {
      return []
    }
  }
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map(item => ({
      id: String(item.id ?? ''),
      title: String(item.title ?? ''),
      done: Boolean(item.done),
    }))
    .filter(item => item.id !== '' && item.title !== '')
}

function hydrateSummary(row: Record<string, unknown>): ProjectReleaseSummary {
  const checklist = parseChecklist(row.checklist)
  return {
    id: String(row.id),
    projectId: String(row.projectId),
    name: String(row.name),
    description: String(row.description ?? ''),
    status: (row.status === 'released' || row.status === 'archived' ? row.status : 'planned') as ReleaseStatus,
    targetDate: row.targetDate ? String(row.targetDate) : null,
    releasedAt: row.releasedAt ? (row.releasedAt instanceof Date ? row.releasedAt : new Date(String(row.releasedAt))) : null,
    totalIssues: Number(row.totalIssues ?? 0),
    doneIssues: Number(row.doneIssues ?? 0),
    totalPoints: Number(row.totalPoints ?? 0),
    donePoints: Number(row.donePoints ?? 0),
    checklistTotal: checklist.length,
    checklistDone: checklist.filter(item => item.done).length,
    createdBy: row.createdBy === null ? null : String(row.createdBy),
    updatedBy: row.updatedBy === null ? null : String(row.updatedBy),
    createdAt: row.createdAt instanceof Date ? row.createdAt : new Date(String(row.createdAt)),
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt : new Date(String(row.updatedAt)),
  }
}

function hydrateFull(row: Record<string, unknown>): ProjectReleaseRow {
  return {
    ...hydrateSummary(row),
    releaseNotes: String(row.releaseNotes ?? ''),
    checklist: parseChecklist(row.checklist),
  }
}

const summaryColumns = `r.id, r.project_id AS "projectId", r.name, r.description, r.status, r.target_date::text AS "targetDate", r.released_at AS "releasedAt", r.checklist, r.created_by AS "createdBy", r.updated_by AS "updatedBy", r.created_at AS "createdAt", r.updated_at AS "updatedAt",
  coalesce((SELECT count(*) FROM issues i WHERE i.release_id = r.id), 0)::int AS "totalIssues",
  coalesce((SELECT count(*) FROM issues i WHERE i.release_id = r.id AND i.status = 'done'), 0)::int AS "doneIssues",
  coalesce((SELECT sum(i.points) FROM issues i WHERE i.release_id = r.id), 0)::int AS "totalPoints",
  coalesce((SELECT sum(i.points) FROM issues i WHERE i.release_id = r.id AND i.status = 'done'), 0)::int AS "donePoints"`

const fullColumns = `${summaryColumns}, r.release_notes AS "releaseNotes"`

export async function listReleaseRows(db: SQL, projectId: string): Promise<ProjectReleaseSummary[]> {
  const rows = await db`SELECT ${db.unsafe(summaryColumns)}
    FROM project_releases r
    WHERE r.project_id = ${projectId}
    ORDER BY
      CASE r.status WHEN 'planned' THEN 0 WHEN 'released' THEN 1 ELSE 2 END ASC,
      coalesce(r.target_date, r.released_at::date, r.created_at::date) DESC,
      r.created_at DESC`
  return rows.map((row: Record<string, unknown>) => hydrateSummary(row))
}

export async function findReleaseRow(db: SQL, projectId: string, releaseId: string): Promise<ProjectReleaseRow | null> {
  const [row] = await db`SELECT ${db.unsafe(fullColumns)} FROM project_releases r WHERE r.project_id = ${projectId} AND r.id = ${releaseId}`
  return row ? hydrateFull(row as Record<string, unknown>) : null
}

export async function findReleaseByName(db: SQL, projectId: string, name: string): Promise<ProjectReleaseRow | null> {
  const [row] = await db`SELECT ${db.unsafe(fullColumns)} FROM project_releases r WHERE r.project_id = ${projectId} AND lower(r.name) = lower(${name})`
  return row ? hydrateFull(row as Record<string, unknown>) : null
}

export async function insertReleaseRow(
  db: SQL,
  input: {
    id: string
    projectId: string
    name: string
    description: string
    targetDate: string | null
    checklist: ReleaseChecklistItem[]
    userId: string
  },
): Promise<ProjectReleaseRow> {
  await db`INSERT INTO project_releases (id, project_id, name, description, target_date, checklist, created_by, updated_by)
    VALUES (${input.id}, ${input.projectId}, ${input.name}, ${input.description}, ${input.targetDate}, ${JSON.stringify(input.checklist)}::jsonb, ${input.userId}, ${input.userId})`
  return (await findReleaseRow(db, input.projectId, input.id))!
}

export async function updateReleaseRow(
  db: SQL,
  projectId: string,
  releaseId: string,
  patch: {
    name?: string
    description?: string
    status?: ReleaseStatus
    targetDate?: string | null
    releasedAt?: Date | null
    releaseNotes?: string
    checklist?: ReleaseChecklistItem[]
    userId: string
  },
): Promise<ProjectReleaseRow | null> {
  const existing = await findReleaseRow(db, projectId, releaseId)
  if (!existing) return null
  await db`UPDATE project_releases
    SET name = ${patch.name ?? existing.name},
        description = ${patch.description ?? existing.description},
        status = ${patch.status ?? existing.status},
        target_date = ${patch.targetDate !== undefined ? patch.targetDate : existing.targetDate},
        released_at = ${patch.releasedAt !== undefined ? patch.releasedAt : existing.releasedAt},
        release_notes = ${patch.releaseNotes ?? existing.releaseNotes},
        checklist = ${JSON.stringify(patch.checklist ?? existing.checklist)}::jsonb,
        updated_by = ${patch.userId},
        updated_at = now()
    WHERE project_id = ${projectId} AND id = ${releaseId}`
  return findReleaseRow(db, projectId, releaseId)
}

export async function deleteReleaseRow(db: SQL, projectId: string, releaseId: string): Promise<boolean> {
  const rows = await db`DELETE FROM project_releases WHERE project_id = ${projectId} AND id = ${releaseId} RETURNING id`
  return rows.length > 0
}

export async function listIssuesInRelease(db: SQL, projectId: string, releaseId: string): Promise<IssueRow[]> {
  return db`SELECT ${db.unsafe(issueSelect)} ${db.unsafe(issueFrom)}
    WHERE i.project_id = ${projectId} AND i.release_id = ${releaseId}
    ORDER BY i.number ASC`
}

export async function assignIssuesToRelease(db: SQL, projectId: string, releaseId: string, issueIds: string[]): Promise<void> {
  if (issueIds.length === 0) return
  await db`UPDATE issues
    SET release_id = ${releaseId}, updated_at = now()
    WHERE project_id = ${projectId}
      AND type IN ('story', 'task', 'bug')
      AND id = ANY(ARRAY(SELECT jsonb_array_elements_text((${JSON.stringify(issueIds)}::text)::jsonb)))
      AND (release_id IS NULL OR release_id NOT IN (SELECT id FROM project_releases WHERE project_id = ${projectId} AND released_at IS NOT NULL))`
}

export async function unassignIssuesFromRelease(db: SQL, projectId: string, releaseId: string, issueIds: string[]): Promise<void> {
  if (issueIds.length === 0) return
  await db`UPDATE issues
    SET release_id = NULL, updated_at = now()
    WHERE project_id = ${projectId}
      AND release_id = ${releaseId}
      AND id = ANY(ARRAY(SELECT jsonb_array_elements_text((${JSON.stringify(issueIds)}::text)::jsonb)))`
}

export async function assignSprintIssuesToRelease(db: SQL, projectId: string, releaseId: string, sprintId: string): Promise<void> {
  await db`UPDATE issues
    SET release_id = ${releaseId}, updated_at = now()
    WHERE project_id = ${projectId}
      AND sprint_id = ${sprintId}
      AND type IN ('story', 'task', 'bug')
      AND (release_id IS NULL OR release_id NOT IN (SELECT id FROM project_releases WHERE project_id = ${projectId} AND released_at IS NOT NULL))`
}

export async function assignEpicIssuesToRelease(db: SQL, projectId: string, releaseId: string, epicId: string): Promise<void> {
  await db`UPDATE issues
    SET release_id = ${releaseId}, updated_at = now()
    WHERE project_id = ${projectId}
      AND parent_id = ${epicId}
      AND type IN ('story', 'task', 'bug')
      AND (release_id IS NULL OR release_id NOT IN (SELECT id FROM project_releases WHERE project_id = ${projectId} AND released_at IS NOT NULL))`
}

export async function moveIncompleteReleaseIssues(
  db: SQL,
  projectId: string,
  fromReleaseId: string,
  targetReleaseId: string | null,
): Promise<void> {
  await db`UPDATE issues
    SET release_id = ${targetReleaseId}, updated_at = now()
    WHERE project_id = ${projectId}
      AND release_id = ${fromReleaseId}
      AND (status IS NULL OR status <> 'done')`
}
