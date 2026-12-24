import { useMutation } from '@tanstack/react-query'
import type { CreateSprintInput, Issue, Sprint } from '../models/portal.model'
import { projectService } from '../services/project.service'

// Creating, starting and closing sprints, and moving issues between them. Each change refreshes the project data.
export function useProjectSprints(input: {
  workspaceId: string
  projectId: string
  sprints: Array<Sprint & { issues: Issue[] }>
  invalidateProjectData: () => Promise<void>
  onCreated: () => void
  onClosed: () => void
}) {
  const { workspaceId, projectId, sprints, invalidateProjectData, onCreated, onClosed } = input

  const createSprint = useMutation({
    meta: { success: 'toast.sprintCreated' },
    mutationFn: (payload: CreateSprintInput) => projectService.createSprint(workspaceId, projectId, payload),
    onSuccess: async () => {
      onCreated()
      await invalidateProjectData()
    },
  })

  const startSprint = useMutation({
    meta: { success: 'toast.sprintStarted' },
    mutationFn: (sprintId: string) => projectService.startSprint(workspaceId, projectId, sprintId),
    onSuccess: invalidateProjectData,
  })

  const closeSprint = useMutation({
    meta: { success: 'toast.sprintClosed' },
    mutationFn: ({ sprintId, carryTo }: { sprintId: string; carryTo: string }) =>
      projectService.closeSprint(workspaceId, projectId, sprintId, carryTo),
    onSuccess: async () => {
      onClosed()
      await invalidateProjectData()
    },
  })

  const addSprintItem = useMutation({
    meta: { success: 'toast.addedToSprint' },
    mutationFn: ({ sprintId, issueId }: { sprintId: string; issueId: string }) =>
      projectService.addSprintItem(workspaceId, projectId, sprintId, issueId),
    onSuccess: invalidateProjectData,
  })

  const removeSprintItem = useMutation({
    meta: { success: 'toast.removedFromSprint' },
    mutationFn: ({ sprintId, issueRef }: { sprintId: string; issueRef: string }) =>
      projectService.removeSprintItem(workspaceId, projectId, sprintId, issueRef),
    onSuccess: invalidateProjectData,
  })

  const moveIssueToSprint = async (issue: Issue, targetSprintId: string | null) => {
    const currentSprintId = sprints.find((s) => s.issues.some((item) => item.id === issue.id))?.id ?? issue.sprintId ?? null
    if (currentSprintId === targetSprintId) return
    if (currentSprintId && targetSprintId === null) {
      await removeSprintItem.mutateAsync({ sprintId: currentSprintId, issueRef: issue.id })
      return
    }
    if (!currentSprintId && targetSprintId) {
      await addSprintItem.mutateAsync({ sprintId: targetSprintId, issueId: issue.id })
      return
    }
    if (currentSprintId && targetSprintId && currentSprintId !== targetSprintId) {
      await removeSprintItem.mutateAsync({ sprintId: currentSprintId, issueRef: issue.id })
      await addSprintItem.mutateAsync({ sprintId: targetSprintId, issueId: issue.id })
    }
  }

  return { createSprint, startSprint, closeSprint, addSprintItem, removeSprintItem, moveIssueToSprint }
}
