import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import type { AuthUser, TreeNode } from '@/models/workspace'
import { insertCommit } from '@/repositories/commits.repository'
import { insertMembership } from '@/repositories/memberships.repository'
import { addProjectMember, ensureWorkspaceProject } from '@/repositories/projects.repository'
import { insertWorkspace } from '@/repositories/workspaces.repository'
import { enableBranches } from '@/services/branches'
import { seedUser } from '@/testing/database'

export const variables = { globals: [], environments: [] }
export const folder = (id: string, name = id, children: TreeNode[] = []): TreeNode => ({ id, kind: 'folder', name, children })
export const request = (id: string, name = id): TreeNode => ({ id, kind: 'request', name, method: 'GET', url: '{{baseUrl}}/orders', body: '' })

// A member of the workspace, with the disciplines given in its project.
export async function memberIn(db: SQL, workspaceId: string, role: 'editor' | 'viewer', disciplines: string[] = []): Promise<AuthUser> {
  const user = await seedUser(db)
  await insertMembership(db, { workspaceId, userId: user.id, role })
  if (disciplines.length > 0) {
    const project = await ensureWorkspaceProject(db, workspaceId)
    for (const discipline of disciplines) await addProjectMember(db, project.id, user.id, discipline)
  }
  return { id: user.id, email: user.email }
}

// A workspace whose head holds the given folders, with branches turned on by its owner.
export async function enabledWorkspace(db: SQL, collections: TreeNode[] = [folder('users', 'Users'), folder('orders', 'Orders')]) {
  const owner = await seedUser(db)
  const workspaceId = randomUUID()
  const headId = randomUUID()
  await insertWorkspace(db, { id: workspaceId, name: `Api docs ${workspaceId.slice(0, 8)}`, ownerId: owner.id, headCommitId: headId })
  await insertMembership(db, { workspaceId, userId: owner.id, role: 'owner' })
  await insertCommit(db, { id: headId, workspaceId, authorId: owner.id, parentIds: [], message: 'Head', snapshot: { tree: collections, variables } })
  const user = { id: owner.id, email: owner.email }
  await enableBranches(db, workspaceId, user)
  return { workspaceId, owner: user }
}
