import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { kitApi } from './kit.api'
import type { KitRole, KitScope } from './kit.model'

export const kitKeys = {
  scope: (scope: KitScope) => ['kit', scope ?? 'global'] as const,
  bundle: (scope: KitScope, role: KitRole, version?: number) => ['kit', scope ?? 'global', 'bundle', role, version ?? 'latest'] as const,
  drafts: (scope: KitScope, role: KitRole) => ['kit', scope ?? 'global', 'drafts', role] as const,
  versions: (scope: KitScope, role: KitRole) => ['kit', scope ?? 'global', 'versions', role] as const,
  stacks: (scope: KitScope, role: KitRole) => ['kit', scope ?? 'global', 'stacks', role] as const,
  notices: (scope: KitScope) => ['kit', scope ?? 'global', 'notices'] as const,
}

export function useKitBundle(scope: KitScope, role: KitRole, version?: number) {
  return useQuery({ queryKey: kitKeys.bundle(scope, role, version), queryFn: () => kitApi.bundle(scope, role, version) })
}

// Only the workspace owner reads drafts, so the query waits until the caller can manage the kit.
export function useKitDrafts(workspaceId: string, role: KitRole, enabled: boolean) {
  return useQuery({ queryKey: kitKeys.drafts(workspaceId, role), queryFn: () => kitApi.drafts(workspaceId, role), enabled })
}

export function useKitVersions(workspaceId: string, role: KitRole, enabled: boolean) {
  return useQuery({ queryKey: kitKeys.versions(workspaceId, role), queryFn: () => kitApi.versions(workspaceId, role), enabled })
}

export function useKitStacks(scope: KitScope, role: KitRole, enabled: boolean) {
  return useQuery({ queryKey: kitKeys.stacks(scope, role), queryFn: () => kitApi.stacks(scope, role), enabled })
}

export function useKitNotices(workspaceId: string, enabled: boolean) {
  return useQuery({ queryKey: kitKeys.notices(workspaceId), queryFn: () => kitApi.notices(workspaceId), enabled })
}

export function useSaveKitStacks(workspaceId: string, role: KitRole) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (names: string[]) => kitApi.saveStacks(workspaceId, role, names),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: kitKeys.stacks(workspaceId, role) }),
  })
}

// A publish changes every role's bundle and version of the scope, so the scope's queries are read again.
export function usePublishKit(scope: KitScope) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => kitApi.publish(scope),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: kitKeys.scope(scope) }),
  })
}
