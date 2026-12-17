import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import type { ErrorCode } from '@/lib/errors/codes'
import { AppError } from '@/lib/errors/app-error'
import { insertCommit, listCommitsPage } from '@/repositories/commits.repository'
import { insertMembership } from '@/repositories/memberships.repository'
import { findBranch, listBranches } from '@/repositories/branches.repository'
import { insertWorkspace } from '@/repositories/workspaces.repository'
import { branchHistoryPage, createBranch, enableBranches, listBranchesFor, pullBranch, pushBranch } from '@/services/branches'
import { databaseEnabled, openTestDatabase, seedUser } from '@/testing/database'
import type { AuthUser, TreeNode } from '@/models/workspace'

const folder = (id: string, name: string): TreeNode => ({ id, kind: 'folder', name, children: [] })
const variables = { globals: [], environments: [] }

// A workspace whose head holds two top-level folders, as workspaces created before branches do.
async function seedLegacyWorkspace(db: SQL, owner: AuthUser) {
  const workspaceId = randomUUID()
  const headId = randomUUID()
  await insertWorkspace(db, { id: workspaceId, name: `Branches ${workspaceId.slice(0, 8)}`, ownerId: owner.id, headCommitId: headId })
  await insertMembership(db, { workspaceId, userId: owner.id, role: 'owner' })
  await insertCommit(db, {
    id: headId,
    workspaceId,
    authorId: owner.id,
    parentIds: [],
    message: 'Legacy head',
    snapshot: { tree: [folder('users', 'Users'), folder('orders', 'Orders')], variables },
  })
  return { workspaceId, headId }
}

// The same workspace after its owner turns branches on.
async function enabledWorkspace(db: SQL, owner: AuthUser) {
  const seeded = await seedLegacyWorkspace(db, owner)
  await enableBranches(db, seeded.workspaceId, owner)
  return seeded
}

async function userWithRole(db: SQL, workspaceId: string, role: 'editor' | 'viewer') {
  const user = await seedUser(db)
  await insertMembership(db, { workspaceId, userId: user.id, role })
  return { id: user.id, email: user.email } satisfies AuthUser
}

async function mainOf(db: SQL, workspaceId: string) {
  const main = (await listBranches(db, workspaceId)).find((branch) => branch.name === 'main')
  if (!main) throw new Error('main branch missing')
  return main
}

async function expectAppError(promise: Promise<unknown>, code: ErrorCode) {
  const error: unknown = await promise.then(
    () => undefined,
    (reason: unknown) => reason,
  )
  expect(error).toBeInstanceOf(AppError)
  expect((error as AppError).code).toBe(code)
  return error as AppError
}

