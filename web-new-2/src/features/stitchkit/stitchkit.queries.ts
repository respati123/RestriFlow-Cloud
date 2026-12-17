import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import { toast } from '@/components/ui/toast'
import { isUnavailable, stitchkitApi } from './stitchkit.api'

export const stitchkitKeys = {
  access: (ws: string) => ['stitchkit', 'access', ws] as const,
  projects: (ws: string) => ['stitchkit', 'projects', ws] as const,
  doc: (ws: string, projectId: string) => ['stitchkit', 'doc', ws, projectId] as const,
  comments: (ws: string, projectId: string) => ['stitchkit', 'comments', ws, projectId] as const,
  history: (ws: string, screenId: string, version: number) => ['stitchkit', 'history', ws, screenId, version] as const,
  references: (ws: string, projectId: string) => ['stitchkit', 'references', ws, projectId] as const,
  releases: (ws: string, projectId: string) => ['stitchkit', 'releases', ws, projectId] as const,
  trash: (ws: string, projectId: string) => ['stitchkit', 'trash', ws, projectId] as const,
}

// A design server that is down answers the same on a retry, so it is not retried; other failures retry once.
export const retryUnlessUnavailable = (count: number, error: unknown) => !isUnavailable(error) && count < 1

export function useStitchkitApi(workspaceId: string) {
  return useMemo(() => stitchkitApi(workspaceId), [workspaceId])
}

export function useStitchkitAccess(workspaceId: string) {
  const api = useStitchkitApi(workspaceId)
  return useQuery({ queryKey: stitchkitKeys.access(workspaceId), queryFn: api.access, staleTime: 60_000, retry: retryUnlessUnavailable })
}

export function useStitchkitProjects(workspaceId: string) {
  const api = useStitchkitApi(workspaceId)
  return useQuery({ queryKey: stitchkitKeys.projects(workspaceId), queryFn: api.listProjects, retry: retryUnlessUnavailable })
}

// Create, duplicate, and delete change the list everyone in the workspace sees, so it is read again.
function useProjectsChange<T, R>(workspaceId: string, change: (input: T) => Promise<R>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: change,
    onSuccess: () => client.invalidateQueries({ queryKey: stitchkitKeys.projects(workspaceId) }),
  })
}

export function useCreateStitchkitProject(workspaceId: string) {
  const api = useStitchkitApi(workspaceId)
  return useProjectsChange(workspaceId, (input: { name: string; description?: string }) => api.createProject(input))
}

export function useDuplicateStitchkitProject(workspaceId: string) {
  const api = useStitchkitApi(workspaceId)
  return useProjectsChange(workspaceId, (id: string) => api.duplicateProject(id))
}

export function useDeleteStitchkitProject(workspaceId: string) {
  const api = useStitchkitApi(workspaceId)
  return useProjectsChange(workspaceId, (id: string) => api.deleteProject(id))
}

// A change that alters what a list shows: the queries under the given keys are read again when it succeeds. A key is a
// prefix, so one key refreshes everything below it.
export function useStitchkitChange<T, R>(keys: readonly (readonly unknown[])[], change: (input: T) => Promise<R>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: change,
    onSuccess: () => Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey }))),
    onError: (error) => toast.error(error instanceof Error ? error.message : String(error)),
  })
}
