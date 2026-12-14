import { data, request } from '@/lib/api'
import type { KitItem, KitRole, KitScope, KitStack } from './kit.model'

export interface KitBundle {
  // null for the app defaults, which have no version of their own.
  version: number | null
  canManage: boolean
  items: KitItem[]
  // The picked stacks, shown in the tree but not installed. Absent for the app defaults.
  stacks?: KitStack[]
}

export interface KitVersion {
  version: number
  publishedAt: string
}

export interface KitStackPicks {
  picks: string[]
  stacks: string[]
  // The picked stacks with their files: the owner's drafts, or the published picks for everyone else.
  pickedStacks?: KitStack[]
  canManage?: boolean
}

const workspacePath = (workspaceId: string) => `/api/workspaces/${encodeURIComponent(workspaceId)}/kit`

// A role's items as the scope sees them, with their files: the defaults for the admin, the workspace's published kit for members.
export const kitApi = {
  bundle: async (scope: KitScope, role: KitRole, version?: number): Promise<KitBundle> => {
    const base = scope === null ? '/api/admin/kit/bundle' : `${workspacePath(scope)}/bundle`
    const query = version === undefined ? '' : `&version=${version}`
    const body = data(
      await request<{ data: { version?: number; canManage?: boolean; items: KitItem[]; stacks?: KitStack[] } }>(
        `${base}?role=${encodeURIComponent(role)}${query}`,
      ),
    )
    return { version: body.version ?? null, canManage: body.canManage ?? scope === null, items: body.items, stacks: body.stacks }
  },
  // Publishes the scope's drafts. The admin publishes the defaults; the workspace owner publishes the workspace's items.
  publish: async (scope: KitScope): Promise<void> => {
    await request(scope === null ? '/api/admin/kit/publish' : `${workspacePath(scope)}/publish`, 'POST')
  },
  // The owner's drafts of one role, with their files and whether each differs from what is published.
  drafts: async (workspaceId: string, role: KitRole): Promise<KitItem[]> => {
    const body = data(
      await request<{ data: { items: KitItem[] } }>(`${workspacePath(workspaceId)}?view=draft&role=${encodeURIComponent(role)}`),
    )
    return body.items
  },
  versions: async (workspaceId: string, role: KitRole): Promise<KitVersion[]> => {
    const body = data(
      await request<{ data: { versions: KitVersion[] } }>(`${workspacePath(workspaceId)}/versions?role=${encodeURIComponent(role)}`),
    )
    return body.versions
  },
  stacks: async (scope: KitScope, role: KitRole): Promise<KitStackPicks> => {
    const base = scope === null ? '/api/admin/kit/stacks' : `${workspacePath(scope)}/stacks`
    return data(await request<{ data: KitStackPicks }>(`${base}?role=${encodeURIComponent(role)}`))
  },
  saveStacks: async (workspaceId: string, role: KitRole, names: string[]): Promise<string[]> => {
    const body = data(await request<{ data: { picks: string[] } }>(`${workspacePath(workspaceId)}/stacks`, 'PUT', { role, names }))
    return body.picks
  },
  notices: async (workspaceId: string): Promise<KitRole[]> => {
    const body = data(await request<{ data: { roles: KitRole[] } }>(`${workspacePath(workspaceId)}/notices`))
    return body.roles
  },
}
