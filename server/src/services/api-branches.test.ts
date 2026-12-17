import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import type { ErrorCode } from '@/lib/errors/codes'
import { AppError } from '@/lib/errors/app-error'
import type { AuthUser, TreeNode } from '@/models/workspace'
import { insertCommit } from '@/repositories/commits.repository'
import { addProjectMember, ensureWorkspaceProject } from '@/repositories/projects.repository'
import { insertMembership } from '@/repositories/memberships.repository'
import { closeBranch, findBranch, listBranches } from '@/repositories/branches.repository'
import { insertWorkspace } from '@/repositories/workspaces.repository'
import { createBranch, deleteBranch, enableBranches, pullBranch, pushBranch, requireApiWriter } from '@/services/branches'
import { databaseEnabled, openTestDatabase, seedUser } from '@/testing/database'

const folder = (id: string, name: string): TreeNode => ({ id, kind: 'folder', name, children: [] })
const variables = { globals: [], environments: [] }

async function expectAppError(promise: Promise<unknown>, code: ErrorCode) {
  const error: unknown = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(AppError)
  expect((error as AppError).code).toBe(code)
}

async function userIn(db: SQL, workspaceId: string, role: 'editor' | 'viewer', disciplines: string[] = []): Promise<AuthUser> {
  const user = await seedUser(db)
  await insertMembership(db, { workspaceId, userId: user.id, role })
  if (disciplines.length > 0) {
    const project = await ensureWorkspaceProject(db, workspaceId)
    for (const discipline of disciplines) await addProjectMember(db, project.id, user.id, discipline)
  }
  return { id: user.id, email: user.email }
}

// A workspace with two top-level folders, branches turned on, and its owner.
async function enabledWorkspace(db: SQL) {
  const owner = await seedUser(db)
  const workspaceId = randomUUID()
  const headId = randomUUID()
  await insertWorkspace(db, { id: workspaceId, name: `Api branches ${workspaceId.slice(0, 8)}`, ownerId: owner.id, headCommitId: headId })
  await insertMembership(db, { workspaceId, userId: owner.id, role: 'owner' })
  await insertCommit(db, { id: headId, workspaceId, authorId: owner.id, parentIds: [], message: 'Head', snapshot: { tree: [folder('users', 'Users'), folder('orders', 'Orders')], variables } })
  const user = { id: owner.id, email: owner.email }
  await enableBranches(db, workspaceId, user)
  return { workspaceId, owner: user }
}

describe.skipIf(!databaseEnabled)('API docs branches', () => {
  let db: SQL

  beforeAll(async () => {
    db = await openTestDatabase()
  })

  afterAll(async () => {
    await db.close()
  })

  test('a new branch keeps its description and starts at the head of main', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const main = (await listBranches(db, workspaceId)).find((item) => item.name === 'main')
    if (!main?.headCommitId) throw new Error('expected a main head')

    const branch = await createBranch(db, workspaceId, owner, { name: 'otp', description: 'OTP sign-in' })

    expect(branch).toMatchObject({ name: 'otp', description: 'OTP sign-in', headCommitId: main.headCommitId, baseCommitId: main.headCommitId })
  })

  test('a branch records the head it was made from as its base', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const main = (await listBranches(db, workspaceId)).find((item) => item.name === 'main')
    if (!main?.headCommitId) throw new Error('expected a main head')

    const branch = await createBranch(db, workspaceId, owner, { name: 'billing-fix' })

    expect(branch.baseCommitId).toBe(main.headCommitId)
    expect(branch.headCommitId).toBe(main.headCommitId)
  })

  test('main cannot be deleted, and another branch is hidden once deleted', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const main = (await listBranches(db, workspaceId)).find((item) => item.name === 'main')
    if (!main) throw new Error('expected main')
    const branch = await createBranch(db, workspaceId, owner, { name: 'temp' })

    await expectAppError(deleteBranch(db, workspaceId, owner, main.id), 'BRANCH_MAIN_PROTECTED')
    await deleteBranch(db, workspaceId, owner, branch.id)

    expect((await listBranches(db, workspaceId)).map((item) => item.id)).not.toContain(branch.id)
    expect(await findBranch(db, workspaceId, branch.id)).toBeUndefined()
  })

  test('only the owner, or an editor with the backend or tech lead discipline, may write API docs branches', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const viewer = await userIn(db, workspaceId, 'viewer')
    const plainEditor = await userIn(db, workspaceId, 'editor', ['frontend'])
    const backendEditor = await userIn(db, workspaceId, 'editor', ['backend'])

    await requireApiWriter(db, workspaceId, owner)
    await requireApiWriter(db, workspaceId, backendEditor)
    await expectAppError(requireApiWriter(db, workspaceId, viewer), 'ROLE_NOT_ALLOWED')
    await expectAppError(requireApiWriter(db, workspaceId, plainEditor), 'MCP_PERMISSION_DENIED')
  })

  test('turning branches on works for a workspace with no API docs, and main has an empty tree', async () => {
    const owner = await seedUser(db)
    const workspaceId = randomUUID()
    const headId = randomUUID()
    await insertWorkspace(db, { id: workspaceId, name: `Empty ${workspaceId.slice(0, 8)}`, ownerId: owner.id, headCommitId: headId })
    await insertMembership(db, { workspaceId, userId: owner.id, role: 'owner' })
    await insertCommit(db, { id: headId, workspaceId, authorId: owner.id, parentIds: [], message: 'Head', snapshot: { tree: [], variables } })

    await enableBranches(db, workspaceId, { id: owner.id, email: owner.email })

    const branches = await listBranches(db, workspaceId)
    expect(branches.map((item) => item.name)).toEqual(['main'])
    expect((await pullBranch(db, workspaceId, branches[0].id, { id: owner.id, email: owner.email })).tree).toEqual([])
  })

  test('a merged branch takes no more pushes', async () => {
    const { workspaceId, owner } = await enabledWorkspace(db)
    const branch = await createBranch(db, workspaceId, owner, { name: 'done' })
    await closeBranch(db, branch.id)
    const commit = { id: randomUUID(), parentIds: [branch.headCommitId as string], message: 'Late change', tree: [folder('orders', 'Orders')] }

    await expectAppError(pushBranch(db, workspaceId, branch.id, owner, [commit]), 'BRANCH_CLOSED')
  })
})
