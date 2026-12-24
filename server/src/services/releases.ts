import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import { parseInput } from '@/lib/parse-input'
import {
  assignReleaseIssuesBody,
  createReleaseBody,
  generateReleaseNotesMarkdown,
  type ProjectRelease,
  type ProjectReleaseSummary,
  publishReleaseBody,
  STARTER_RELEASE_CHECKLIST,
  updateReleaseBody,
} from '@/models/release'
import {
  assignEpicIssuesToRelease,
  assignIssuesToRelease,
  assignSprintIssuesToRelease,
  deleteReleaseRow,
  findReleaseByName,
  findReleaseRow,
  insertReleaseRow,
  listIssuesInRelease,
  listReleaseRows,
  moveIncompleteReleaseIssues,
  type ProjectReleaseRow,
  unassignIssuesFromRelease,
  updateReleaseRow,
} from '@/repositories/releases.repository'
import { type Actor, type IssueScope } from '@/services/issues'
import { resolveProjectRoles } from '@/services/project-roles'

async function hydrateRelease(db: SQL, scope: IssueScope, row: ProjectReleaseRow): Promise<ProjectRelease> {
  const issues = await listIssuesInRelease(db, scope.projectId, row.id)
  return {
    ...row,
    issues,
  }
}

export async function listReleases(db: SQL, scope: IssueScope, actor: Actor): Promise<ProjectReleaseSummary[]> {
  await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  return listReleaseRows(db, scope.projectId)
}

export async function getRelease(db: SQL, scope: IssueScope, actor: Actor, releaseId: string): Promise<ProjectRelease> {
  await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  const row = await findReleaseRow(db, scope.projectId, releaseId)
  if (!row) throw new AppError('RELEASE_NOT_FOUND')
  return hydrateRelease(db, scope, row)
}

export async function createRelease(db: SQL, scope: IssueScope, actor: Actor, input: unknown): Promise<ProjectRelease> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  const parsed = parseInput(createReleaseBody, input, 'RELEASE_INPUT_INVALID')
  if (await findReleaseByName(db, scope.projectId, parsed.name)) {
    throw new AppError('RELEASE_NAME_TAKEN')
  }
  const checklist =
    parsed.checklist !== undefined
      ? parsed.checklist
      : parsed.withStarterChecklist
        ? STARTER_RELEASE_CHECKLIST.map(item => ({ ...item }))
        : []
  const row = await insertReleaseRow(db, {
    id: randomUUID(),
    projectId: scope.projectId,
    name: parsed.name,
    description: parsed.description,
    targetDate: parsed.targetDate,
    checklist,
    userId: actor.userId,
  })
  return hydrateRelease(db, scope, row)
}

export async function updateRelease(
  db: SQL,
  scope: IssueScope,
  actor: Actor,
  releaseId: string,
  input: unknown,
): Promise<ProjectRelease> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  const parsed = parseInput(updateReleaseBody, input, 'RELEASE_INPUT_INVALID')
  const existing = await findReleaseRow(db, scope.projectId, releaseId)
  if (!existing) throw new AppError('RELEASE_NOT_FOUND')
  if (parsed.name !== undefined && parsed.name.toLowerCase() !== existing.name.toLowerCase()) {
    const taken = await findReleaseByName(db, scope.projectId, parsed.name)
    if (taken && taken.id !== releaseId) throw new AppError('RELEASE_NAME_TAKEN')
  }
  const updated = await updateReleaseRow(db, scope.projectId, releaseId, {
    ...parsed,
    userId: actor.userId,
  })
  if (!updated) throw new AppError('RELEASE_NOT_FOUND')
  return hydrateRelease(db, scope, updated)
}

export async function assignReleaseIssues(
  db: SQL,
  scope: IssueScope,
  actor: Actor,
  releaseId: string,
  input: unknown,
): Promise<ProjectRelease> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  const parsed = parseInput(assignReleaseIssuesBody, input, 'RELEASE_INPUT_INVALID')
  const existing = await findReleaseRow(db, scope.projectId, releaseId)
  if (!existing) throw new AppError('RELEASE_NOT_FOUND')
  if (existing.status !== 'planned') throw new AppError('RELEASE_NOT_EDITABLE')

  await db.begin(async tx => {
    if (parsed.removeIssueIds.length > 0) {
      await unassignIssuesFromRelease(tx, scope.projectId, releaseId, parsed.removeIssueIds)
    }
    if (parsed.addIssueIds.length > 0) {
      await assignIssuesToRelease(tx, scope.projectId, releaseId, parsed.addIssueIds)
    }
    if (parsed.addFromSprintId) {
      await assignSprintIssuesToRelease(tx, scope.projectId, releaseId, parsed.addFromSprintId)
    }
    if (parsed.addFromEpicId) {
      await assignEpicIssuesToRelease(tx, scope.projectId, releaseId, parsed.addFromEpicId)
    }
  })

  const refreshed = (await findReleaseRow(db, scope.projectId, releaseId))!
  return hydrateRelease(db, scope, refreshed)
}

