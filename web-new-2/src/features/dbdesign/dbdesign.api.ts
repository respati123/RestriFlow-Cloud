import { data, request } from '@/lib/api'
import type { Dialect, HistoryEntry, LayoutRoute, Operation, ProjectDetail, WorkspaceDbdesign } from './dbdesign.model'

const base = (workspaceId: string) => `/api/workspaces/${encodeURIComponent(workspaceId)}/apps/dbdesign`

// The workspace DBDesign. The portal checks the member's workspace role and passes the editor's calls to the DBDesign server.
export const dbdesignApi = {
  summary: async (workspaceId: string) =>
    data(await request<{ data: { dbdesign: WorkspaceDbdesign | null; canManage: boolean } }>(base(workspaceId))),

  create: async (workspaceId: string, name: string, dialect: Dialect) => request(base(workspaceId), 'POST', { name, dialect }),

  trash: async (workspaceId: string) => request(base(workspaceId), 'DELETE'),

  restore: async (workspaceId: string) => request(`${base(workspaceId)}/restore`, 'POST'),

  get: async (workspaceId: string): Promise<ProjectDetail> =>
    (await request<{ project: ProjectDetail }>(`${base(workspaceId)}/project`)).project,

  sql: async (workspaceId: string, databaseId: string): Promise<string> =>
    (await request<{ sql: string }>(`${base(workspaceId)}/sql?databaseId=${encodeURIComponent(databaseId)}`)).sql,

  history: async (workspaceId: string, tableId: string, columnId?: string): Promise<HistoryEntry[]> => {
    const query = new URLSearchParams({ tableId, ...(columnId ? { columnId } : {}) })
    return (await request<{ entries: HistoryEntry[] }>(`${base(workspaceId)}/history?${query}`)).entries
  },

  apply: (workspaceId: string, expectedVersion: number, operation: Operation) =>
    request<{ diagram: ProjectDetail['diagram_json']; version: number }>(`${base(workspaceId)}/operations`, 'POST', {
      expectedVersion,
      operation,
    }),

  layout: (workspaceId: string, expectedVersion: number, databaseId: string) =>
    request<{ diagram: ProjectDetail['diagram_json']; version: number; routes: LayoutRoute[] }>(`${base(workspaceId)}/layout`, 'POST', {
      expectedVersion,
      databaseId,
    }),
}
