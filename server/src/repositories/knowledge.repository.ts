import type { SQL } from 'bun'
import type { KnowledgePage, KnowledgeSummary, KnowledgeVersion } from '@/models/knowledge'

export interface KnowledgePageRow extends KnowledgePage {
  id: string
  deleted: boolean
}

export interface KnowledgeContent {
  title: string
  summary: string
  category: string
  area: string | null
  body: string
}

const summaryColumns = `p.slug, p.title, p.summary, p.category, p.area, p.version, p.updated_at AS "updatedAt", u.email AS "updatedBy"`
const pages = 'FROM knowledge_pages p JOIN users u ON u.id = p.updated_by'

export async function listKnowledgeSummaries(db: SQL, workspaceId: string): Promise<KnowledgeSummary[]> {
  return db`SELECT ${db.unsafe(summaryColumns)} ${db.unsafe(pages)} WHERE p.workspace_id = ${workspaceId} AND p.deleted_at IS NULL ORDER BY p.category, p.slug`
}

export async function listKnowledgePages(db: SQL, workspaceId: string): Promise<KnowledgePage[]> {
  return db`SELECT ${db.unsafe(summaryColumns)}, p.body ${db.unsafe(pages)} WHERE p.workspace_id = ${workspaceId} AND p.deleted_at IS NULL ORDER BY p.category, p.slug`
}

// Includes a deleted page, which a save of the same slug brings back.
export async function findKnowledgeRow(db: SQL, workspaceId: string, slug: string, lock = false): Promise<KnowledgePageRow | undefined> {
  const [row] = await db`SELECT p.id, p.deleted_at IS NOT NULL AS deleted, ${db.unsafe(summaryColumns)}, p.body ${db.unsafe(pages)}
    WHERE p.workspace_id = ${workspaceId} AND p.slug = ${slug} ${db.unsafe(lock ? 'FOR UPDATE OF p' : '')}`
  return row
}

export async function countKnowledgePages(db: SQL, workspaceId: string): Promise<number> {
  const [row] = await db`SELECT count(*)::int AS count FROM knowledge_pages WHERE workspace_id = ${workspaceId} AND deleted_at IS NULL`
  return row.count
}

export async function insertKnowledgePage(db: SQL, id: string, workspaceId: string, slug: string, content: KnowledgeContent, userId: string): Promise<void> {
  await db`INSERT INTO knowledge_pages (id, workspace_id, slug, title, summary, category, area, body, version, updated_by)
    VALUES (${id}, ${workspaceId}, ${slug}, ${content.title}, ${content.summary}, ${content.category}, ${content.area}, ${content.body}, 1, ${userId})`
}

export async function updateKnowledgePage(db: SQL, id: string, version: number, content: KnowledgeContent, userId: string): Promise<void> {
  await db`UPDATE knowledge_pages SET title = ${content.title}, summary = ${content.summary}, category = ${content.category}, area = ${content.area},
    body = ${content.body}, version = ${version}, updated_by = ${userId}, updated_at = clock_timestamp(), deleted_at = NULL WHERE id = ${id}`
}

export async function insertKnowledgeVersion(db: SQL, pageId: string, version: number, content: KnowledgeContent, userId: string, apiKeyId: string | null): Promise<void> {
  await db`INSERT INTO knowledge_page_versions (page_id, version, title, summary, category, area, body, saved_by, api_key_id)
    VALUES (${pageId}, ${version}, ${content.title}, ${content.summary}, ${content.category}, ${content.area}, ${content.body}, ${userId}, ${apiKeyId})`
}

export async function hideKnowledgePage(db: SQL, id: string): Promise<void> {
  await db`UPDATE knowledge_pages SET deleted_at = clock_timestamp() WHERE id = ${id}`
}

export async function listKnowledgeVersions(db: SQL, pageId: string): Promise<KnowledgeVersion[]> {
  return db`SELECT v.version, v.saved_at AS "savedAt", u.email AS "savedBy" FROM knowledge_page_versions v JOIN users u ON u.id = v.saved_by
    WHERE v.page_id = ${pageId} ORDER BY v.version DESC LIMIT 100`
}

export async function findKnowledgeVersion(db: SQL, pageId: string, version: number): Promise<KnowledgePage | undefined> {
  const [row] = await db`SELECT p.slug, v.title, v.summary, v.category, v.area, v.body, v.version, v.saved_at AS "updatedAt", u.email AS "updatedBy"
    FROM knowledge_page_versions v JOIN knowledge_pages p ON p.id = v.page_id JOIN users u ON u.id = v.saved_by WHERE v.page_id = ${pageId} AND v.version = ${version}`
  return row
}

export interface PublishedDocumentRow {
  issueId: string
  key: string
  code: string | null
  title: string
  kind: 'spec' | 'contract'
  content: string
}

// The published spec and contract of every epic in the workspace. Drafts and replaced documents are not knowledge.
export async function listPublishedDocuments(db: SQL, workspaceId: string): Promise<PublishedDocumentRow[]> {
  return db`SELECT i.id AS "issueId", p.key || '-' || i.number AS key, i.feature_prefix || '-' || lpad(i.feature_number::text, 3, '0') AS code, i.title, d.kind, v.content
    FROM planning_documents d JOIN planning_document_versions v ON v.document_id = d.id AND v.version = d.current_version
    JOIN issues i ON i.id = d.epic_id JOIN projects p ON p.id = i.project_id
    WHERE p.workspace_id = ${workspaceId} AND d.kind IN ('spec', 'contract') AND d.status = 'approved'
    ORDER BY p.key, i.number, d.kind DESC`
}
