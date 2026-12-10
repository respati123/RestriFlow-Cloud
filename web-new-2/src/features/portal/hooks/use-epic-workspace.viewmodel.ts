import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CriterionInput, DesignMappingEntry, EpicDocumentKind, TicketDetails, TicketRole } from '../models/portal.model'
import { projectService } from '../services/project.service'
import { portalKeys } from './portal.keys'

export function useEpicWorkspaceViewModel(input: { workspaceId: string; projectId: string; epicId: string; enabled: boolean }) {
  const client = useQueryClient()
  const { workspaceId, projectId, epicId, enabled } = input
  const active = enabled && !!workspaceId && !!projectId && !!epicId

  const documents = useQuery({
    queryKey: portalKeys.epicDocuments(workspaceId, projectId, epicId),
    queryFn: () => projectService.epicDocuments(workspaceId, projectId, epicId),
    enabled: active,
    staleTime: 15000,
  })

  const criteria = useQuery({
    queryKey: portalKeys.epicCriteria(workspaceId, projectId, epicId),
    queryFn: () => projectService.epicCriteria(workspaceId, projectId, epicId),
    enabled: active,
    staleTime: 15000,
  })

  const tickets = useQuery({
    queryKey: portalKeys.epicTickets(workspaceId, projectId, epicId),
    queryFn: () => projectService.epicTickets(workspaceId, projectId, epicId),
    enabled: active,
    staleTime: 15000,
  })

  const uiDesigns = useQuery({
    queryKey: portalKeys.epicUiDesigns(workspaceId, projectId, epicId),
    queryFn: () => projectService.epicUiDesigns(workspaceId, projectId, epicId),
    enabled: active,
    staleTime: 15000,
  })

  const comments = useQuery({
    queryKey: portalKeys.issueComments(workspaceId, 'epic', epicId),
    queryFn: () => projectService.issueComments(workspaceId, 'epic', epicId),
    enabled: active,
    staleTime: 10000,
  })

  const invalidateEpic = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: portalKeys.epicDocuments(workspaceId, projectId, epicId) }),
      client.invalidateQueries({ queryKey: portalKeys.epicCriteria(workspaceId, projectId, epicId) }),
      client.invalidateQueries({ queryKey: portalKeys.epicTickets(workspaceId, projectId, epicId) }),
      client.invalidateQueries({ queryKey: portalKeys.epicUiDesigns(workspaceId, projectId, epicId) }),
      client.invalidateQueries({ queryKey: portalKeys.projectBacklog(workspaceId, projectId) }),
      client.invalidateQueries({ queryKey: portalKeys.projectIssues(workspaceId, projectId, 'all') }),
      client.invalidateQueries({ queryKey: portalKeys.projectEpics(workspaceId, projectId) }),
    ])
  }

  const createDocument = useMutation({
    meta: { success: 'toast.documentCreated' },
    mutationFn: (payload: { kind: EpicDocumentKind; title?: string; sections: Record<string, string> }) =>
      projectService.createEpicDocument(workspaceId, projectId, epicId, payload),
    onSuccess: invalidateEpic,
  })

  const reviseDocument = useMutation({
    meta: { success: 'toast.documentSaved' },
    mutationFn: ({
      documentId,
      expectedVersion,
      title,
      sections,
    }: {
      documentId: string
      expectedVersion: number
      title?: string
      sections: Record<string, string>
    }) => projectService.reviseEpicDocument(workspaceId, projectId, epicId, documentId, { expectedVersion, title, sections }),
    onSuccess: invalidateEpic,
  })

  const approveDocument = useMutation({
    meta: { success: 'toast.documentApproved' },
    mutationFn: (documentId: string) => projectService.approveEpicDocument(workspaceId, projectId, epicId, documentId),
    onSuccess: invalidateEpic,
  })

  const discardDocument = useMutation({
    meta: { success: 'toast.documentDiscarded' },
    mutationFn: (documentId: string) => projectService.discardEpicDocument(workspaceId, projectId, epicId, documentId),
    onSuccess: invalidateEpic,
  })

  const addCriterion = useMutation({
    meta: { success: 'toast.criterionAdded' },
    mutationFn: (payload: CriterionInput) => projectService.addEpicCriterion(workspaceId, projectId, epicId, payload),
    onSuccess: invalidateEpic,
  })

  const updateCriterion = useMutation({
    meta: { success: 'toast.criterionSaved' },
    mutationFn: ({ number, payload }: { number: number; payload: CriterionInput }) =>
      projectService.updateEpicCriterion(workspaceId, projectId, epicId, number, payload),
    onSuccess: invalidateEpic,
  })

  const strikeCriterion = useMutation({
    meta: { success: 'toast.criterionStruck' },
    mutationFn: ({ number, reason }: { number: number; reason: string }) =>
      projectService.strikeEpicCriterion(workspaceId, projectId, epicId, number, reason),
    onSuccess: invalidateEpic,
  })

  const mapCriterion = useMutation({
    meta: { success: 'toast.criterionMapped' },
    mutationFn: ({ number, entries }: { number: number; entries: DesignMappingEntry[] }) =>
      projectService.mapEpicCriterion(workspaceId, projectId, epicId, number, entries),
    onSuccess: invalidateEpic,
  })

  const saveTicket = useMutation({
    meta: { success: 'toast.ticketSaved' },
    mutationFn: async (payload: {
      ref: string
      ticketPatch: Partial<TicketDetails> & { role?: TicketRole }
      criteriaNumbers?: number[]
      dependencyRefs?: string[]
    }) => {
      const saved = await projectService.saveTicket(workspaceId, projectId, payload.ref, payload.ticketPatch)
      if (payload.criteriaNumbers !== undefined) {
        await projectService.setIssueCriteria(workspaceId, projectId, payload.ref, payload.criteriaNumbers)
      }
      if (payload.dependencyRefs !== undefined) {
        await projectService.setTicketDependencies(workspaceId, projectId, payload.ref, payload.dependencyRefs)
      }
      return saved
    },
    onSuccess: async (_data, variables) => {
      await invalidateEpic()
      await client.invalidateQueries({ queryKey: portalKeys.ticket(workspaceId, projectId, variables.ref) })
    },
  })

  const createTicketTask = useMutation({
    meta: { success: 'toast.ticketCreated' },
    mutationFn: async (payload: {
      title: string
      role: TicketRole
      assigneeId?: string | null
      priority?: 'low' | 'medium' | 'high' | 'urgent'
      size?: 'S' | 'M' | 'L' | null
    }) => {
      const created = await projectService.createIssue(workspaceId, projectId, {
        type: 'task',
        title: payload.title,
        parentId: epicId,
        assigneeId: payload.assigneeId ?? null,
        priority: payload.priority ?? 'medium',
      })
      return projectService.saveTicket(workspaceId, projectId, created.id, {
        role: payload.role,
        size: payload.size ?? null,
      })
    },
    onSuccess: invalidateEpic,
  })

  const setReadinessOverride = useMutation({
    meta: { success: 'toast.overrideSet' },
    mutationFn: ({ ref, reason }: { ref: string; reason: string }) =>
      projectService.setReadinessOverride(workspaceId, projectId, ref, reason),
    onSuccess: async (_data, variables) => {
      await invalidateEpic()
      await client.invalidateQueries({ queryKey: portalKeys.ticket(workspaceId, projectId, variables.ref) })
    },
  })

  const attachUiDesign = useMutation({
    meta: { success: 'toast.uiDesignAttached' },
    mutationFn: (payload: { title: string; url: string; note?: string }) =>
      projectService.attachEpicUiDesign(workspaceId, projectId, epicId, payload),
    onSuccess: invalidateEpic,
  })

  const approveUiDesign = useMutation({
    meta: { success: 'toast.uiDesignApproved' },
    mutationFn: () => projectService.approveEpicUiDesign(workspaceId, projectId, epicId),
    onSuccess: invalidateEpic,
  })

  const clearReadinessOverride = useMutation({
    meta: { success: 'toast.overrideCleared' },
    mutationFn: (ref: string) => projectService.clearReadinessOverride(workspaceId, projectId, ref),
    onSuccess: async (_data, ref) => {
      await invalidateEpic()
      await client.invalidateQueries({ queryKey: portalKeys.ticket(workspaceId, projectId, ref) })
    },
  })

  return {
    documents,
    criteria,
    tickets,
    uiDesigns,
    comments,
    createDocument,
    reviseDocument,
    approveDocument,
    discardDocument,
    addCriterion,
    updateCriterion,
    strikeCriterion,
    mapCriterion,
    saveTicket,
    createTicketTask,
    setReadinessOverride,
    clearReadinessOverride,
    attachUiDesign,
    approveUiDesign,
  }
}

export type EpicWorkspaceViewModel = ReturnType<typeof useEpicWorkspaceViewModel>
