import type { SQL } from 'bun'

export interface AttachmentRow {
  id: string
  issueId: string
  objectKey: string
  fileName: string
  contentType: string
  sizeBytes: number
  status: 'pending' | 'uploaded'
  uploadedBy: string | null
  createdAt: Date
  completedAt: Date | null
}

const columns = `id, issue_id AS "issueId", object_key AS "objectKey", file_name AS "fileName", content_type AS "contentType", size_bytes::int AS "sizeBytes", status, uploaded_by AS "uploadedBy", created_at AS "createdAt", completed_at AS "completedAt"`

export async function listUploadedAttachmentRows(db: SQL, issueId: string): Promise<AttachmentRow[]> {
  return db`SELECT ${db.unsafe(columns)} FROM issue_attachments WHERE issue_id = ${issueId} AND status = 'uploaded' ORDER BY created_at, id`
}

export async function countUploadedAttachmentRows(db: SQL, issueId: string): Promise<number> {
  const [row] = await db`SELECT count(*)::int AS count FROM issue_attachments WHERE issue_id = ${issueId} AND status = 'uploaded'`
  return row?.count ?? 0
}

export async function findAttachmentRow(db: SQL, issueId: string, attachmentId: string): Promise<AttachmentRow | undefined> {
  const [row] = await db`SELECT ${db.unsafe(columns)} FROM issue_attachments WHERE issue_id = ${issueId} AND id = ${attachmentId}`
  return row
}

export async function insertPendingAttachmentRow(
  db: SQL,
  input: { id: string; issueId: string; objectKey: string; fileName: string; contentType: string; sizeBytes: number; uploadedBy: string },
): Promise<AttachmentRow> {
  const [row] = await db`
    INSERT INTO issue_attachments (id, issue_id, object_key, file_name, content_type, size_bytes, status, uploaded_by)
    VALUES (${input.id}, ${input.issueId}, ${input.objectKey}, ${input.fileName}, ${input.contentType}, ${input.sizeBytes}, 'pending', ${input.uploadedBy})
    RETURNING ${db.unsafe(columns)}
  `
  return row
}

export async function markAttachmentUploaded(db: SQL, attachmentId: string, sizeBytes: number): Promise<AttachmentRow> {
  const [row] = await db`
    UPDATE issue_attachments
    SET status = 'uploaded', size_bytes = ${sizeBytes}, completed_at = now()
    WHERE id = ${attachmentId}
    RETURNING ${db.unsafe(columns)}
  `
  return row
}

export async function deleteAttachmentRow(db: SQL, attachmentId: string): Promise<void> {
  await db`DELETE FROM issue_attachments WHERE id = ${attachmentId}`
}