describe.skipIf(!databaseEnabled)('workspace branches', () => {
  let db: SQL

  beforeAll(async () => {
    db = await openTestDatabase()
  })

  afterAll(async () => {
    await db.close()
  })

  test('enabling makes main from the workspace head, and only once', async () => {
    const owner = await seedUser(db)
    const { workspaceId } = await seedLegacyWorkspace(db, { id: owner.id, email: owner.email })

    await enableBranches(db, workspaceId, { id: owner.id, email: owner.email })
    await enableBranches(db, workspaceId, { id: owner.id, email: owner.email })

    const branches = await listBranches(db, workspaceId)
    expect(branches.map((branch) => branch.name)).toEqual(['main'])
    const page = await branchHistoryPage(db, workspaceId, branches[0].id, { id: owner.id, email: owner.email }, 10, null)
    expect(page.items.length).toBe(1)
  })

  test('a branch push that reuses a commit id from another workspace is refused, and the branch head does not move', async () => {
    const owner = { id: (await seedUser(db)).id, email: 'owner@test.dev' }
    const other = await seedLegacyWorkspace(db, owner)
    const mine = await seedLegacyWorkspace(db, owner)
    await enableBranches(db, mine.workspaceId, owner)
    const main = await mainOf(db, mine.workspaceId)

    await expectAppError(
      pushBranch(db, mine.workspaceId, main.id, owner, [{ id: other.headId, parentIds: [main.headCommitId ?? ''], message: 'steal', tree: [folder('users', 'Users')] }]),
      'PUSH_COMMIT_INVALID',
    )
    expect((await findBranch(db, mine.workspaceId, main.id))?.headCommitId).toBe(main.headCommitId)
  })

  test('a new branch starts at the head of main, and a name is unique in the workspace', async () => {
    const owner = { id: (await seedUser(db)).id, email: 'owner@test.dev' }
    const { workspaceId } = await enabledWorkspace(db, owner)
    const main = await mainOf(db, workspaceId)

    const feature = await createBranch(db, workspaceId, owner, { name: 'add-login' })
    expect(feature.headCommitId).toBe(main.headCommitId)

    await expectAppError(createBranch(db, workspaceId, owner, { name: 'add-login' }), 'BRANCH_NAME_TAKEN')
    await expectAppError(createBranch(db, workspaceId, owner, { name: 'main' }), 'BRANCH_NAME_TAKEN')
    await expectAppError(createBranch(db, workspaceId, owner, { name: '   ' }), 'BRANCH_NAME_INVALID')
  })

  test('a new branch can start from another open branch, and an unknown origin is refused', async () => {
    const owner = { id: (await seedUser(db)).id, email: 'owner@test.dev' }
    const { workspaceId } = await enabledWorkspace(db, owner)
    const main = await mainOf(db, workspaceId)
    const first = await createBranch(db, workspaceId, owner, { name: 'first' })
    const commitId = randomUUID()
    await pushBranch(db, workspaceId, first.id, owner, [{ id: commitId, parentIds: [main.headCommitId], message: 'On first', tree: [folder('users', 'Users v2')] }])

    const second = await createBranch(db, workspaceId, owner, { name: 'second', fromBranchId: first.id })
    expect(second.headCommitId).toBe(commitId)
    await expectAppError(createBranch(db, workspaceId, owner, { name: 'third', fromBranchId: randomUUID() }), 'BRANCH_NOT_FOUND')
  })

  test('a push moves only its own branch, and the workspace head is left alone', async () => {
    const owner = { id: (await seedUser(db)).id, email: 'owner@test.dev' }
    const { workspaceId, headId } = await enabledWorkspace(db, owner)
    const main = await mainOf(db, workspaceId)
    const feature = await createBranch(db, workspaceId, owner, { name: 'feature' })

    const commitId = randomUUID()
    await pushBranch(db, workspaceId, feature.id, owner, [{ id: commitId, parentIds: [main.headCommitId], message: 'Add user list', tree: [folder('users', 'Users v2')] }])

    expect((await findBranch(db, workspaceId, feature.id))?.headCommitId).toBe(commitId)
    expect((await findBranch(db, workspaceId, main.id))?.headCommitId).toBe(main.headCommitId)
    const workspaceHead = await db`SELECT head_commit_id AS "headCommitId" FROM workspaces WHERE id = ${workspaceId}`
    expect(workspaceHead[0].headCommitId).toBe(headId)
  })

  test('a push from an old head is refused, and the remote head is returned', async () => {
    const owner = { id: (await seedUser(db)).id, email: 'owner@test.dev' }
    const { workspaceId } = await enabledWorkspace(db, owner)
    const main = await mainOf(db, workspaceId)
    await pushBranch(db, workspaceId, main.id, owner, [{ id: randomUUID(), parentIds: [main.headCommitId], message: 'First', tree: [folder('orders', 'Orders v2')] }])

    const stale = await expectAppError(
      pushBranch(db, workspaceId, main.id, owner, [{ id: randomUUID(), parentIds: [main.headCommitId], message: 'Stale', tree: [folder('orders', 'Orders v3')] }]),
      'SYNC_REMOTE_ADVANCED',
    )
    expect((stale.details as { remote: { message: string } | null }).remote?.message).toBe('First')
  })

  test('a push whose tree is not an API docs tree is refused', async () => {
    const owner = { id: (await seedUser(db)).id, email: 'owner@test.dev' }
    const { workspaceId } = await enabledWorkspace(db, owner)
    const main = await mainOf(db, workspaceId)

    await expectAppError(
      pushBranch(db, workspaceId, main.id, owner, [{ id: randomUUID(), parentIds: [main.headCommitId], message: 'Wrong', tree: { not: 'a tree' } }]),
      'PUSH_COMMIT_INVALID',
    )
  })

  test('a viewer can read a branch but cannot create or push one', async () => {
    const owner = { id: (await seedUser(db)).id, email: 'owner@test.dev' }
    const { workspaceId } = await enabledWorkspace(db, owner)
    const viewer = await userWithRole(db, workspaceId, 'viewer')
    const main = await mainOf(db, workspaceId)

    const pulled = await pullBranch(db, workspaceId, main.id, viewer)
    expect(pulled.tree.map((node) => node.id)).toEqual(['users', 'orders'])
    await expectAppError(createBranch(db, workspaceId, viewer, { name: 'nope' }), 'ROLE_NOT_ALLOWED')
    await expectAppError(
      pushBranch(db, workspaceId, main.id, viewer, [{ id: randomUUID(), parentIds: [main.headCommitId], message: 'Nope', tree: [folder('users', 'U')] }]),
      'ROLE_NOT_ALLOWED',
    )
  })

  test('listing branches or reading one does not change the workspace, so legacy pushes still work', async () => {
    const owner = { id: (await seedUser(db)).id, email: 'owner@test.dev' }
    const { workspaceId, headId } = await seedLegacyWorkspace(db, owner)
    const viewer = await userWithRole(db, workspaceId, 'viewer')

    expect(await listBranchesFor(db, workspaceId, viewer)).toEqual([])
    expect(await listBranchesFor(db, workspaceId, owner)).toEqual([])
    expect(await listBranches(db, workspaceId)).toEqual([])
    await expectAppError(pullBranch(db, workspaceId, randomUUID(), viewer), 'BRANCH_NOT_FOUND')
    const head = await db`SELECT head_commit_id AS "headCommitId" FROM workspaces WHERE id = ${workspaceId}`
    expect(head[0].headCommitId).toBe(headId)
  })

  test('only the owner can enable branches', async () => {
    const owner = { id: (await seedUser(db)).id, email: 'owner@test.dev' }
    const { workspaceId } = await seedLegacyWorkspace(db, owner)
    const editor = await userWithRole(db, workspaceId, 'editor')
    const viewer = await userWithRole(db, workspaceId, 'viewer')

    await expectAppError(enableBranches(db, workspaceId, editor), 'ROLE_NOT_ALLOWED')
    await expectAppError(enableBranches(db, workspaceId, viewer), 'ROLE_NOT_ALLOWED')
    expect(await listBranches(db, workspaceId)).toEqual([])
  })

  test('creating a branch before branches are enabled is refused', async () => {
    const owner = { id: (await seedUser(db)).id, email: 'owner@test.dev' }
    const { workspaceId } = await seedLegacyWorkspace(db, owner)

    await expectAppError(createBranch(db, workspaceId, owner, { name: 'early' }), 'BRANCHES_NOT_ENABLED')
    expect(await listBranches(db, workspaceId)).toEqual([])
  })

  test('branch commits stay out of the workspace history', async () => {
    const owner = { id: (await seedUser(db)).id, email: 'owner@test.dev' }
    const { workspaceId } = await enabledWorkspace(db, owner)
    const main = await mainOf(db, workspaceId)
    await pushBranch(db, workspaceId, main.id, owner, [{ id: randomUUID(), parentIds: [main.headCommitId], message: 'Branch only', tree: [folder('users', 'U')] }])

    const workspaceHistory = await listCommitsPage(db, { workspaceId, after: null, limit: 50 })
    expect(workspaceHistory.map((commit) => commit.message)).toEqual(['Legacy head'])
    const branchHistory = await branchHistoryPage(db, workspaceId, main.id, owner, 50, null)
    expect(branchHistory.items.map((commit) => commit.message)).toContain('Branch only')
  })
})
