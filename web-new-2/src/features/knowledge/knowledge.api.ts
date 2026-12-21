import { data, request } from '@/lib/api'
import type { KnowledgeDraft, KnowledgePage, KnowledgeRights, KnowledgeSummary, KnowledgeVersion } from './knowledge.model'

const workspacePath = (workspaceId: string) => `/api/workspaces/${encodeURIComponent(workspaceId)}`
const pagePath = (workspaceId: string, slug: string) => `${workspacePath(workspaceId)}/knowledge/${encodeURIComponent(slug)}`

export const knowledgeApi = {
  list: async (workspaceId: string) =>
    data(await request<{ data: { pages: KnowledgeSummary[]; canWrite: KnowledgeRights } }>(`${workspacePath(workspaceId)}/knowledge`)),
  page: async (workspaceId: string, slug: string, version?: number): Promise<KnowledgePage> => {
    const query = version === undefined ? '' : `?version=${version}`
    return data(await request<{ data: { page: KnowledgePage } }>(`${pagePath(workspaceId, slug)}${query}`)).page
  },
  history: async (workspaceId: string, slug: string): Promise<KnowledgeVersion[]> =>
    data(await request<{ data: { versions: KnowledgeVersion[] } }>(`${pagePath(workspaceId, slug)}/history`)).versions,
  // INDEX.md as an agent reads it.
  index: async (workspaceId: string): Promise<string> =>
    data(await request<{ data: { files: Record<string, string> } }>(`${workspacePath(workspaceId)}/knowledge-export`)).files['INDEX.md'],
  save: async (workspaceId: string, slug: string, draft: KnowledgeDraft): Promise<KnowledgePage> =>
    data(await request<{ data: { page: KnowledgePage } }>(pagePath(workspaceId, slug), 'PUT', draft)).page,
  remove: async (workspaceId: string, slug: string): Promise<void> => {
    await request(pagePath(workspaceId, slug), 'DELETE')
  },
}
