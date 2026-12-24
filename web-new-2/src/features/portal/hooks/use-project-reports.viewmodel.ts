import { useQuery } from '@tanstack/react-query'
import type { ProjectReportTab } from '../models/portal.model'
import { projectService } from '../services/project.service'
import { portalKeys } from './portal.keys'

// The charts of the Reports tab. Each one loads only while its own tab is open.
export function useProjectReports(input: {
  workspaceId: string
  projectId: string
  enabled: boolean
  open: boolean
  tab: ProjectReportTab
  sprintId: string
  velocityLimit: 6 | 12 | 24
  flowDays: 7 | 14 | 30 | 60 | 90
}) {
  const { workspaceId, projectId, enabled, open, tab, sprintId, velocityLimit, flowDays } = input

  const burndownQuery = useQuery({
    queryKey: portalKeys.sprintBurndown(workspaceId, projectId, sprintId),
    queryFn: () => projectService.sprintBurndown(workspaceId, projectId, sprintId),
    enabled: enabled && open && tab === 'burndown' && !!sprintId,
    staleTime: 15000,
  })

  const sprintReportQuery = useQuery({
    queryKey: portalKeys.sprintReport(workspaceId, projectId, sprintId),
    queryFn: () => projectService.sprintReport(workspaceId, projectId, sprintId),
    enabled: enabled && open && tab === 'burndown' && !!sprintId,
    staleTime: 15000,
  })

  // Changing a report window keeps the last chart on screen until the new one lands, but never across projects.
  const keepWithinProject = <T>(previous: T | undefined, previousQuery?: { queryKey: readonly unknown[] }) =>
    previousQuery?.queryKey[3] === projectId ? previous : undefined

  const velocityQuery = useQuery({
    queryKey: portalKeys.velocityReport(workspaceId, projectId, velocityLimit),
    queryFn: () => projectService.velocity(workspaceId, projectId, velocityLimit),
    enabled: enabled && open && tab === 'velocity',
    staleTime: 30000,
    placeholderData: keepWithinProject,
  })

  const flowMetricsQuery = useQuery({
    queryKey: portalKeys.flowMetrics(workspaceId, projectId, flowDays),
    queryFn: () => projectService.flowMetrics(workspaceId, projectId, flowDays),
    enabled: enabled && open && tab === 'flow',
    staleTime: 15000,
    placeholderData: keepWithinProject,
  })

  return { burndownQuery, sprintReportQuery, velocityQuery, flowMetricsQuery }
}
