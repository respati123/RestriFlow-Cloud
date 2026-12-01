import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api'
import { dbdesignApi } from './dbdesign.api'
import type { Dialect, Operation, ProjectDetail } from './dbdesign.model'

export const dbdesignKeys = {
  projects: ['dbdesign', 'projects'] as const,
  project: (id: string) => ['dbdesign', 'project', id] as const,
  sql: (id: string) => ['dbdesign', 'sql', id] as const,
}

export function useDbdesignProjects() {
  return useQuery({ queryKey: dbdesignKeys.projects, queryFn: dbdesignApi.list })
}

export function useDbdesignProject(id: string) {
  return useQuery({ queryKey: dbdesignKeys.project(id), queryFn: () => dbdesignApi.get(id), enabled: Boolean(id), retry: false })
}

export function useCreateDbdesignProject() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ name, dialect }: { name: string; dialect: Dialect }) => dbdesignApi.create(name, dialect),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: dbdesignKeys.projects }),
  })
}

// Changes to one diagram run one at a time, in order, so each one is checked against the version the last one produced.
// A conflict means another editor changed the diagram first; the editor reloads it instead of guessing.
export function useApplyDbdesignOperation(projectId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    scope: { id: `dbdesign-${projectId}` },
    mutationFn: async (operation: Operation) => {
      const current = queryClient.getQueryData<ProjectDetail>(dbdesignKeys.project(projectId))
      if (!current) throw new Error('Diagram belum dimuat.')
      return dbdesignApi.apply(projectId, current.version, operation)
    },
    onSuccess: (answer) => {
      queryClient.setQueryData<ProjectDetail>(dbdesignKeys.project(projectId), (current) =>
        current ? { ...current, diagram_json: answer.diagram, version: answer.version } : current,
      )
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409)
        void queryClient.invalidateQueries({ queryKey: dbdesignKeys.project(projectId) })
    },
  })
}

export function useDbdesignSql(projectId: string, enabled: boolean) {
  return useQuery({ queryKey: dbdesignKeys.sql(projectId), queryFn: () => dbdesignApi.sql(projectId), enabled, retry: false })
}
