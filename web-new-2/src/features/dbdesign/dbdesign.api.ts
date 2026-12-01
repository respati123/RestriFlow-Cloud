import { request } from '@/lib/api'
import type { Dialect, Operation, ProjectDetail, ProjectSummary } from './dbdesign.model'

// Calls go through the portal, which passes each one to the DBDesign server for the signed-in member.
export const dbdesignApi = {
  list: async (): Promise<ProjectSummary[]> => (await request<{ projects: ProjectSummary[] }>('/api/dbdesign/projects')).projects,

  create: async (name: string, dialect: Dialect): Promise<ProjectSummary> =>
    (await request<{ project: ProjectSummary }>('/api/dbdesign/projects', 'POST', { name, dialect })).project,

  get: async (id: string): Promise<ProjectDetail> => (await request<{ project: ProjectDetail }>(`/api/dbdesign/projects/${id}`)).project,

  sql: async (id: string): Promise<string> => (await request<{ sql: string }>(`/api/dbdesign/projects/${id}/sql`)).sql,

  apply: async (id: string, expectedVersion: number, operation: Operation) =>
    request<{ diagram: ProjectDetail['diagram_json']; version: number }>(`/api/dbdesign/projects/${id}/operations`, 'POST', {
      expectedVersion,
      operation,
    }),
}
