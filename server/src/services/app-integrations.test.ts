import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { randomUUID } from 'node:crypto'
import { loadConfig } from '@/config'
import { createAppContext, type AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import { createLogger } from '@/lib/logger'
import { listAppLinks } from '@/repositories/app-links.repository'
import { deleteMembership, insertMembership } from '@/repositories/memberships.repository'
import { databaseEnabled, openTestDatabase, seedUser, seedWorkspace } from '@/testing/database'
import { linkAppProject, unlinkAppProject } from '@/services/app-integrations'
import { syncWorkspaceDbdesign } from '@/services/dbdesign-members'
import { removeMember } from '@/services/members'

type Sync = { projectId: string; members: Array<{ email: string; role: string }> }

// A context over the real database whose DBDesign calls are recorded. With fail set, every sync is refused.
// Each test uses its own DBDesign project id, since links to one project from other workspaces would be part of the team.
function contextWith(db: SQL, options: { fail?: 'unavailable' | 'project-missing'; projectId: string }) {
  const base = createAppContext({
    db,
    config: loadConfig({ ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL }),
    logger: createLogger({ level: 'error', service: 'api', version: 'test', sink: () => undefined }),
  })
  const syncs: Sync[] = []
  const ctx: AppContext = {
    ...base,
    apps: {
      ...base.apps,
      listProjects: async () => [{ id: options.projectId, name: 'Toko' }],
      syncDbdesignMembers: async (projectId: string, members: Sync['members']) => {
        if (options.fail === 'unavailable') throw new AppError('APP_UNAVAILABLE')
        if (options.fail === 'project-missing') throw new AppError('APP_PROJECT_NOT_FOUND')
        syncs.push({ projectId, members })
      },
    },
  }
  return { ctx, syncs }
}

describe.skipIf(!databaseEnabled)('DBDesign links keep the project members in step with the workspace', () => {
  let db: SQL

  beforeAll(async () => {
    db = await openTestDatabase()
  })

  afterAll(async () => {
    await db.close()
  })

  async function workspaceWithMember() {
    const owner = await seedUser(db)
    const { workspaceId } = await seedWorkspace(db, owner.id)
    const member = await seedUser(db)
    await insertMembership(db, { workspaceId, userId: member.id, role: 'editor' })
    return { owner, member, workspaceId, projectId: randomUUID() }
  }

  test('linking shares the project with the whole workspace team, and only then saves the link', async () => {
    const { owner, member, workspaceId, projectId } = await workspaceWithMember()
    const { ctx, syncs } = contextWith(db, { projectId })
    await linkAppProject(ctx, workspaceId, owner.id, 'dbdesign', { appProjectId: projectId })
    expect(syncs.at(-1)?.projectId).toBe(projectId)
    expect(syncs.at(-1)?.members.map((item) => item.email).sort()).toEqual([owner.email, member.email].sort())
    expect((await listAppLinks(db, workspaceId, 'dbdesign')).map((link) => link.appProjectId)).toEqual([projectId])
  })

  test('a link that cannot be synced is not saved', async () => {
    const { owner, workspaceId, projectId } = await workspaceWithMember()
    const { ctx } = contextWith(db, { fail: 'unavailable', projectId })
    await expect(linkAppProject(ctx, workspaceId, owner.id, 'dbdesign', { appProjectId: projectId })).rejects.toMatchObject({ code: 'APP_UNAVAILABLE' })
    expect(await listAppLinks(db, workspaceId, 'dbdesign')).toEqual([])
  })

  test('unlinking removes the workspace members first, and keeps the link when that fails', async () => {
    const { owner, workspaceId, projectId } = await workspaceWithMember()
    await linkAppProject(contextWith(db, { projectId }).ctx, workspaceId, owner.id, 'dbdesign', { appProjectId: projectId })
    const [link] = await listAppLinks(db, workspaceId, 'dbdesign')

    const refused = contextWith(db, { fail: 'unavailable', projectId })
    await expect(unlinkAppProject(refused.ctx, workspaceId, owner.id, link!.id)).rejects.toMatchObject({ code: 'APP_UNAVAILABLE' })
    expect(await listAppLinks(db, workspaceId, 'dbdesign')).toHaveLength(1)

    const { ctx, syncs } = contextWith(db, { projectId })
    await unlinkAppProject(ctx, workspaceId, owner.id, link!.id)
    expect(syncs.at(-1)).toEqual({ projectId, members: [] })
    expect(await listAppLinks(db, workspaceId, 'dbdesign')).toEqual([])
  })

  test('a project DBDesign no longer has can still be unlinked', async () => {
    const { owner, workspaceId, projectId } = await workspaceWithMember()
    await linkAppProject(contextWith(db, { projectId }).ctx, workspaceId, owner.id, 'dbdesign', { appProjectId: projectId })
    const [link] = await listAppLinks(db, workspaceId, 'dbdesign')
    await unlinkAppProject(contextWith(db, { fail: 'project-missing', projectId }).ctx, workspaceId, owner.id, link!.id)
    expect(await listAppLinks(db, workspaceId, 'dbdesign')).toEqual([])
  })

  test('removing a member through the members service takes the project away from them', async () => {
    const { owner, member, workspaceId, projectId } = await workspaceWithMember()
    await linkAppProject(contextWith(db, { projectId }).ctx, workspaceId, owner.id, 'dbdesign', { appProjectId: projectId })
    const { ctx, syncs } = contextWith(db, { projectId })
    await removeMember(ctx, workspaceId, { id: owner.id, email: owner.email }, 'owner', member.id)
    expect(syncs.at(-1)?.members.map((item) => item.email)).toEqual([owner.email])
  })

  test('a member who leaves the workspace loses the project after the next sync', async () => {
    const { owner, member, workspaceId, projectId } = await workspaceWithMember()
    await linkAppProject(contextWith(db, { projectId }).ctx, workspaceId, owner.id, 'dbdesign', { appProjectId: projectId })
    await deleteMembership(db, workspaceId, member.id)
    const { ctx, syncs } = contextWith(db, { projectId })
    await syncWorkspaceDbdesign(ctx, workspaceId)
    expect(syncs.at(-1)?.members.map((item) => item.email)).toEqual([owner.email])
  })
})
