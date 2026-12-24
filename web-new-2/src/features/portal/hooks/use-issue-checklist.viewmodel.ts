import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ChecklistItem } from '../models/portal.model'
import { projectService } from '../services/project.service'
import { portalKeys } from './portal.keys'

// The checklist of the open issue. Ticking a line shows at once and is put back if the server refuses.
export function useIssueChecklist(input: { workspaceId: string; projectId: string; enabled: boolean; selectedIssueId: string | null }) {
  const { workspaceId, projectId, enabled, selectedIssueId } = input
  const client = useQueryClient()

  const checklist = useQuery({
    queryKey: portalKeys.issueChecklist(workspaceId, projectId, selectedIssueId ?? ''),
    queryFn: () => projectService.checklist(workspaceId, projectId, selectedIssueId ?? ''),
    enabled: enabled && !!selectedIssueId,
    staleTime: 10000,
  })

  const addChecklistItem = useMutation({
    mutationFn: ({ ref, title }: { ref: string; title: string }) => projectService.addChecklistItem(workspaceId, projectId, ref, title),
    onSuccess: () => {
      return client.invalidateQueries({ queryKey: portalKeys.issueChecklist(workspaceId, projectId, selectedIssueId ?? '') })
    },
  })

  const toggleChecklistItem = useMutation({
    mutationFn: ({ ref, itemId, done }: { ref: string; itemId: string; done: boolean }) =>
      projectService.toggleChecklistItem(workspaceId, projectId, ref, itemId, done),
    onMutate: async ({ ref, itemId, done }) => {
      const key = portalKeys.issueChecklist(workspaceId, projectId, ref)
      await client.cancelQueries({ queryKey: key })
      const prev = client.getQueryData<ChecklistItem[]>(key)
      if (prev) {
        client.setQueryData<ChecklistItem[]>(
          key,
          prev.map((item) => (item.id === itemId ? { ...item, done } : item)),
        )
      }
      return { prev, ref }
    },
    onError: (_error, _vars, context) => {
      if (context?.prev) {
        client.setQueryData(portalKeys.issueChecklist(workspaceId, projectId, context.ref), context.prev)
      }
    },
    onSettled: (_data, _error, variables) =>
      client.invalidateQueries({ queryKey: portalKeys.issueChecklist(workspaceId, projectId, variables.ref) }),
  })

  const deleteChecklistItem = useMutation({
    mutationFn: ({ ref, itemId }: { ref: string; itemId: string }) =>
      projectService.deleteChecklistItem(workspaceId, projectId, ref, itemId),
    onSuccess: () => {
      return client.invalidateQueries({ queryKey: portalKeys.issueChecklist(workspaceId, projectId, selectedIssueId ?? '') })
    },
  })

  return { checklist, addChecklistItem, toggleChecklistItem, deleteChecklistItem }
}
