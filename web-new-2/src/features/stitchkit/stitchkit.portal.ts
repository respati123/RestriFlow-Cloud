import { data, request } from '@/lib/api'

// The RestriFlow planning data that "paste to epic" needs. Only the fields this feature reads are typed here.
export interface PlanningProject {
  id: string
  name: string
}
export interface PlanningEpic {
  key: string
  title: string
}

const base = (workspaceId: string) => `/api/workspaces/${encodeURIComponent(workspaceId)}/projects`

export const planningApi = {
  projects: async (workspaceId: string) => data<{ projects: PlanningProject[] }>(await request(base(workspaceId))).projects,
  epics: async (workspaceId: string, projectId: string) =>
    data<{ issues: PlanningEpic[] }>(await request(`${base(workspaceId)}/${encodeURIComponent(projectId)}/issues?type=epic`)).issues,
  // The epic keeps the link to the screen and its title, and approval of its UI design is taken away.
  attachScreen: (workspaceId: string, projectId: string, epicKey: string, input: { title: string; url: string; note?: string }) =>
    request(`${base(workspaceId)}/${encodeURIComponent(projectId)}/issues/${encodeURIComponent(epicKey)}/ui-designs`, 'POST', input),
}
