import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import type { ErrorCode } from '@/lib/errors/codes'
import { AppError } from '@/lib/errors/app-error'
import { closeBranch, findBranch, listBranches } from '@/repositories/branches.repository'
import { createBranch, pullBranch } from '@/services/branches'
import { insertPendingChange, listPendingChanges } from '@/repositories/branch-pending-changes.repository'
import { commitBranchChanges, previewBranchChanges, stageBranchChanges } from '@/services/branch-changes'
import { applyBranchChanges } from '@/testing/branch-changes'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { enabledWorkspace, memberIn } from '@/testing/api-docs'

async function expectAppError(promise: Promise<unknown>, code: ErrorCode) {
  const error: unknown = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(AppError)
  expect((error as AppError).code).toBe(code)
}

const addLogin = [{ action: 'create_request', parentId: 'users', request: { name: 'Login', method: 'post', url: '{{baseUrl}}/login', body: '' } }] as const

describe.skipIf(!databaseEnabled)('changes to a branch', () => {
  let db: SQL

  beforeAll(async () => {
    db = await openTestDatabase()
  })

  afterAll(async () => {
    await db.close()
  })

  test('a change already waiting under an older secret rule can still be committed', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const branch = await createBranch(db, workspaceId, owner, { name: 'older' })
    const operations = [{ action: 'create_request', parentId: 'users', request: { name: 'Old', method: 'GET', url: '/x?secretKey=abc123', body: '' } }]
    await insertPendingChange(db, { id: crypto.randomUUID(), workspaceId, branchId: branch.id, authorId: owner.id, operations })

    await pullBranch(db, workspaceId, branch.id, owner)
    await stageBranchChanges(db, workspaceId, owner, { branchId: branch.id, operations: [...addLogin] })
    const result = await commitBranchChanges(db, workspaceId, owner, { branchId: branch.id })

    expect(result.committed).toHaveLength(2)
  })

  test('a preview lists the changes and leaves the branch where it was', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const branch = await createBranch(db, workspaceId, owner, { name: 'login' })

    const preview = await previewBranchChanges(db, workspaceId, owner, branch.id, [...addLogin])

    expect(preview.changes).toEqual([expect.objectContaining({ name: 'Login', status: 'added', method: 'POST' })])
    expect((await findBranch(db, workspaceId, branch.id))?.headCommitId).toBe(branch.headCommitId)
  })

  test('a change that does not fit is refused when it is staged, and nothing waits', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const branch = await createBranch(db, workspaceId, owner, { name: 'login' })

    await expectAppError(
      stageBranchChanges(db, workspaceId, owner, { branchId: branch.id, operations: [{ action: 'create_request', parentId: 'missing', request: { name: 'A', method: 'GET', url: '/a' } }] }),
      'API_FOLDER_NOT_FOUND',
    )
    expect(await listPendingChanges(db, branch.id)).toEqual([])
  })

  test('an apply moves only the branch head, and main keeps its request list', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const branch = await createBranch(db, workspaceId, owner, { name: 'login' })
    const main = (await listBranches(db, workspaceId)).find((item) => item.name === 'main')

    const applied = await applyBranchChanges(db, workspaceId, owner, { branchId: branch.id, expectedHeadCommitId: branch.headCommitId, operations: [...addLogin] })

    expect(applied.headCommitId).not.toBe(branch.headCommitId)
    expect((await pullBranch(db, workspaceId, branch.id, owner)).tree.find((node) => node.id === 'users')).toEqual(expect.objectContaining({ children: [expect.objectContaining({ name: 'Login' })] }))
    if (!main) throw new Error('expected a main branch')
    expect((await findBranch(db, workspaceId, main.id))?.headCommitId).toBe(main.headCommitId)
  })

  test('an apply against a head that has moved on is refused, and nothing is written', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const branch = await createBranch(db, workspaceId, owner, { name: 'login' })
    const first = await applyBranchChanges(db, workspaceId, owner, { branchId: branch.id, expectedHeadCommitId: branch.headCommitId, operations: [...addLogin] })

    await expectAppError(
      applyBranchChanges(db, workspaceId, owner, { branchId: branch.id, expectedHeadCommitId: branch.headCommitId, operations: [...addLogin] }),
      'SYNC_REMOTE_ADVANCED',
    )
    expect((await findBranch(db, workspaceId, branch.id))?.headCommitId).toBe(first.headCommitId)
  })

  test('a change that does not fit the API docs tree is refused, and the branch head does not move', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const branch = await createBranch(db, workspaceId, owner, { name: 'login' })

    await expectAppError(
      applyBranchChanges(db, workspaceId, owner, { branchId: branch.id, operations: [{ action: 'create_request', parentId: null, request: { name: 'A', method: 'GET', url: '/a' } }] }),
      'BRANCH_OPERATION_INVALID',
    )
    expect((await findBranch(db, workspaceId, branch.id))?.headCommitId).toBe(branch.headCommitId)
  })

  test('a member without the backend or tech lead discipline can preview but cannot apply', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const branch = await createBranch(db, workspaceId, owner, { name: 'login' })
    const frontend = await memberIn(db, workspaceId, 'editor', ['frontend'])
    const viewer = await memberIn(db, workspaceId, 'viewer')

    expect((await previewBranchChanges(db, workspaceId, frontend, branch.id, [...addLogin])).changes).toHaveLength(1)
    expect((await previewBranchChanges(db, workspaceId, viewer, branch.id, [...addLogin])).changes).toHaveLength(1)
    await expectAppError(applyBranchChanges(db, workspaceId, frontend, { branchId: branch.id, operations: [...addLogin] }), 'MCP_PERMISSION_DENIED')
    await expectAppError(applyBranchChanges(db, workspaceId, viewer, { branchId: branch.id, operations: [...addLogin] }), 'ROLE_NOT_ALLOWED')
  })

  test('a merged branch is closed for changes', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const branch = await createBranch(db, workspaceId, owner, { name: 'login' })
    await closeBranch(db, branch.id)

    await expectAppError(applyBranchChanges(db, workspaceId, owner, { branchId: branch.id, operations: [...addLogin] }), 'BRANCH_CLOSED')
  })
})
