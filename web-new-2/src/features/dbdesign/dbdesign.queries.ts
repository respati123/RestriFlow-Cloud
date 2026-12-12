import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api'
import { dbdesignApi } from './dbdesign.api'
import type { Dialect, LayoutRoute, Operation, ProjectDetail } from './dbdesign.model'

export const dbdesignKeys = {
  summary: (workspaceId: string) => ['dbdesign', 'summary', workspaceId] as const,
  project: (workspaceId: string) => ['dbdesign', 'project', workspaceId] as const,
  sql: (workspaceId: string, databaseId: string) => ['dbdesign', 'sql', workspaceId, databaseId] as const,
  history: (workspaceId: string, tableId: string, columnId: string | undefined, version: number | undefined) =>
    ['dbdesign', 'history', workspaceId, tableId, columnId ?? '', version] as const,
}

export function useWorkspaceDbdesign(workspaceId: string) {
  return useQuery({
    queryKey: dbdesignKeys.summary(workspaceId),
    queryFn: () => dbdesignApi.summary(workspaceId),
    enabled: Boolean(workspaceId),
  })
}

export function useDbdesignProject(workspaceId: string, enabled: boolean) {
  return useQuery({ queryKey: dbdesignKeys.project(workspaceId), queryFn: () => dbdesignApi.get(workspaceId), enabled, retry: false })
}

// Create, trash, and restore change what the whole workspace sees, so the summary and the diagram are read again.
function useWorkspaceChange<T>(workspaceId: string, change: (input: T) => Promise<unknown>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: change,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: dbdesignKeys.summary(workspaceId) })
      await queryClient.invalidateQueries({ queryKey: dbdesignKeys.project(workspaceId) })
    },
  })
}

export function useCreateWorkspaceDbdesign(workspaceId: string) {
  return useWorkspaceChange(workspaceId, ({ name, dialect }: { name: string; dialect: Dialect }) =>
    dbdesignApi.create(workspaceId, name, dialect),
  )
}

export function useTrashWorkspaceDbdesign(workspaceId: string) {
  return useWorkspaceChange(workspaceId, (restore: boolean) =>
    restore ? dbdesignApi.restore(workspaceId) : dbdesignApi.trash(workspaceId),
  )
}

// Changes to the DBDesign run one at a time, in order, so each one is checked against the version the last one produced.
// A conflict means another editor changed it first; the editor reloads it instead of guessing.
function useDiagramWrite<T, A extends { diagram: ProjectDetail['diagram_json']; version: number }>(
  workspaceId: string,
  send: (version: number, input: T) => Promise<A>,
  onAnswer?: (answer: A) => void,
) {
  const queryClient = useQueryClient()
  return useMutation({
    scope: { id: `dbdesign-${workspaceId}` },
    mutationFn: async (input: T) => {
      const current = queryClient.getQueryData<ProjectDetail>(dbdesignKeys.project(workspaceId))
      if (!current) throw new Error('Diagram belum dimuat.')
      return send(current.version, input)
    },
    onSuccess: (answer) => {
      onAnswer?.(answer)
      queryClient.setQueryData<ProjectDetail>(dbdesignKeys.project(workspaceId), (current) =>
        current ? { ...current, diagram_json: answer.diagram, version: answer.version } : current,
      )
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409)
        void queryClient.invalidateQueries({ queryKey: dbdesignKeys.project(workspaceId) })
    },
  })
}

export function useApplyDbdesignOperation(workspaceId: string) {
  return useDiagramWrite(workspaceId, (version, operation: Operation) => dbdesignApi.apply(workspaceId, version, operation))
}

// The server arranges one database. Its relation lines reach `onRoutes` before the new diagram is shown, so they are drawn as they are.
export function useArrangeDbdesign(workspaceId: string, onRoutes: (routes: LayoutRoute[]) => void) {
  return useDiagramWrite(
    workspaceId,
    (version, databaseId: string) => dbdesignApi.layout(workspaceId, version, databaseId),
    (answer) => onRoutes(answer.routes),
  )
}

// The version is part of the key, so a change saved from here or by anyone else reads the history again.
export function useDbdesignHistory(
  workspaceId: string,
  tableId: string,
  columnId: string | undefined,
  version: number | undefined,
  enabled: boolean,
) {
  return useQuery({
    queryKey: dbdesignKeys.history(workspaceId, tableId, columnId, version),
    queryFn: () => dbdesignApi.history(workspaceId, tableId, columnId),
    enabled,
    // Keeps the list on screen while a new version loads, but never shows one column's history under another.
    placeholderData: (previous, previousQuery) =>
      previousQuery?.queryKey[3] === tableId && previousQuery.queryKey[4] === (columnId ?? '') ? previous : undefined,
  })
}

export function useDbdesignSql(workspaceId: string, databaseId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: dbdesignKeys.sql(workspaceId, databaseId ?? ''),
    queryFn: () => dbdesignApi.sql(workspaceId, databaseId ?? ''),
    enabled: enabled && Boolean(databaseId),
    retry: false,
  })
}
