import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo } from 'react'
import type { AssignReleaseIssuesInput, CreateReleaseInput, PublishReleaseInput, UpdateReleaseInput } from '../models/portal.model'
import { projectService } from '../services/project.service'
import { portalKeys } from './portal.keys'

// The releases of the project and the one open on the Releases tab. A change also refreshes the issues, since a release links them.
export function useProjectReleases(input: {
  workspaceId: string
  projectId: string
  enabled: boolean
  open: boolean
  selectedReleaseId: string | null
  clearSelectedRelease: () => void
  invalidateProjectData: () => Promise<void>
}) {
  const { workspaceId, projectId, enabled, open, selectedReleaseId, clearSelectedRelease, invalidateProjectData } = input
  const client = useQueryClient()

  const releases = useQuery({
    queryKey: portalKeys.releases(workspaceId, projectId),
    queryFn: () => projectService.releases(workspaceId, projectId),
    enabled: enabled,
    staleTime: 15000,
  })
  const releaseList = releases.data ?? []
  const plannedReleaseCount = useMemo(() => releaseList.filter((rel) => rel.status === 'planned').length, [releaseList])
  const selectedRelease = useQuery({
    queryKey: portalKeys.release(workspaceId, projectId, selectedReleaseId ?? ''),
    queryFn: () => projectService.release(workspaceId, projectId, selectedReleaseId ?? ''),
    enabled: enabled && open && !!selectedReleaseId,
    staleTime: 10000,
  })

  const syncReleaseCache = async (updated: { id: string }) => {
    client.setQueryData(portalKeys.release(workspaceId, projectId, updated.id), updated)
    await Promise.all([client.invalidateQueries({ queryKey: portalKeys.releases(workspaceId, projectId) }), invalidateProjectData()])
  }

  const createRelease = useMutation({
    meta: { success: 'toast.releaseCreated' },
    mutationFn: (input: CreateReleaseInput) => projectService.createRelease(workspaceId, projectId, input),
    onSuccess: syncReleaseCache,
  })

  const updateRelease = useMutation({
    mutationFn: ({ releaseId, input }: { releaseId: string; input: UpdateReleaseInput }) =>
      projectService.updateRelease(workspaceId, projectId, releaseId, input),
    onSuccess: syncReleaseCache,
  })

  const assignReleaseIssues = useMutation({
    meta: { success: 'toast.releaseIssuesAdded' },
    mutationFn: ({ releaseId, input }: { releaseId: string; input: AssignReleaseIssuesInput }) =>
      projectService.assignReleaseIssues(workspaceId, projectId, releaseId, input),
    onSuccess: syncReleaseCache,
  })

  const publishRelease = useMutation({
    meta: { success: 'toast.releasePublished' },
    mutationFn: ({ releaseId, input }: { releaseId: string; input?: PublishReleaseInput }) =>
      projectService.publishRelease(workspaceId, projectId, releaseId, input),
    onSuccess: syncReleaseCache,
  })

  const reopenRelease = useMutation({
    meta: { success: 'toast.releaseReopened' },
    mutationFn: (releaseId: string) => projectService.reopenRelease(workspaceId, projectId, releaseId),
    onSuccess: syncReleaseCache,
  })

  const archiveRelease = useMutation({
    meta: { success: 'toast.releaseArchived' },
    mutationFn: (releaseId: string) => projectService.archiveRelease(workspaceId, projectId, releaseId),
    onSuccess: syncReleaseCache,
  })

  const generateReleaseNotes = useMutation({
    meta: { success: 'toast.releaseNotesGenerated' },
    mutationFn: (releaseId: string) => projectService.generateReleaseNotes(workspaceId, projectId, releaseId),
    onSuccess: syncReleaseCache,
  })

  const deleteRelease = useMutation({
    meta: { success: 'toast.releaseDeleted' },
    mutationFn: (releaseId: string) => projectService.deleteRelease(workspaceId, projectId, releaseId),
    onSuccess: async (_data, releaseId) => {
      if (selectedReleaseId === releaseId) clearSelectedRelease()
      await Promise.all([client.invalidateQueries({ queryKey: portalKeys.releases(workspaceId, projectId) }), invalidateProjectData()])
    },
  })

  return {
    releases,
    releaseList,
    plannedReleaseCount,
    selectedRelease,
    createRelease,
    updateRelease,
    assignReleaseIssues,
    publishRelease,
    reopenRelease,
    archiveRelease,
    generateReleaseNotes,
    deleteRelease,
  }
}
