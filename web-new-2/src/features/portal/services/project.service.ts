import { data, request as send } from '@/lib/api'
import type {
  AcceptanceCriterion,
  AddPlanningCommentInput,
  AssignReleaseIssuesInput,
  BacklogData,
  ChecklistItem,
  CommentTargetKind,
  CreateIssueInput,
  CreateProductFlowInput,
  CreateReleaseInput,
  CreateSprintInput,
  CriterionInput,
  DesignMappingEntry,
  EpicAcceptanceCriteria,
  EpicDocument,
  EpicDocumentKind,
  EpicDocuments,
  EpicTickets,
  EpicUiDesigns,
  Issue,
  IssueActivityEvent,
  IssueAttachment,
  IssueAttachmentsResponse,
  IssueLink,
  IssueType,
  KanbanFlowMetrics,
  LinkKind,
  Page,
  PlanningComment,
  PresignAttachmentResponse,
  ProductFlow,
  ProductFlowSummary,
  Project,
  ProjectDiscipline,
  ProjectMember,
  ProjectMode,
  ProjectRelease,
  ProjectReleaseSummary,
  PublishReleaseInput,
  Sprint,
  SprintBurndown,
  SprintReport,
  Ticket,
  TicketDetails,
  TicketFlow,
  TicketRole,
  UpdateIssueInput,
  UpdateProductFlowInput,
  UpdateReleaseInput,
  VelocityReport,
  WipLimit,
} from '../models/portal.model'
import { trackLocalPlanningWrite } from '../utils/realtime-events.utils'

// Every write here goes to /api/workspaces/<id>/..., and is marked as this tab's own while it runs.
function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  if (method === 'GET') return send<T>(path, method, body)
  const workspaceId = decodeURIComponent(path.split('/')[3] ?? '')
  return trackLocalPlanningWrite(workspaceId, () => send<T>(path, method, body))
}

function projectBase(workspaceId: string, projectId: string) {
  return `/api/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}`
}

