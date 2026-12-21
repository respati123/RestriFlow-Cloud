import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState } from 'react'
import { useSyncUrlSearch } from '@/hooks/use-sync-url-search'
import type {
  AddPlanningCommentInput,
  AssignReleaseIssuesInput,
  BacklogData,
  ChecklistItem,
  CommentTargetKind,
  CreateIssueInput,
  CreateProductFlowInput,
  CreateReleaseInput,
  CreateSprintInput,
  EpicDocuments,
  Issue,
  IssuePriority,
  IssueStatus,
  IssueType,
  LinkKind,
  Page,
  ProjectDiscipline,
  ProjectMode,
  ProjectReportTab,
  PublishReleaseInput,
  TicketDetails,
  TicketRole,
  UpdateIssueInput,
  UpdateProductFlowInput,
  UpdateReleaseInput,
  WorkspaceRole,
} from '../models/portal.model'
import { projectService } from '../services/project.service'
import {
  type BoardColumnKey,
  createOnce,
  dedupeWorkIssues,
  filterProjectIssues,
  type IssueDisplayMode,
  type IssueGroupBy,
  type IssueQuickPreset,
  type ProjectSubTab,
} from '../utils/project-issues.utils'
import { pickDefaultReportSprint } from '../utils/project-reports.utils'
import {
  buildProjectUrlSearch,
  type EpicDetailTab,
  type EpicRailTab,
  type ProjectUrlState,
  readProjectUrlState,
} from '../utils/project-url.utils'
import { ALL_FILTERS, rangeStartFor, shiftAnchor, type TimelineFilters, type TimelineScale, todayString } from '../utils/timeline.utils'
import { workRules } from '../utils/work-rules.utils'
import { portalKeys } from './portal.keys'
import { useEpicWorkspaceViewModel } from './use-epic-workspace.viewmodel'

export type { ProjectSubTab }

export interface OpenCreateIssueOptions {
  type?: IssueType
  status?: IssueStatus
  parentId?: string | null
  sprintId?: string | null
}

export type CreateIssueError = Error & { createdIssue?: Issue }

export type CreateIssueExtendedInput = CreateIssueInput & {
  sprintId?: string | null
  initialStatus?: IssueStatus
}