export async function generateReleaseNotes(
  db: SQL,
  scope: IssueScope,
  actor: Actor,
  releaseId: string,
): Promise<ProjectRelease> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  const existing = await findReleaseRow(db, scope.projectId, releaseId)
  if (!existing) throw new AppError('RELEASE_NOT_FOUND')
  const issues = await listIssuesInRelease(db, scope.projectId, releaseId)
  const releaseNotes = generateReleaseNotesMarkdown(existing, issues)
  const updated = (await updateReleaseRow(db, scope.projectId, releaseId, { releaseNotes, userId: actor.userId }))!
  return { ...updated, issues }
}

export async function publishRelease(
  db: SQL,
  scope: IssueScope,
  actor: Actor,
  releaseId: string,
  input: unknown,
): Promise<ProjectRelease> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  const parsed = parseInput(publishReleaseBody, input ?? {}, 'RELEASE_INPUT_INVALID')
  const existing = await findReleaseRow(db, scope.projectId, releaseId)
  if (!existing) throw new AppError('RELEASE_NOT_FOUND')
  if (existing.status !== 'planned') throw new AppError('RELEASE_NOT_EDITABLE')

  let targetId: string | null = null
  if (parsed.incompleteAction === 'move') {
    if (!parsed.targetReleaseId || parsed.targetReleaseId === releaseId) throw new AppError('RELEASE_INPUT_INVALID')
    const target = await findReleaseRow(db, scope.projectId, parsed.targetReleaseId)
    if (!target || target.status !== 'planned') throw new AppError('RELEASE_INPUT_INVALID')
    targetId = target.id
  }

  await db.begin(async tx => {
    if (parsed.incompleteAction === 'unassign') {
      await moveIncompleteReleaseIssues(tx, scope.projectId, releaseId, null)
    } else if (parsed.incompleteAction === 'move') {
      await moveIncompleteReleaseIssues(tx, scope.projectId, releaseId, targetId)
    }
    const releasedAt = existing.releasedAt ?? new Date()
    let releaseNotes = existing.releaseNotes
    if (!releaseNotes.trim()) {
      const remainingIssues = await listIssuesInRelease(tx, scope.projectId, releaseId)
      releaseNotes = generateReleaseNotesMarkdown({ ...existing, releasedAt }, remainingIssues)
    }
    await updateReleaseRow(tx, scope.projectId, releaseId, {
      status: 'released',
      releasedAt,
      releaseNotes,
      userId: actor.userId,
    })
  })

  const refreshed = (await findReleaseRow(db, scope.projectId, releaseId))!
  return hydrateRelease(db, scope, refreshed)
}

export async function reopenRelease(db: SQL, scope: IssueScope, actor: Actor, releaseId: string): Promise<ProjectRelease> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  const updated = await updateReleaseRow(db, scope.projectId, releaseId, {
    status: 'planned',
    releasedAt: null,
    userId: actor.userId,
  })
  if (!updated) throw new AppError('RELEASE_NOT_FOUND')
  return hydrateRelease(db, scope, updated)
}

export async function archiveRelease(db: SQL, scope: IssueScope, actor: Actor, releaseId: string): Promise<ProjectRelease> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  const updated = await updateReleaseRow(db, scope.projectId, releaseId, {
    status: 'archived',
    userId: actor.userId,
  })
  if (!updated) throw new AppError('RELEASE_NOT_FOUND')
  return hydrateRelease(db, scope, updated)
}

export async function deleteRelease(db: SQL, scope: IssueScope, actor: Actor, releaseId: string): Promise<void> {
  const roles = await resolveProjectRoles(db, scope.workspaceId, scope.projectId, actor.userId)
  if (!roles.isApprover) throw new AppError('ROLE_NOT_ALLOWED')
  const deleted = await deleteReleaseRow(db, scope.projectId, releaseId)
  if (!deleted) throw new AppError('RELEASE_NOT_FOUND')
}