export const projectService = {
  projects: async (workspaceId: string) =>
    data<{ projects: Project[] }>(await request(`/api/workspaces/${encodeURIComponent(workspaceId)}/projects`)).projects,

  updateSettings: async (workspaceId: string, projectId: string, patch: { key?: string; mode?: ProjectMode; productGoal?: string }) =>
    data<{ project: Project }>(await request(projectBase(workspaceId, projectId), 'PATCH', patch)).project,

  backlog: async (workspaceId: string, projectId: string, cursor?: string | null) => {
    // Closed sprints are sent too, so the backlog can show them when the archive is opened.
    const query = `?archived=1${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    const result = await request<{ data?: BacklogData } & BacklogData>(`${projectBase(workspaceId, projectId)}/backlog${query}`)
    return data<BacklogData>(result)
  },

  issues: async (
    workspaceId: string,
    projectId: string,
    filters: { type?: IssueType; sprint?: string; epic?: string; q?: string } = {},
    cursor?: string | null,
  ): Promise<Page<Issue>> => {
    const params = new URLSearchParams()
    if (filters.type) params.set('type', filters.type)
    if (filters.sprint) params.set('sprint', filters.sprint)
    if (filters.epic) params.set('epic', filters.epic)
    if (filters.q) params.set('q', filters.q)
    if (cursor) params.set('cursor', cursor)
    const qs = params.toString()
    const result = await request<{
      data?: { issues: Issue[] }
      meta?: { nextCursor?: string }
    }>(`${projectBase(workspaceId, projectId)}/issues${qs ? `?${qs}` : ''}`)
    const payload = data<{ issues: Issue[] }>(result)
    return { items: payload.issues ?? [], nextCursor: result.meta?.nextCursor ?? null }
  },

  // Every issue of the project, page by page. The timeline needs them all. maxPages keeps a huge project from looping on.
  allIssues: async (workspaceId: string, projectId: string, maxPages = 20): Promise<Issue[]> => {
    const items: Issue[] = []
    let cursor: string | null = null
    for (let page = 0; page < maxPages; page++) {
      const result: Page<Issue> = await projectService.issues(workspaceId, projectId, {}, cursor)
      items.push(...result.items)
      cursor = result.nextCursor
      if (!cursor) break
    }
    return items
  },

  issue: async (workspaceId: string, projectId: string, ref: string) =>
    data<{ issue: Issue }>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}`)).issue,

  createIssue: async (workspaceId: string, projectId: string, input: CreateIssueInput) =>
    data<{ issue: Issue }>(await request(`${projectBase(workspaceId, projectId)}/issues`, 'POST', input)).issue,

  updateIssue: async (workspaceId: string, projectId: string, ref: string, patch: UpdateIssueInput) =>
    data<{ issue: Issue }>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}`, 'PATCH', patch)).issue,

  publishIssue: async (workspaceId: string, projectId: string, ref: string) =>
    data<{ issue: Issue }>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/publish`, 'POST')).issue,

  checklist: async (workspaceId: string, projectId: string, ref: string) =>
    data<{ items: ChecklistItem[] }>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/checklist`))
      .items,

  addChecklistItem: async (workspaceId: string, projectId: string, ref: string, title: string) =>
    data<{ item: ChecklistItem }>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/checklist`, 'POST', { title }),
    ).item,

  toggleChecklistItem: async (workspaceId: string, projectId: string, ref: string, itemId: string, done: boolean) =>
    data<{ item: ChecklistItem }>(
      await request(
        `${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/checklist/${encodeURIComponent(itemId)}`,
        'PATCH',
        { done },
      ),
    ).item,

  deleteChecklistItem: (workspaceId: string, projectId: string, ref: string, itemId: string) =>
    request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/checklist/${encodeURIComponent(itemId)}`, 'DELETE'),

  sprints: async (workspaceId: string, projectId: string) =>
    data<{ sprints: Sprint[] }>(await request(`${projectBase(workspaceId, projectId)}/sprints`)).sprints,

  createSprint: async (workspaceId: string, projectId: string, input: CreateSprintInput) =>
    data<{ sprint: Sprint }>(await request(`${projectBase(workspaceId, projectId)}/sprints`, 'POST', input)).sprint,

  startSprint: async (workspaceId: string, projectId: string, sprintId: string) =>
    data<{ sprint: Sprint }>(await request(`${projectBase(workspaceId, projectId)}/sprints/${encodeURIComponent(sprintId)}/start`, 'POST'))
      .sprint,

  closeSprint: async (workspaceId: string, projectId: string, sprintId: string, carryTo: string) =>
    data<{ sprint: Sprint }>(
      await request(`${projectBase(workspaceId, projectId)}/sprints/${encodeURIComponent(sprintId)}/close`, 'POST', { carryTo }),
    ).sprint,

  addSprintItem: async (workspaceId: string, projectId: string, sprintId: string, issueId: string) =>
    data<{ sprints: Sprint[] }>(
      await request(`${projectBase(workspaceId, projectId)}/sprints/${encodeURIComponent(sprintId)}/items`, 'POST', { issueId }),
    ).sprints,

  removeSprintItem: (workspaceId: string, projectId: string, sprintId: string, issueRef: string) =>
    request(
      `${projectBase(workspaceId, projectId)}/sprints/${encodeURIComponent(sprintId)}/items/${encodeURIComponent(issueRef)}`,
      'DELETE',
    ),

  epicDocuments: async (workspaceId: string, projectId: string, epicRef: string) =>
    data<EpicDocuments>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/documents`)),

  createEpicDocument: async (
    workspaceId: string,
    projectId: string,
    epicRef: string,
    input: { kind: EpicDocumentKind; title?: string; sections: Record<string, string> },
  ) =>
    data<{ document: EpicDocument }>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/documents`, 'POST', input),
    ).document,

  reviseEpicDocument: async (
    workspaceId: string,
    projectId: string,
    epicRef: string,
    documentId: string,
    input: { expectedVersion: number; title?: string; sections: Record<string, string> },
  ) =>
    data<{ document: EpicDocument }>(
      await request(
        `${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/documents/${encodeURIComponent(documentId)}`,
        'PATCH',
        input,
      ),
    ).document,

  approveEpicDocument: async (workspaceId: string, projectId: string, epicRef: string, documentId: string) =>
    data<{ document: EpicDocument }>(
      await request(
        `${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/documents/${encodeURIComponent(documentId)}/approve`,
        'POST',
      ),
    ).document,

  discardEpicDocument: async (workspaceId: string, projectId: string, epicRef: string, documentId: string) =>
    data<{ document: EpicDocument }>(
      await request(
        `${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/documents/${encodeURIComponent(documentId)}/discard`,
        'POST',
      ),
    ).document,

  epicCriteria: async (workspaceId: string, projectId: string, epicRef: string) =>
    data<EpicAcceptanceCriteria>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/acceptance-criteria`),
    ),

  addEpicCriterion: async (workspaceId: string, projectId: string, epicRef: string, input: CriterionInput) =>
    data<{ criterion: AcceptanceCriterion }>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/acceptance-criteria`, 'POST', input),
    ).criterion,

  updateEpicCriterion: async (workspaceId: string, projectId: string, epicRef: string, number: number, input: CriterionInput) =>
    data<{ criterion: AcceptanceCriterion }>(
      await request(
        `${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/acceptance-criteria/${number}`,
        'PATCH',
        input,
      ),
    ).criterion,

  strikeEpicCriterion: async (workspaceId: string, projectId: string, epicRef: string, number: number, reason: string) =>
    data<{ criterion: AcceptanceCriterion }>(
      await request(
        `${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/acceptance-criteria/${number}/strike`,
        'POST',
        { reason },
      ),
    ).criterion,

  mapEpicCriterion: async (workspaceId: string, projectId: string, epicRef: string, number: number, entries: DesignMappingEntry[]) =>
    data<{ criterion: AcceptanceCriterion }>(
      await request(
        `${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/acceptance-criteria/${number}/design-mapping`,
        'PUT',
        { entries },
      ),
    ).criterion,

  epicTickets: async (workspaceId: string, projectId: string, epicRef: string) =>
    data<EpicTickets>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/tickets`)),

  ticket: async (workspaceId: string, projectId: string, ref: string) =>
    data<{ ticket: Ticket }>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/ticket`)).ticket,

  saveTicket: async (workspaceId: string, projectId: string, ref: string, input: Partial<TicketDetails> & { role?: TicketRole }) =>
    data<{ ticket: Ticket }>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/ticket`, 'PUT', input))
      .ticket,

  setIssueCriteria: async (workspaceId: string, projectId: string, ref: string, numbers: number[]) =>
    data<{ criteria: AcceptanceCriterion[] }>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/delivers`, 'PUT', { numbers }),
    ).criteria,

  issueCriteria: async (workspaceId: string, projectId: string, ref: string) =>
    data<{ criteria: AcceptanceCriterion[] }>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/delivers`),
    ).criteria,

  issueLinks: async (workspaceId: string, projectId: string, ref: string) =>
    data<{ links: IssueLink[] }>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/links`)).links,

  addIssueLink: (workspaceId: string, projectId: string, ref: string, toId: string, kind: LinkKind) =>
    request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/links`, 'POST', { toId, kind }),

  removeIssueLink: (workspaceId: string, projectId: string, ref: string, linkId: string) =>
    request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/links/${encodeURIComponent(linkId)}`, 'DELETE'),

  issueAttachments: async (workspaceId: string, projectId: string, ref: string) =>
    data<IssueAttachmentsResponse>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/attachments`)),

  presignAttachment: async (
    workspaceId: string,
    projectId: string,
    ref: string,
    input: { fileName: string; contentType?: string; sizeBytes: number },
  ) =>
    data<PresignAttachmentResponse>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/attachments/presign`, 'POST', input),
    ),

  uploadAttachmentFile: async (uploadUrl: string, file: File, headers: Record<string, string>) => {
    const response = await fetch(uploadUrl, { method: 'PUT', headers, body: file })
    if (!response.ok) throw new Error(`Upload failed (${response.status})`)
  },

  completeAttachment: async (workspaceId: string, projectId: string, ref: string, attachmentId: string) =>
    data<{ attachment: IssueAttachment }>(
      await request(
        `${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/attachments/${encodeURIComponent(attachmentId)}/complete`,
        'POST',
      ),
    ).attachment,

  deleteAttachment: (workspaceId: string, projectId: string, ref: string, attachmentId: string) =>
    request(
      `${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/attachments/${encodeURIComponent(attachmentId)}`,
      'DELETE',
    ),

  ticketFlows: async (workspaceId: string, projectId: string, ref: string) =>
    data<{ flows: TicketFlow[] }>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/flows`)).flows,

  setTicketDependencies: async (workspaceId: string, projectId: string, ref: string, refs: string[]) =>
    data<{ dependsOn: string[] }>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/dependencies`, 'PUT', { refs }),
    ).dependsOn,

  saveTicketPlan: async (
    workspaceId: string,
    projectId: string,
    ref: string,
    input: Pick<TicketDetails, 'repo' | 'codeFollow' | 'codeTouch'>,
  ) =>
    data<{ ticket: Ticket }>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/ticket-plan`, 'PUT', input),
    ).ticket,

  epicUiDesigns: async (workspaceId: string, projectId: string, epicRef: string) =>
    data<EpicUiDesigns>(await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/ui-designs`)),

  attachEpicUiDesign: async (
    workspaceId: string,
    projectId: string,
    epicRef: string,
    input: { title: string; url: string; note?: string },
  ) =>
    data<EpicUiDesigns>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/ui-designs`, 'POST', input),
    ),

  approveEpicUiDesign: async (workspaceId: string, projectId: string, epicRef: string) =>
    data<EpicUiDesigns>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(epicRef)}/ui-designs/approval`, 'POST'),
    ),

  projectMembers: async (workspaceId: string, projectId: string) =>
    data<{ members: ProjectMember[] }>(await request(`${projectBase(workspaceId, projectId)}/members`)).members,

  assignProjectMember: async (workspaceId: string, projectId: string, userId: string, disciplines: ProjectDiscipline[]) =>
    data<{ member: ProjectMember }>(await request(`${projectBase(workspaceId, projectId)}/members`, 'POST', { userId, disciplines }))
      .member,

  wipLimits: async (workspaceId: string, projectId: string) =>
    data<{ limits: WipLimit[] }>(await request(`${projectBase(workspaceId, projectId)}/wip-limits`)).limits,

  setWipLimit: async (workspaceId: string, projectId: string, status: string, limit: number | null) =>
    data<{ limits: WipLimit[] }>(
      await request(`${projectBase(workspaceId, projectId)}/wip-limits/${encodeURIComponent(status)}`, 'PUT', { limit }),
    ).limits,

  productFlows: async (workspaceId: string, projectId: string) =>
    data<{ flows: ProductFlowSummary[] }>(await request(`${projectBase(workspaceId, projectId)}/product-flows`)).flows,

  productFlow: async (workspaceId: string, projectId: string, flowId: string) =>
    data<{ flow: ProductFlow }>(await request(`${projectBase(workspaceId, projectId)}/product-flows/${encodeURIComponent(flowId)}`)).flow,

  createProductFlow: async (workspaceId: string, projectId: string, input: CreateProductFlowInput) =>
    data<{ flow: ProductFlow }>(await request(`${projectBase(workspaceId, projectId)}/product-flows`, 'POST', input)).flow,

  updateProductFlow: async (workspaceId: string, projectId: string, flowId: string, input: UpdateProductFlowInput) =>
    data<{ flow: ProductFlow }>(
      await request(`${projectBase(workspaceId, projectId)}/product-flows/${encodeURIComponent(flowId)}`, 'PATCH', input),
    ).flow,

  deleteProductFlow: (workspaceId: string, projectId: string, flowId: string) =>
    request(`${projectBase(workspaceId, projectId)}/product-flows/${encodeURIComponent(flowId)}`, 'DELETE'),

  issueActivity: async (workspaceId: string, projectId: string, ref: string) =>
    data<{ events: IssueActivityEvent[] }>(
      await request(`${projectBase(workspaceId, projectId)}/issues/${encodeURIComponent(ref)}/activity`),
    ).events,

  issueComments: async (workspaceId: string, targetKind: CommentTargetKind, targetId: string) =>
    data<{ comments: PlanningComment[] }>(
      await request(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/planning/${encodeURIComponent(targetKind)}/${encodeURIComponent(targetId)}/comments`,
      ),
    ).comments,

  addIssueComment: async (workspaceId: string, targetKind: CommentTargetKind, targetId: string, input: AddPlanningCommentInput) =>
    data<{ comment: PlanningComment }>(
      await request(
        `/api/workspaces/${encodeURIComponent(workspaceId)}/planning/${encodeURIComponent(targetKind)}/${encodeURIComponent(targetId)}/comments`,
        'POST',
        input,
      ),
    ).comment,

  resolveIssueComment: (workspaceId: string, commentId: string) =>
    request(`/api/workspaces/${encodeURIComponent(workspaceId)}/planning/comments/${encodeURIComponent(commentId)}/resolve`, 'POST'),

  sprintBurndown: async (workspaceId: string, projectId: string, sprintId: string) =>
    data<SprintBurndown>(await request(`${projectBase(workspaceId, projectId)}/sprints/${encodeURIComponent(sprintId)}/burndown`)),

  sprintReport: async (workspaceId: string, projectId: string, sprintId: string) =>
    data<SprintReport>(await request(`${projectBase(workspaceId, projectId)}/sprints/${encodeURIComponent(sprintId)}/report`)),

  velocity: async (workspaceId: string, projectId: string, limit = 6) =>
    data<VelocityReport>(
      await request(`${projectBase(workspaceId, projectId)}/reports/velocity?limit=${encodeURIComponent(String(limit))}`),
    ),

  flowMetrics: async (workspaceId: string, projectId: string, days = 30) =>
    data<KanbanFlowMetrics>(await request(`${projectBase(workspaceId, projectId)}/flow?days=${encodeURIComponent(String(days))}`)),

  releases: async (workspaceId: string, projectId: string) =>
    data<{ releases: ProjectReleaseSummary[] }>(await request(`${projectBase(workspaceId, projectId)}/releases`)).releases,

  release: async (workspaceId: string, projectId: string, releaseId: string) =>
    data<{ release: ProjectRelease }>(await request(`${projectBase(workspaceId, projectId)}/releases/${encodeURIComponent(releaseId)}`))
      .release,

  createRelease: async (workspaceId: string, projectId: string, input: CreateReleaseInput) =>
    data<{ release: ProjectRelease }>(await request(`${projectBase(workspaceId, projectId)}/releases`, 'POST', input)).release,

  updateRelease: async (workspaceId: string, projectId: string, releaseId: string, input: UpdateReleaseInput) =>
    data<{ release: ProjectRelease }>(
      await request(`${projectBase(workspaceId, projectId)}/releases/${encodeURIComponent(releaseId)}`, 'PATCH', input),
    ).release,

  assignReleaseIssues: async (workspaceId: string, projectId: string, releaseId: string, input: AssignReleaseIssuesInput) =>
    data<{ release: ProjectRelease }>(
      await request(`${projectBase(workspaceId, projectId)}/releases/${encodeURIComponent(releaseId)}/issues`, 'POST', input),
    ).release,

  publishRelease: async (workspaceId: string, projectId: string, releaseId: string, input: PublishReleaseInput = {}) =>
    data<{ release: ProjectRelease }>(
      await request(`${projectBase(workspaceId, projectId)}/releases/${encodeURIComponent(releaseId)}/publish`, 'POST', input),
    ).release,

  reopenRelease: async (workspaceId: string, projectId: string, releaseId: string) =>
    data<{ release: ProjectRelease }>(
      await request(`${projectBase(workspaceId, projectId)}/releases/${encodeURIComponent(releaseId)}/reopen`, 'POST'),
    ).release,

  archiveRelease: async (workspaceId: string, projectId: string, releaseId: string) =>
    data<{ release: ProjectRelease }>(
      await request(`${projectBase(workspaceId, projectId)}/releases/${encodeURIComponent(releaseId)}/archive`, 'POST'),
    ).release,

  generateReleaseNotes: async (workspaceId: string, projectId: string, releaseId: string) =>
    data<{ release: ProjectRelease }>(
      await request(`${projectBase(workspaceId, projectId)}/releases/${encodeURIComponent(releaseId)}/generate-notes`, 'POST'),
    ).release,

  deleteRelease: (workspaceId: string, projectId: string, releaseId: string) =>
    request(`${projectBase(workspaceId, projectId)}/releases/${encodeURIComponent(releaseId)}`, 'DELETE'),
}