export function useProjectsViewModel(input: {
  workspaceId: string
  workspaceRole?: WorkspaceRole
  currentUserId?: string
  authenticated: boolean
  active: boolean
  canEdit: boolean
  // The current route, including the search, so a link to a project or an issue can be applied.
  location: string
}) {
  const client = useQueryClient()
  const { workspaceId, workspaceRole, currentUserId, authenticated, active, canEdit } = input
  const enabled = authenticated && !!workspaceId && active

  const [urlTarget, setUrlTarget] = useState<ProjectUrlState>(() =>
    typeof window !== 'undefined'
      ? readProjectUrlState(window.location.search)
      : {
          view: 'issues' as ProjectSubTab,
          epicRef: null,
          epicTab: 'spec' as EpicDetailTab,
          epicRail: 'pipeline' as EpicRailTab,
          flowId: null,
          reportTab: 'burndown' as ProjectReportTab,
          reportSprintId: null,
          releaseId: null,
          projectId: null,
          issueId: null,
        },
  )

  const [rawSelectedProjectId, setSelectedProjectId] = useState(urlTarget.projectId ?? '')
  const [rawSubTab, setSubTab] = useState<ProjectSubTab>(urlTarget.view)
  const [rawSelectedEpicId, setSelectedEpicId] = useState('')
  const [rawEpicViewMode, setRawEpicViewMode] = useState<'list' | 'detail' | null>(null)
  const setEpicViewMode = (mode: 'list' | 'detail') => setRawEpicViewMode(mode)
  const [epicDetailTab, setEpicDetailTab] = useState<EpicDetailTab>(urlTarget.epicTab)
  const [epicRailTab, setEpicRailTab] = useState<EpicRailTab>(urlTarget.epicRail)
  const [rawSelectedFlowId, setSelectedFlowId] = useState('')
  const [flowBreadcrumbs, setFlowBreadcrumbs] = useState<Array<{ id: string; name: string }>>([])
  const [flowHighlightEpicId, setFlowHighlightEpicId] = useState<string>('all')

  const [issuePreset, setIssuePreset] = useState<IssueQuickPreset>('all')
  const [viewMode, setViewMode] = useState<IssueDisplayMode>('list')
  const [boardViewMode, setBoardViewMode] = useState<IssueDisplayMode>('board')
  const [groupBy, setGroupBy] = useState<IssueGroupBy>('status')
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | 'story' | 'task' | 'bug'>('all')
  const [roleFilter, setRoleFilter] = useState<'all' | TicketRole>('all')
  const [epicFilter, setEpicFilter] = useState<string>('all')
  const [priorityFilter, setPriorityFilter] = useState<'all' | IssuePriority>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | BoardColumnKey>('all')

  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(urlTarget.issueId)
  // A notification or backlink can name a project target while this page is mounted, so the URL is read again whenever it changes.
  // Applied once per URL: a later change in the page writes the same ids back, so nothing is applied twice.
  const [appliedLocation, setAppliedLocation] = useState(input.location)
  let nextUrlTarget = urlTarget
  if (input.location !== appliedLocation) {
    setAppliedLocation(input.location)
    const search = input.location.includes('?') ? input.location.slice(input.location.indexOf('?')) : ''
    if (active && search) {
      const link = readProjectUrlState(search)
      nextUrlTarget = link
      setUrlTarget(link)
      if (link.projectId) setSelectedProjectId(link.projectId)
      setSubTab(link.view)
      if (link.issueId) setSelectedIssueId(link.issueId)
      if (link.view === 'specs' && link.epicRef) {
        setSelectedEpicId('')
        setRawEpicViewMode(null)
        setEpicDetailTab(link.epicTab)
        setEpicRailTab(link.epicRail)
      }
      if (link.view === 'productFlow' && link.flowId) {
        setSelectedFlowId('')
        setFlowBreadcrumbs([])
      }
    }
  }
  const [commandBarOpen, setCommandBarOpen] = useState(false)
  const [createIssueOpen, setCreateIssueOpen] = useState(false)
  const [createIssueDefaultType, setCreateIssueDefaultType] = useState<IssueType>('task')
  const [createIssueDefaults, setCreateIssueDefaults] = useState<OpenCreateIssueOptions | null>(null)
  const [createSprintOpen, setCreateSprintOpen] = useState(false)
  const [closingSprintId, setClosingSprintId] = useState<string | null>(null)
  const [editingTicketRef, setEditingTicketRef] = useState<string | null>(null)
  const [timelineScale, setTimelineScale] = useState<TimelineScale>('week')
  const [timelineAnchor, setTimelineAnchor] = useState(() => todayString())
  const [timelineFilters, setTimelineFilters] = useState<TimelineFilters>(ALL_FILTERS)
  const [reportTab, setReportTab] = useState<ProjectReportTab>(urlTarget.reportTab)
  const [rawReportSprintId, setReportSprintId] = useState('')
  const [velocityLimit, setVelocityLimit] = useState<6 | 12 | 24>(6)
  const [flowDays, setFlowDays] = useState<7 | 14 | 30 | 60 | 90>(30)
  const [selectedReleaseId, setSelectedReleaseId] = useState<string | null>(urlTarget.releaseId)

  const projects = useQuery({
    queryKey: portalKeys.projects(workspaceId),
    queryFn: () => projectService.projects(workspaceId),
    enabled,
    staleTime: 30000,
  })

  const projectList = projects.data ?? []
  const activeProject = projectList.find((project) => project.id === rawSelectedProjectId) ?? projectList[0] ?? null
  const selectedProjectId = activeProject?.id ?? ''
  const projectId = selectedProjectId
  const projectEnabled = enabled && !!projectId

  // The hook stays mounted across workspaces and projects, so state that names one project's records is reset when
  // the project changes. The first load keeps what the URL asked for.
  const projectScope = `${workspaceId}/${projectId}`
  const [lastProjectScope, setLastProjectScope] = useState(projectScope)
  if (lastProjectScope !== projectScope) {
    setLastProjectScope(projectScope)
    if (lastProjectScope.split('/')[1]) {
      setEpicFilter('all')
      setSelectedIssueId(nextUrlTarget.projectId === projectId ? nextUrlTarget.issueId : null)
      setSelectedReleaseId(null)
      setEditingTicketRef(null)
      setSelectedEpicId('')
      setRawEpicViewMode(null)
      setSelectedFlowId('')
      setFlowBreadcrumbs([])
      setFlowHighlightEpicId('all')
      setReportSprintId('')
      setTimelineFilters(ALL_FILTERS)
      setClosingSprintId(null)
      setCreateIssueDefaults(null)
    }
  }
  const subTab: ProjectSubTab = activeProject?.mode === 'kanban' && rawSubTab === 'backlog' ? 'board' : rawSubTab

  const backlog = useQuery({
    queryKey: portalKeys.projectBacklog(workspaceId, projectId),
    queryFn: () => projectService.backlog(workspaceId, projectId),
    enabled: projectEnabled,
    staleTime: 15000,
  })

  const epics = useQuery({
    queryKey: portalKeys.projectEpics(workspaceId, projectId),
    queryFn: () => projectService.issues(workspaceId, projectId, { type: 'epic' }),
    enabled: projectEnabled,
    staleTime: 30000,
  })

  const epicList = epics.data?.items ?? []
  const matchedInitialEpic =
    rawSelectedEpicId === '' && urlTarget.epicRef
      ? epicList.find((epic) => epic.featureCode === urlTarget.epicRef || epic.key === urlTarget.epicRef || epic.id === urlTarget.epicRef)
      : undefined
  const activeEpic =
    (rawSelectedEpicId ? epicList.find((epic) => epic.id === rawSelectedEpicId) : undefined) ?? matchedInitialEpic ?? epicList[0] ?? null
  const selectedEpicId = activeEpic?.id ?? ''
  const epicViewMode: 'list' | 'detail' =
    rawEpicViewMode ?? (urlTarget.view === 'specs' && urlTarget.epicRef && (!epics.isSuccess || !!matchedInitialEpic) ? 'detail' : 'list')

  const epicDocQueries = useQueries({
    queries: epicList.map((epic) => ({
      queryKey: portalKeys.epicDocuments(workspaceId, projectId, epic.id),
      queryFn: () => projectService.epicDocuments(workspaceId, projectId, epic.id),
      enabled: projectEnabled && subTab === 'specs',
      staleTime: 30000,
    })),
  })

  const epicDocumentsByEpicId = useMemo(() => {
    const map = new Map<string, EpicDocuments>()
    epicList.forEach((epic, idx) => {
      const data = epicDocQueries[idx]?.data
      if (data) map.set(epic.id, data)
    })
    return map
  }, [epicList, epicDocQueries])

  const allIssues = useQuery({
    queryKey: portalKeys.projectIssues(workspaceId, projectId, 'all'),
    queryFn: () => projectService.allIssues(workspaceId, projectId),
    enabled: projectEnabled,
    staleTime: 15000,
  })

  const timelineIssues = useQuery({
    queryKey: portalKeys.projectIssues(workspaceId, projectId, 'timeline'),
    queryFn: () => projectService.allIssues(workspaceId, projectId),
    enabled: projectEnabled && subTab === 'timeline',
    staleTime: 15000,
  })

  const timelineSprints = useQuery({
    queryKey: portalKeys.projectSprints(workspaceId, projectId),
    queryFn: () => projectService.sprints(workspaceId, projectId),
    // An open issue needs every sprint, closed ones too, to name them in its activity.
    enabled: projectEnabled && (subTab === 'timeline' || (subTab === 'reports' && activeProject?.mode === 'scrum') || !!selectedIssueId),
    staleTime: 30000,
  })

  const timelineRangeStart = rangeStartFor(timelineAnchor, timelineScale)
  const shiftTimeline = (direction: -1 | 1) => setTimelineAnchor(shiftAnchor(timelineAnchor, timelineScale, direction))
  const updateTimelineFilter = (key: keyof TimelineFilters, value: string) =>
    setTimelineFilters((current) => ({ ...current, [key]: value }))

  const productFlows = useQuery({
    queryKey: portalKeys.productFlows(workspaceId, projectId),
    queryFn: () => projectService.productFlows(workspaceId, projectId),
    enabled: projectEnabled && (subTab === 'productFlow' || subTab === 'specs'),
    staleTime: 15000,
  })

  const productFlowList = productFlows.data ?? []
  const activeFlow =
    (rawSelectedFlowId ? productFlowList.find((flow) => flow.id === rawSelectedFlowId) : undefined) ??
    (rawSelectedFlowId === '' && urlTarget.flowId ? productFlowList.find((flow) => flow.id === urlTarget.flowId) : undefined) ??
    productFlowList[0] ??
    null
  const selectedFlowId = activeFlow?.id ?? ''

  const selectedProductFlow = useQuery({
    queryKey: portalKeys.productFlow(workspaceId, projectId, selectedFlowId),
    queryFn: () => projectService.productFlow(workspaceId, projectId, selectedFlowId),
    enabled: projectEnabled && subTab === 'productFlow' && !!selectedFlowId,
    staleTime: 10000,
  })

  const projectMembers = useQuery({
    queryKey: portalKeys.projectMembers(workspaceId, projectId),
    queryFn: () => projectService.projectMembers(workspaceId, projectId),
    enabled: projectEnabled,
    staleTime: 30000,
  })

  const wipLimits = useQuery({
    queryKey: portalKeys.wipLimits(workspaceId, projectId),
    queryFn: () => projectService.wipLimits(workspaceId, projectId),
    enabled: projectEnabled && (subTab === 'board' || subTab === 'issues' || subTab === 'settings'),
    staleTime: 30000,
  })

  const boardEpicTickets = useQuery({
    queryKey: portalKeys.epicTickets(workspaceId, projectId, epicFilter),
    queryFn: () => projectService.epicTickets(workspaceId, projectId, epicFilter),
    enabled: projectEnabled && (subTab === 'board' || subTab === 'issues') && epicFilter !== 'all',
    staleTime: 15000,
  })

  const epicWorkspace = useEpicWorkspaceViewModel({
    workspaceId,
    projectId,
    epicId: selectedEpicId,
    enabled: projectEnabled && subTab === 'specs',
  })

  const checklist = useQuery({
    queryKey: portalKeys.issueChecklist(workspaceId, projectId, selectedIssueId ?? ''),
    queryFn: () => projectService.checklist(workspaceId, projectId, selectedIssueId ?? ''),
    enabled: projectEnabled && !!selectedIssueId,
    staleTime: 10000,
  })

  const myDisciplines = useMemo(() => {
    if (!currentUserId) return [] as ProjectDiscipline[]
    return projectMembers.data?.find((member) => member.userId === currentUserId)?.disciplines ?? []
  }, [currentUserId, projectMembers.data])

  const isOwner = workspaceRole === 'owner'
  const isViewer = workspaceRole === 'viewer'
  const isPm = !isViewer && (isOwner || myDisciplines.includes('pm'))
  const isTechLead = !isViewer && (isOwner || myDisciplines.includes('tech_lead'))
  const isApprover = isPm || isTechLead
  const isUiUx = !isViewer && myDisciplines.includes('ui_ux')
  const isQa = !isViewer && myDisciplines.includes('qa')
  const rules = workRules({
    userId: currentUserId,
    isPm,
    isTechLead,
    isQa: !isViewer && (isOwner || isQa),
    isBackend: !isViewer && (isOwner || myDisciplines.includes('backend')),
  })

  const invalidateProjectData = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ['portal', workspaceId, 'projects', projectId, 'activity'] }),
      client.invalidateQueries({ queryKey: portalKeys.projects(workspaceId), exact: true }),
      client.invalidateQueries({ queryKey: portalKeys.projectBacklog(workspaceId, projectId) }),
      client.invalidateQueries({ queryKey: portalKeys.projectEpics(workspaceId, projectId) }),
      client.invalidateQueries({ queryKey: portalKeys.projectIssues(workspaceId, projectId, 'all') }),
      client.invalidateQueries({ queryKey: portalKeys.projectIssues(workspaceId, projectId, 'timeline') }),
      client.invalidateQueries({ queryKey: portalKeys.projectSprints(workspaceId, projectId) }),
      selectedEpicId
        ? client.invalidateQueries({ queryKey: portalKeys.epicTickets(workspaceId, projectId, selectedEpicId) })
        : Promise.resolve(),
    ])
  }

  const invalidateIssuePatch = async (variables: { ref: string; patch: UpdateIssueInput }, updated?: Issue, failed?: boolean) => {
    const { ref, patch } = variables
    await Promise.all([
      client.invalidateQueries({ queryKey: ['portal', workspaceId, 'projects', projectId, 'activity'] }),
      failed ? client.invalidateQueries({ queryKey: portalKeys.projectBacklog(workspaceId, projectId) }) : Promise.resolve(),
      failed ? client.invalidateQueries({ queryKey: portalKeys.projectIssues(workspaceId, projectId, 'all') }) : Promise.resolve(),
      failed || updated?.type === 'epic'
        ? client.invalidateQueries({ queryKey: portalKeys.projectEpics(workspaceId, projectId) })
        : Promise.resolve(),
      patch.releaseId !== undefined
        ? client.invalidateQueries({ queryKey: portalKeys.releases(workspaceId, projectId) })
        : Promise.resolve(),
      patch.releaseId !== undefined && selectedReleaseId
        ? client.invalidateQueries({ queryKey: portalKeys.release(workspaceId, projectId, selectedReleaseId) })
        : Promise.resolve(),
      subTab === 'specs' && selectedEpicId
        ? client.invalidateQueries({ queryKey: portalKeys.epicTickets(workspaceId, projectId, selectedEpicId) })
        : Promise.resolve(),
      epicFilter !== 'all'
        ? client.invalidateQueries({ queryKey: portalKeys.epicTickets(workspaceId, projectId, epicFilter) })
        : Promise.resolve(),
      selectedIssue?.isTicket && (patch.status !== undefined || patch.points !== undefined || patch.parentId !== undefined)
        ? client.invalidateQueries({ queryKey: portalKeys.ticket(workspaceId, projectId, ref) })
        : Promise.resolve(),
    ])
  }

  const patchIssueCaches = (ref: string, transform: (item: Issue) => Issue) => {
    const backlogKey = portalKeys.projectBacklog(workspaceId, projectId)
    const allKey = portalKeys.projectIssues(workspaceId, projectId, 'all')
    const timelineKey = portalKeys.projectIssues(workspaceId, projectId, 'timeline')
    const epicsKey = portalKeys.projectEpics(workspaceId, projectId)

    const prevBacklog = client.getQueryData<BacklogData>(backlogKey)
    const prevAll = client.getQueryData<Issue[]>(allKey)
    const prevTimeline = client.getQueryData<Issue[]>(timelineKey)
    const prevEpics = client.getQueryData<Page<Issue>>(epicsKey)

    const matches = (item: Issue) => item.id === ref || item.key === ref
    const apply = (item: Issue) => (matches(item) ? transform(item) : item)

    if (prevBacklog) {
      client.setQueryData<BacklogData>(backlogKey, {
        ...prevBacklog,
        sprints: prevBacklog.sprints.map((sprint) => ({ ...sprint, issues: sprint.issues.map(apply) })),
        backlog: { ...prevBacklog.backlog, items: prevBacklog.backlog.items.map(apply) },
      })
    }
    if (prevAll) {
      client.setQueryData<Issue[]>(allKey, prevAll.map(apply))
    }
    if (prevTimeline) {
      client.setQueryData<Issue[]>(timelineKey, prevTimeline.map(apply))
    }
    if (prevEpics) {
      client.setQueryData<Page<Issue>>(epicsKey, { ...prevEpics, items: prevEpics.items.map(apply) })
    }

    return { prevBacklog, prevAll, prevTimeline, prevEpics }
  }

  // The issue a failed create already stored, with the request that made it. Retrying the same request only redoes
  // the steps after the create, so it never makes a second issue. shortcut: a retry with edited fields creates a new
  // issue, fine until the server takes status and sprint in the create request.
  const createdBeforeFailure = useRef<{ request: string; issue: Issue } | null>(null)
  const createIssue = useMutation({
    meta: { success: 'toast.issueCreated' },
    mutationFn: async ({ sprintId, initialStatus, ...payload }: CreateIssueExtendedInput) => {
      const request = JSON.stringify({ workspaceId, projectId, payload })
      let created = await createOnce(createdBeforeFailure, request, () => projectService.createIssue(workspaceId, projectId, payload))
      try {
        if (initialStatus && created.type !== 'epic' && created.status !== initialStatus) {
          created = await projectService.updateIssue(workspaceId, projectId, created.id, { status: initialStatus })
          createdBeforeFailure.current = { request, issue: created }
        }
        if (sprintId && created.type !== 'epic') {
          await projectService.addSprintItem(workspaceId, projectId, sprintId, created.id)
        }
      } catch (error) {
        // The issue exists even though a later step failed, so the caller can point the user to it.
        throw Object.assign(error instanceof Error ? error : new Error(String(error)), { createdIssue: created })
      }
      return created
    },
    onError: () => {
      if (createdBeforeFailure.current) void invalidateProjectData()
    },
    onSuccess: async (created) => {
      createdBeforeFailure.current = null
      setCreateIssueOpen(false)
      setCreateIssueDefaults(null)
      if (created.type === 'epic') setSelectedEpicId(created.id)
      await invalidateProjectData()
    },
  })

  const updateIssue = useMutation({
    mutationFn: ({ ref, patch }: { ref: string; patch: UpdateIssueInput }) =>
      projectService.updateIssue(workspaceId, projectId, ref, patch),
    onMutate: async ({ ref, patch }) => {
      await Promise.all([
        client.cancelQueries({ queryKey: portalKeys.projectBacklog(workspaceId, projectId) }),
        client.cancelQueries({ queryKey: portalKeys.projectIssues(workspaceId, projectId, 'all') }),
        client.cancelQueries({ queryKey: portalKeys.projectEpics(workspaceId, projectId) }),
      ])
      return patchIssueCaches(ref, (item) => ({ ...item, ...patch }))
    },
    onSuccess: (updated, { ref }) => {
      patchIssueCaches(ref, () => updated)
    },
    onError: (_error, _variables, context) => {
      if (!context) return
      if (context.prevBacklog) {
        client.setQueryData(portalKeys.projectBacklog(workspaceId, projectId), context.prevBacklog)
      }
      if (context.prevAll) {
        client.setQueryData(portalKeys.projectIssues(workspaceId, projectId, 'all'), context.prevAll)
      }
      if (context.prevTimeline) {
        client.setQueryData(portalKeys.projectIssues(workspaceId, projectId, 'timeline'), context.prevTimeline)
      }
      if (context.prevEpics) {
        client.setQueryData(portalKeys.projectEpics(workspaceId, projectId), context.prevEpics)
      }
    },
    onSettled: (updated, error, variables) => void invalidateIssuePatch(variables, updated, Boolean(error)),
  })

  const publishIssue = useMutation({
    meta: { success: 'toast.issuePublished' },
    mutationFn: (ref: string) => projectService.publishIssue(workspaceId, projectId, ref),
    onSuccess: invalidateProjectData,
  })

  const createSprint = useMutation({
    meta: { success: 'toast.sprintCreated' },
    mutationFn: (payload: CreateSprintInput) => projectService.createSprint(workspaceId, projectId, payload),
    onSuccess: async () => {
      setCreateSprintOpen(false)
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
      setClosingSprintId(null)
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

  const updateSettings = useMutation({
    meta: { success: 'toast.settingsSaved' },
    mutationFn: (patch: { key?: string; mode?: ProjectMode; productGoal?: string }) =>
      projectService.updateSettings(workspaceId, projectId, patch),
    onSuccess: invalidateProjectData,
  })

  const assignProjectMember = useMutation({
    meta: { success: 'toast.disciplinesSaved' },
    mutationFn: ({ userId, disciplines }: { userId: string; disciplines: ProjectDiscipline[] }) =>
      projectService.assignProjectMember(workspaceId, projectId, userId, disciplines),
    onSuccess: () => client.invalidateQueries({ queryKey: portalKeys.projectMembers(workspaceId, projectId) }),
  })

  const setWipLimit = useMutation({
    meta: { success: 'toast.wipLimitSaved' },
    mutationFn: ({ status, limit }: { status: string; limit: number | null }) =>
      projectService.setWipLimit(workspaceId, projectId, status, limit),
    onSuccess: () => client.invalidateQueries({ queryKey: portalKeys.wipLimits(workspaceId, projectId) }),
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

  const sprints = backlog.data?.sprints ?? []
  const activeSprint = sprints.find((sprint) => sprint.status === 'active') ?? null
  const plannedSprints = sprints.filter((sprint) => sprint.status === 'planned')
  const backlogItems = backlog.data?.backlog.items ?? []

  const reportSprints = timelineSprints.data ?? sprints
  const effectiveReportTab: ProjectReportTab = activeProject?.mode === 'kanban' ? 'flow' : reportTab
  const activeReportSprint =
    (rawReportSprintId ? reportSprints.find((sprint) => sprint.id === rawReportSprintId) : undefined) ??
    (rawReportSprintId === '' && urlTarget.reportSprintId
      ? reportSprints.find((sprint) => sprint.id === urlTarget.reportSprintId)
      : undefined) ??
    pickDefaultReportSprint(reportSprints)
  const reportSprintId = activeReportSprint?.id ?? ''

  const epicUrlReady = !urlTarget.epicRef || epics.isSuccess || !!rawSelectedEpicId || subTab !== 'specs'
  const flowUrlReady = !urlTarget.flowId || productFlows.isSuccess || !!rawSelectedFlowId || subTab !== 'productFlow'
  const reportUrlReady =
    !urlTarget.reportSprintId || timelineSprints.isSuccess || backlog.isSuccess || !!rawReportSprintId || subTab !== 'reports'
  const nextUrlSearch = buildProjectUrlSearch({
    view: subTab,
    epicRef:
      subTab === 'specs' && epicViewMode === 'detail' && activeEpic ? (activeEpic.featureCode ?? activeEpic.key ?? activeEpic.id) : null,
    epicTab: epicDetailTab,
    epicRail: epicRailTab,
    flowId: subTab === 'productFlow' && selectedFlowId ? selectedFlowId : null,
    reportTab: effectiveReportTab,
    reportSprintId: subTab === 'reports' && effectiveReportTab === 'burndown' && reportSprintId ? reportSprintId : null,
    releaseId: subTab === 'releases' && selectedReleaseId ? selectedReleaseId : null,
    projectId: rawSelectedProjectId || null,
    issueId: selectedIssueId,
  })
  useSyncUrlSearch(active && epicUrlReady && flowUrlReady && reportUrlReady, nextUrlSearch, setAppliedLocation)

  const burndownQuery = useQuery({
    queryKey: portalKeys.sprintBurndown(workspaceId, projectId, reportSprintId),
    queryFn: () => projectService.sprintBurndown(workspaceId, projectId, reportSprintId),
    enabled: projectEnabled && subTab === 'reports' && effectiveReportTab === 'burndown' && !!reportSprintId,
    staleTime: 15000,
  })

  const sprintReportQuery = useQuery({
    queryKey: portalKeys.sprintReport(workspaceId, projectId, reportSprintId),
    queryFn: () => projectService.sprintReport(workspaceId, projectId, reportSprintId),
    enabled: projectEnabled && subTab === 'reports' && effectiveReportTab === 'burndown' && !!reportSprintId,
    staleTime: 15000,
  })

  // Changing a report window keeps the last chart on screen until the new one lands, but never across projects.
  const keepWithinProject = <T>(previous: T | undefined, previousQuery?: { queryKey: readonly unknown[] }) =>
    previousQuery?.queryKey[3] === projectId ? previous : undefined

  const velocityQuery = useQuery({
    queryKey: portalKeys.velocityReport(workspaceId, projectId, velocityLimit),
    queryFn: () => projectService.velocity(workspaceId, projectId, velocityLimit),
    enabled: projectEnabled && subTab === 'reports' && effectiveReportTab === 'velocity',
    staleTime: 30000,
    placeholderData: keepWithinProject,
  })

  const flowMetricsQuery = useQuery({
    queryKey: portalKeys.flowMetrics(workspaceId, projectId, flowDays),
    queryFn: () => projectService.flowMetrics(workspaceId, projectId, flowDays),
    enabled: projectEnabled && subTab === 'reports' && effectiveReportTab === 'flow',
    staleTime: 15000,
    placeholderData: keepWithinProject,
  })

  const releases = useQuery({
    queryKey: portalKeys.releases(workspaceId, projectId),
    queryFn: () => projectService.releases(workspaceId, projectId),
    enabled: projectEnabled,
    staleTime: 15000,
  })
  const releaseList = releases.data ?? []
  const plannedReleaseCount = useMemo(() => releaseList.filter((rel) => rel.status === 'planned').length, [releaseList])
  const selectedRelease = useQuery({
    queryKey: portalKeys.release(workspaceId, projectId, selectedReleaseId ?? ''),
    queryFn: () => projectService.release(workspaceId, projectId, selectedReleaseId ?? ''),
    enabled: projectEnabled && subTab === 'releases' && !!selectedReleaseId,
    staleTime: 10000,
  })

  const allWorkIssues = useMemo(
    () =>
      dedupeWorkIssues([
        allIssues.data ?? [],
        backlogItems,
        sprints.flatMap((sprint) => sprint.issues),
        (epicWorkspace.tickets.data?.tickets ?? []).map((ticket) => ticket.issue),
      ]),
    [allIssues.data, backlogItems, sprints, epicWorkspace.tickets.data?.tickets],
  )

  const filteredWorkIssues = useMemo(
    () =>
      filterProjectIssues(
        allWorkIssues,
        {
          preset: issuePreset,
          type: typeFilter,
          role: roleFilter,
          epicId: epicFilter,
          priority: priorityFilter,
          status: statusFilter,
          search,
        },
        currentUserId,
      ),
    [allWorkIssues, issuePreset, typeFilter, roleFilter, epicFilter, priorityFilter, statusFilter, search, currentUserId],
  )

  const knownIssues = useMemo(() => {
    const map = new Map<string, Issue>()
    for (const issue of allWorkIssues) map.set(issue.id, issue)
    for (const issue of epicList) map.set(issue.id, issue)
    for (const issue of timelineIssues.data ?? []) map.set(issue.id, issue)
    return map
  }, [allWorkIssues, epicList, timelineIssues.data])

  const selectedIssue = selectedIssueId ? (knownIssues.get(selectedIssueId) ?? null) : null
  const selectedCommentKind: CommentTargetKind | null = selectedIssue
    ? selectedIssue.type === 'epic'
      ? 'epic'
      : selectedIssue.type === 'story'
        ? 'story'
        : 'task'
    : null

  const selectedIssueActivity = useQuery({
    queryKey: portalKeys.issueActivity(workspaceId, projectId, selectedIssue?.id ?? ''),
    queryFn: () => projectService.issueActivity(workspaceId, projectId, selectedIssue?.id ?? ''),
    enabled: projectEnabled && !!selectedIssue,
    staleTime: 15000,
  })

  const selectedIssueComments = useQuery({
    queryKey: portalKeys.issueComments(workspaceId, selectedCommentKind ?? 'task', selectedIssue?.id ?? ''),
    queryFn: () => projectService.issueComments(workspaceId, selectedCommentKind ?? 'task', selectedIssue?.id ?? ''),
    enabled: projectEnabled && !!selectedIssue && !!selectedCommentKind,
    staleTime: 10000,
  })

  const addIssueComment = useMutation({
    meta: { success: 'toast.commentPosted' },
    mutationFn: ({ targetKind, targetId, input }: { targetKind: CommentTargetKind; targetId: string; input: AddPlanningCommentInput }) =>
      projectService.addIssueComment(workspaceId, targetKind, targetId, input),
    onSuccess: (_data, variables) => {
      return client.invalidateQueries({ queryKey: portalKeys.issueComments(workspaceId, variables.targetKind, variables.targetId) })
    },
  })

  const resolveIssueComment = useMutation({
    meta: { success: 'toast.commentResolved' },
    mutationFn: ({ commentId }: { commentId: string; targetKind: CommentTargetKind; targetId: string }) =>
      projectService.resolveIssueComment(workspaceId, commentId),
    onSuccess: (_data, variables) => {
      return client.invalidateQueries({ queryKey: portalKeys.issueComments(workspaceId, variables.targetKind, variables.targetId) })
    },
  })

  const selectedTicket = useQuery({
    queryKey: portalKeys.ticket(workspaceId, projectId, selectedIssueId ?? ''),
    queryFn: () => projectService.ticket(workspaceId, projectId, selectedIssueId ?? ''),
    enabled: projectEnabled && !!selectedIssueId && selectedIssue?.isTicket === true,
    staleTime: 10000,
  })

  // What the open ticket shows around its own fields.
  const openIssueId = selectedIssue?.id ?? ''
  const parentId = selectedIssue && selectedIssue.type !== 'epic' ? selectedIssue.parentId : null
  const openEpicId = parentId && epicList.some((epic) => epic.id === parentId) ? parentId : ''

  const selectedIssueCriteria = useQuery({
    queryKey: portalKeys.issueCriteria(workspaceId, projectId, openIssueId),
    queryFn: () => projectService.issueCriteria(workspaceId, projectId, openIssueId),
    enabled: projectEnabled && !!openEpicId,
    staleTime: 15000,
  })

  const selectedIssueLinks = useQuery({
    queryKey: portalKeys.issueLinks(workspaceId, projectId, openIssueId),
    queryFn: () => projectService.issueLinks(workspaceId, projectId, openIssueId),
    enabled: projectEnabled && !!selectedIssue && selectedIssue.type !== 'epic',
    staleTime: 10000,
  })

  const selectedTicketFlows = useQuery({
    queryKey: portalKeys.ticketFlows(workspaceId, projectId, openIssueId),
    queryFn: () => projectService.ticketFlows(workspaceId, projectId, openIssueId),
    enabled: projectEnabled && selectedIssue?.type === 'task',
    staleTime: 15000,
  })

  const parentEpicDocuments = useQuery({
    queryKey: portalKeys.epicDocuments(workspaceId, projectId, openEpicId),
    queryFn: () => projectService.epicDocuments(workspaceId, projectId, openEpicId),
    enabled: projectEnabled && !!openEpicId,
    staleTime: 15000,
  })

  const parentEpicUiDesigns = useQuery({
    queryKey: portalKeys.epicUiDesigns(workspaceId, projectId, openEpicId),
    queryFn: () => projectService.epicUiDesigns(workspaceId, projectId, openEpicId),
    enabled: projectEnabled && !!openEpicId,
    staleTime: 15000,
  })

  // The server's rules for who works on an issue, so the panel only offers what it will accept.
  const isMine = !!currentUserId && selectedIssue?.assigneeId === currentUserId
  const inRole = !!selectedIssue?.role && (myDisciplines as string[]).includes(selectedIssue.role)
  const canLinkSelected =
    !isViewer &&
    !!selectedIssue &&
    selectedIssue.type !== 'epic' &&
    (isApprover ||
      isMine ||
      (selectedIssue.type === 'subtask' && inRole) ||
      (selectedIssue.type === 'bug' && selectedIssue.createdBy === currentUserId))
  const canAddSubtask =
    !isViewer && ((selectedIssue?.type === 'task' && (isApprover || isMine || inRole)) || (selectedIssue?.type === 'bug' && isTechLead))

  const addSubtask = useMutation({
    meta: { success: 'toast.issueCreated' },
    mutationFn: ({ parent, title }: { parent: Issue; title: string }) =>
      projectService.createIssue(workspaceId, projectId, { type: 'subtask', parentId: parent.id, title, role: parent.role }),
    onSuccess: invalidateProjectData,
  })

  const addIssueLink = useMutation({
    mutationFn: ({ ref, toId, kind }: { ref: string; toId: string; kind: LinkKind }) =>
      projectService.addIssueLink(workspaceId, projectId, ref, toId, kind),
    onSuccess: (_data, variables) => client.invalidateQueries({ queryKey: portalKeys.issueLinks(workspaceId, projectId, variables.ref) }),
  })

  const removeIssueLink = useMutation({
    mutationFn: ({ ref, linkId }: { ref: string; linkId: string }) => projectService.removeIssueLink(workspaceId, projectId, ref, linkId),
    onSuccess: (_data, variables) => client.invalidateQueries({ queryKey: portalKeys.issueLinks(workspaceId, projectId, variables.ref) }),
  })

  const ticketMutationDone = async (ref: string) => {
    await invalidateProjectData()
    await client.invalidateQueries({ queryKey: portalKeys.ticket(workspaceId, projectId, ref) })
    if (epicFilter !== 'all') {
      await client.invalidateQueries({ queryKey: portalKeys.epicTickets(workspaceId, projectId, epicFilter) })
    }
  }

  const saveTicketPlan = useMutation({
    meta: { success: 'toast.ticketPlanSaved' },
    mutationFn: ({ ref, plan }: { ref: string; plan: Pick<TicketDetails, 'repo' | 'codeFollow' | 'codeTouch'> }) =>
      projectService.saveTicketPlan(workspaceId, projectId, ref, plan),
    onSuccess: (_data, variables) => ticketMutationDone(variables.ref),
  })

  const createProductFlow = useMutation({
    meta: { success: 'toast.flowCreated' },
    mutationFn: (input: CreateProductFlowInput) => projectService.createProductFlow(workspaceId, projectId, input),
    onSuccess: async (created) => {
      setSelectedFlowId(created.id)
      await client.invalidateQueries({ queryKey: portalKeys.productFlows(workspaceId, projectId) })
      client.setQueryData(portalKeys.productFlow(workspaceId, projectId, created.id), created)
    },
  })

  const updateProductFlow = useMutation({
    mutationFn: ({ flowId, input }: { flowId: string; input: UpdateProductFlowInput }) =>
      projectService.updateProductFlow(workspaceId, projectId, flowId, input),
    onSuccess: async (updated) => {
      client.setQueryData(portalKeys.productFlow(workspaceId, projectId, updated.id), updated)
      await client.invalidateQueries({ queryKey: portalKeys.productFlows(workspaceId, projectId) })
    },
  })

  const deleteProductFlow = useMutation({
    meta: { success: 'toast.flowDeleted' },
    mutationFn: (flowId: string) => projectService.deleteProductFlow(workspaceId, projectId, flowId),
    onSuccess: async (_data, flowId) => {
      if (selectedFlowId === flowId) setSelectedFlowId('')
      await client.invalidateQueries({ queryKey: portalKeys.productFlows(workspaceId, projectId) })
    },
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
      if (selectedReleaseId === releaseId) setSelectedReleaseId(null)
      await Promise.all([client.invalidateQueries({ queryKey: portalKeys.releases(workspaceId, projectId) }), invalidateProjectData()])
    },
  })

  const openCreateIssue = (arg?: IssueType | OpenCreateIssueOptions) => {
    createdBeforeFailure.current = null
    createIssue.reset()
    if (arg === undefined) {
      setCreateIssueDefaultType('task')
      setCreateIssueDefaults(null)
    } else if (typeof arg === 'string') {
      setCreateIssueDefaultType(arg)
      setCreateIssueDefaults(null)
    } else {
      setCreateIssueDefaultType(arg.type ?? 'task')
      setCreateIssueDefaults(arg)
    }
    setCreateIssueOpen(true)
  }

  const openProductFlow = (options?: { flowId?: string; epicId?: string }) => {
    setFlowBreadcrumbs([])
    if (options?.flowId) setSelectedFlowId(options.flowId)
    setFlowHighlightEpicId(options?.epicId ?? 'all')
    setSubTab('productFlow')
  }

  const selectProductFlow = (flowId: string) => {
    setFlowBreadcrumbs([])
    setSelectedFlowId(flowId)
  }

  const jumpToProductFlow = (targetFlowId: string) => {
    const current = productFlowList.find((item) => item.id === selectedFlowId)
    if (current && current.id !== targetFlowId) {
      setFlowBreadcrumbs((prev) => [...prev.slice(-4), { id: current.id, name: current.name }])
    }
    setSelectedFlowId(targetFlowId)
  }

  const popFlowBreadcrumb = (index: number) => {
    const target = flowBreadcrumbs[index]
    if (!target) return
    setFlowBreadcrumbs((prev) => prev.slice(0, index))
    setSelectedFlowId(target.id)
  }

  const openEpicWorkspace = (epicId: string, tab?: EpicDetailTab) => {
    setSelectedEpicId(epicId)
    setEpicDetailTab(tab ?? 'spec')
    setEpicViewMode('detail')
    setSubTab('specs')
  }

  const openEpicOnBoard = (epicId: string) => {
    setEpicFilter(epicId)
    setSubTab('board')
  }

  const matchesFilter = (issue: Issue) =>
    filterProjectIssues(
      [issue],
      {
        type: typeFilter,
        role: roleFilter,
        epicId: epicFilter,
        priority: priorityFilter,
        status: statusFilter,
        search,
      },
      currentUserId,
    ).length > 0

  return {
    workspaceId,
    currentUserId,
    canEdit,
    selectedIssueCriteria,
    selectedIssueLinks,
    selectedTicketFlows,
    parentEpicDocuments,
    parentEpicUiDesigns,
    canLinkSelected,
    canAddSubtask,
    addSubtask,
    addIssueLink,
    removeIssueLink,
    isOwner,
    isPm,
    isTechLead,
    rules,
    isUiUx,
    isQa,
    isApprover,
    projects,
    projectList,
    activeProject,
    selectedProjectId,
    setSelectedProjectId,
    subTab,
    setSubTab,
    selectedEpicId,
    setSelectedEpicId,
    epicViewMode,
    setEpicViewMode,
    epicDetailTab,
    setEpicDetailTab,
    epicRailTab,
    setEpicRailTab,
    epicDocumentsByEpicId,
    openEpicWorkspace,
    selectedFlowId,
    setSelectedFlowId,
    selectProductFlow,
    flowBreadcrumbs,
    jumpToProductFlow,
    popFlowBreadcrumb,
    flowHighlightEpicId,
    setFlowHighlightEpicId,
    openProductFlow,
    openEpicOnBoard,
    productFlows,
    productFlowList,
    selectedProductFlow,
    createProductFlow,
    updateProductFlow,
    deleteProductFlow,
    issuePreset,
    setIssuePreset,
    viewMode,
    setViewMode,
    boardViewMode,
    setBoardViewMode,
    groupBy,
    setGroupBy,
    search,
    setSearch,
    typeFilter,
    setTypeFilter,
    roleFilter,
    setRoleFilter,
    epicFilter,
    setEpicFilter,
    priorityFilter,
    setPriorityFilter,
    statusFilter,
    setStatusFilter,
    matchesFilter,
    backlog,
    sprints,
    activeSprint,
    plannedSprints,
    backlogItems,
    epics,
    epicList,
    allIssues,
    allWorkIssues,
    filteredWorkIssues,
    projectMembers,
    wipLimits,
    boardEpicTickets,
    epicWorkspace,
    timelineIssues,
    timelineSprints,
    timelineScale,
    setTimelineScale,
    timelineAnchor,
    setTimelineAnchor,
    timelineRangeStart,
    shiftTimeline,
    timelineFilters,
    updateTimelineFilter,
    resetTimelineFilters: () => setTimelineFilters(ALL_FILTERS),
    reportTab: effectiveReportTab,
    setReportTab,
    reportSprintId,
    setReportSprintId,
    velocityLimit,
    setVelocityLimit,
    flowDays,
    setFlowDays,
    reportSprints,
    burndownQuery,
    sprintReportQuery,
    velocityQuery,
    flowMetricsQuery,
    releases,
    releaseList,
    plannedReleaseCount,
    selectedReleaseId,
    setSelectedReleaseId,
    selectedRelease,
    createRelease,
    updateRelease,
    assignReleaseIssues,
    publishRelease,
    reopenRelease,
    archiveRelease,
    generateReleaseNotes,
    deleteRelease,
    selectedIssueId,
    setSelectedIssueId,
    selectedIssue,
    selectedCommentKind,
    selectedIssueComments,
    selectedIssueActivity,
    addIssueComment,
    resolveIssueComment,
    selectedTicket,
    checklist,
    commandBarOpen,
    setCommandBarOpen,
    createIssueOpen,
    setCreateIssueOpen,
    createIssueDefaultType,
    createIssueDefaults,
    openCreateIssue,
    createSprintOpen,
    setCreateSprintOpen,
    closingSprintId,
    setClosingSprintId,
    editingTicketRef,
    setEditingTicketRef,
    createIssue,
    updateIssue,
    publishIssue,
    createSprint,
    startSprint,
    closeSprint,
    addSprintItem,
    removeSprintItem,
    moveIssueToSprint,
    updateSettings,
    assignProjectMember,
    setWipLimit,
    saveTicketPlan,
    addChecklistItem,
    toggleChecklistItem,
    deleteChecklistItem,
  }
}

export type ProjectsViewModel = ReturnType<typeof useProjectsViewModel>
