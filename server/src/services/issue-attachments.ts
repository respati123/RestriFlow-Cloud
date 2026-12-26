import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import type { ObjectStorage } from '@/lib/object-storage'
import {
  type AttachmentRow,
  countUploadedAttachmentRows,
  deleteAttachmentRow,
  findAttachmentRow,
  insertPendingAttachmentRow,
  listUploadedAttachmentRows,
  markAttachmentUploaded,
} from '@/repositories/issue-attachments.repository'
import { type Actor, type IssueScope, isAgent, loadVisible, logEvent } from '@/services/issues'
import { resolveProjectRoles } from '@/services/project-roles'

export const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024
export const MAX_ATTACHMENTS_PER_ISSUE = 20
const UPLOAD_TTL_SECONDS = 5 * 60
const DOWNLOAD_TTL_SECONDS = 15 * 60
const MIME_PATTERN = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,63}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,127}$/i

export interface IssueAttachmentDto {
  id: string
  fileName: string
  contentType: string
  sizeBytes: number
  uploadedBy: string | null
  createdAt: Date
  downloadUrl: string
}

function requireStorage(storage: ObjectStorage | null): ObjectStorage {
  if (!storage) throw new AppError('ATTACHMENT_STORAGE_NOT_CONFIGURED')
  return storage
}

function sanitizeFileName(raw: string): string {
  // Keep only the basename without control characters or path separators.
  const base = raw.split(/[\\/]/).pop() ?? ''
  // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping control chars from user filenames
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  if (!cleaned || cleaned.length > 255) throw new AppError('ATTACHMENT_INPUT_INVALID')
  return cleaned
}

function normalizeContentType(raw?: string): string {
  const trimmed = (raw ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
  if (!trimmed) return 'application/octet-stream'
  if (!MIME_PATTERN.test(trimmed)) throw new AppError('ATTACHMENT_INPUT_INVALID')
  return trimmed
}

function keySlug(fileName: string): string {
  const slug = fileName
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 80)
  return slug || 'file'
}

function toDto(row: AttachmentRow, storage: ObjectStorage): IssueAttachmentDto {
  return {
    id: row.id,
    fileName: row.fileName,
    contentType: row.contentType,
    sizeBytes: row.sizeBytes,
    uploadedBy: row.uploadedBy,
    createdAt: row.createdAt,
    downloadUrl: storage.presignGet(row.objectKey, { fileName: row.fileName, expiresInSeconds: DOWNLOAD_TTL_SECONDS }),
  }
}

export async function listAttachments(
  db: SQL,
  storage: ObjectStorage | null,
  scope: IssueScope,
  actor: Actor,
  ref: string,
): Promise<{ enabled: boolean; attachments: IssueAttachmentDto[] }> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const issue = await loadVisible(db, scope, actor, roles, ref)
  if (!storage) return { enabled: false, attachments: [] }
  const rows = await listUploadedAttachmentRows(db, issue.id)
  return { enabled: true, attachments: rows.map((row) => toDto(row, storage)) }
}

async function loadForAttachmentAccess(db: SQL, scope: IssueScope, actor: Actor, ref: string) {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const issue = await loadVisible(db, scope, actor, roles, ref)
  if (isAgent(actor) && roles.workspaceRole !== 'owner') throw new AppError('ISSUE_AGENT_FORBIDDEN')
  if (roles.workspaceRole === 'viewer') throw new AppError('ROLE_NOT_ALLOWED')
  return { issue, roles }
}

export async function presignAttachment(
  db: SQL,
  storage: ObjectStorage | null,
  scope: IssueScope,
  actor: Actor,
  ref: string,
  input: { fileName: string; contentType?: string; sizeBytes: number },
): Promise<{
  attachment: { id: string; fileName: string; contentType: string; sizeBytes: number; status: 'pending' }
  uploadUrl: string
  headers: Record<string, string>
}> {
  const store = requireStorage(storage)
  const { issue } = await loadForAttachmentAccess(db, scope, actor, ref)
  const fileName = sanitizeFileName(input.fileName)
  const contentType = normalizeContentType(input.contentType)
  if (!Number.isInteger(input.sizeBytes) || input.sizeBytes < 1 || input.sizeBytes > MAX_ATTACHMENT_BYTES) {
    throw new AppError('ATTACHMENT_INPUT_INVALID')
  }
  const existingCount = await countUploadedAttachmentRows(db, issue.id)
  if (existingCount >= MAX_ATTACHMENTS_PER_ISSUE) throw new AppError('ATTACHMENT_LIMIT_REACHED')

  const id = randomUUID()
  const objectKey = `attachments/${scope.workspaceId}/${scope.projectId}/${issue.id}/${id}-${keySlug(fileName)}`
  await insertPendingAttachmentRow(db, {
    id,
    issueId: issue.id,
    objectKey,
    fileName,
    contentType,
    sizeBytes: input.sizeBytes,
    uploadedBy: actor.userId,
  })
  const uploadUrl = store.presignPut(objectKey, { expiresInSeconds: UPLOAD_TTL_SECONDS })
  return {
    attachment: { id, fileName, contentType, sizeBytes: input.sizeBytes, status: 'pending' },
    uploadUrl,
    headers: { 'Content-Type': contentType },
  }
}

export async function completeAttachment(
  db: SQL,
  storage: ObjectStorage | null,
  scope: IssueScope,
  actor: Actor,
  ref: string,
  attachmentId: string,
): Promise<IssueAttachmentDto> {
  const store = requireStorage(storage)
  const { issue } = await loadForAttachmentAccess(db, scope, actor, ref)
  const row = await findAttachmentRow(db, issue.id, attachmentId)
  if (!row) throw new AppError('ATTACHMENT_NOT_FOUND')
  if (row.status === 'uploaded') return toDto(row, store)

  const object = await store.stat(row.objectKey)
  if (!object || object.size < 1 || object.size > MAX_ATTACHMENT_BYTES) {
    throw new AppError('ATTACHMENT_UPLOAD_INCOMPLETE')
  }
  const updated = await markAttachmentUploaded(db, row.id, object.size)
  await logEvent(db, scope, actor, issue.id, 'issue.attachment_added', { fileName: updated.fileName })
  return toDto(updated, store)
}

export async function deleteAttachment(
  db: SQL,
  storage: ObjectStorage | null,
  scope: IssueScope,
  actor: Actor,
  ref: string,
  attachmentId: string,
): Promise<void> {
  const store = requireStorage(storage)
  const { issue, roles } = await loadForAttachmentAccess(db, scope, actor, ref)
  const row = await findAttachmentRow(db, issue.id, attachmentId)
  if (!row) throw new AppError('ATTACHMENT_NOT_FOUND')
  const canDelete = roles.isApprover || issue.assigneeId === actor.userId || row.uploadedBy === actor.userId
  if (!canDelete) throw new AppError('ROLE_NOT_ALLOWED')
  await store.delete(row.objectKey)
  await deleteAttachmentRow(db, row.id)
  if (row.status === 'uploaded') {
    await logEvent(db, scope, actor, issue.id, 'issue.attachment_deleted', { fileName: row.fileName })
  }
}
