import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { knowledgeApi } from './knowledge.api'
import type { KnowledgeDraft } from './knowledge.model'

const keys = {
  all: (workspaceId: string) => ['knowledge', workspaceId] as const,
  list: (workspaceId: string) => ['knowledge', workspaceId, 'list'] as const,
  page: (workspaceId: string, slug: string, version?: number) => ['knowledge', workspaceId, 'page', slug, version ?? 'latest'] as const,
  history: (workspaceId: string, slug: string) => ['knowledge', workspaceId, 'history', slug] as const,
  index: (workspaceId: string) => ['knowledge', workspaceId, 'index'] as const,
}

export const useKnowledgeList = (workspaceId: string) =>
  useQuery({ queryKey: keys.list(workspaceId), queryFn: () => knowledgeApi.list(workspaceId) })

export const useKnowledgePage = (workspaceId: string, slug: string, version?: number) =>
  useQuery({ queryKey: keys.page(workspaceId, slug, version), queryFn: () => knowledgeApi.page(workspaceId, slug, version) })

export const useKnowledgeHistory = (workspaceId: string, slug: string, enabled: boolean) =>
  useQuery({ queryKey: keys.history(workspaceId, slug), queryFn: () => knowledgeApi.history(workspaceId, slug), enabled })

export const useKnowledgeIndex = (workspaceId: string) =>
  useQuery({ queryKey: keys.index(workspaceId), queryFn: () => knowledgeApi.index(workspaceId) })

export function useSaveKnowledge(workspaceId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ slug, draft }: { slug: string; draft: KnowledgeDraft }) => knowledgeApi.save(workspaceId, slug, draft),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.all(workspaceId) }),
    // The form shows the error next to what the person typed.
    meta: { silent: true },
  })
}

export function useDeleteKnowledge(workspaceId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (slug: string) => knowledgeApi.remove(workspaceId, slug),
    // Only the list and the index: refetching the deleted page would answer not found.
    onSuccess: () =>
      Promise.all([
        client.invalidateQueries({ queryKey: keys.list(workspaceId) }),
        client.invalidateQueries({ queryKey: keys.index(workspaceId) }),
      ]),
  })
}
