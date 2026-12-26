export type WorkspaceRole = 'owner' | 'editor' | 'viewer'
export type MemberRole = Exclude<WorkspaceRole, 'owner'>
export type McpKeyStatus = 'active' | 'expired' | 'revoked'
export type McpKeyValidDays = 30 | 90 | 365 | null
export type WorkspaceSection =
  | 'overview'
  | 'collections'
  | 'history'
  | 'design-ui'
  | 'design-database'
  | 'design-docs'
  | 'projects'
  | 'team'
  | 'settings'
  | 'mcp-key'
  | 'mcp-catalog'
  | 'admin-mcp-keys'
  | 'admin-users'
  | 'admin-workspaces'
  | 'admin-skills'
  | 'skills'
  | 'knowledge'

export interface User {
  id: string
  email: string
  isAdmin?: boolean
}

export type NotificationKind =
  | 'mcp_key_ready'
  | 'comment_mention'
  | 'comment_reply'
  | 'task_comment'
  | 'task_assigned'
  | 'design_approved'
  | 'issue_assigned'
  | 'issue_updated'
  | 'spec_published'
  | 'contract_published'
  | 'contract_changed'
  | 'ticket_unassigned'
  | 'ready_for_review'
  | 'epic_ready_for_qa'
  | 'ticket_unblocked'

export interface AppNotification {
  id: string
  kind: NotificationKind
  link: string
  data: Record<string, unknown>
  readAt: string | null
  createdAt: string
}

export interface NotificationInbox {
  notifications: AppNotification[]
  unreadCount: number
}

export interface Workspace {
  id: string
  name: string
  role: WorkspaceRole
  updatedAt: string | null
  createdAt: string
}

export interface KeyValueRow {
  id: string
  name: string
  value: string
  enabled: boolean
  description?: string
}

export interface RequestBodyField {
  id: string
  name: string
  value: string
  enabled: boolean
  type: 'text' | 'file'
  fileName?: string
}

export type RequestAuth =
  | { type: 'none' }
  | { type: 'bearer'; token: string }
  | { type: 'basic'; username: string; password: string }
  | { type: 'api-key'; name: string; value: string; location: 'header' | 'query' }

export interface ResponseContent {
  id: string
  mediaType: string
  schema: string
  example: string
}

export interface ResponseExample {
  id: string
  statusCode: string
  description: string
  content: ResponseContent[]
}

export interface ApiNode {
  id: string
  name: string
  kind: 'folder' | 'request'
  children?: ApiNode[]
  method?: string
  url?: string
  body?: string
  bodyMode?: string
  bodyFields?: RequestBodyField[]
  bodyVariables?: string
  bodyMimeType?: string
  headers?: KeyValueRow[]
  params?: KeyValueRow[]
  pathParams?: KeyValueRow[]
  auth?: RequestAuth
  documentation?: string
  responses?: ResponseExample[]
  deprecated?: boolean
  deprecationReason?: string
}

export interface Snapshot extends Workspace {
  tree: ApiNode[]
  // True when an app admin who is not a member reads the workspace. Such a reader can only view it.
  adminView?: boolean
  usesBranches?: boolean
  branches?: CollectionBranch[]
}

export interface CollectionBranch {
  id: string
  collectionKey: string
  name: string
  description?: string
  headCommitId: string | null
  mergedAt?: string | null
}

export interface BranchChange {
  id: string
  name: string
  status: 'added' | 'modified' | 'deleted'
  method?: string
  folder?: string
}

export interface BranchDiff {
  branch: { id: string; collectionKey: string; name: string; description: string }
  mainHeadCommitId: string | null
  branchHeadCommitId: string | null
  changes: BranchChange[]
}

export interface Member {
  id: string
  email: string
  role: WorkspaceRole
  joinedAt: string
}

export interface MemberOption {
  id: string
  email: string
}

export interface WorkspaceInvite {
  id: string
  email: string
  role: MemberRole
  expiresAt: string
  createdAt: string
  createdByEmail: string
  createdByName: string | null
}

export interface Commit {
  id: string
  message: string
  authorEmail: string
  createdAt: string
  parentIds?: string[]
}

export interface CommitDetail extends Commit {
  authorName?: string | null
  tree: ApiNode[]
}

export interface McpKey {
  id: string
  name: string
  keySuffix: string | null
  status: McpKeyStatus
  expiresAt: string | null
  lastUsedAt: string | null
  revokedAt: string | null
  createdAt: string
}

export interface AdminMcpKey extends McpKey {
  owner: { id: string; email: string }
}

export interface McpWorkspaceAccess {
  id: string
  name: string
  roles: string[]
  tools: string[]
}

export interface McpGuide {
  roles: string[]
  version: string
  guide: string
}

export interface Page<T> {
  items: T[]
  nextCursor: string | null
}

// Admin users. Roles are role ids on accounts; the role master gives each id its name.
export interface AdminUser {
  id: string
  email: string
  name: string | null
  isAdmin: boolean
  roles: string[]
  createdAt: string
}

export interface RoleMaster {
  id: string
  name: string
}

export interface UserInvite {
  id: string
  email: string
  expiresAt: string
  createdAt: string
  createdByEmail: string
}

export interface UserInviteResult {
  id: string
  email: string
  token: string
  inviteUrl: string
  expiresInDays: number
  emailSent: boolean
}

export interface AdminWorkspace {
  id: string
  name: string
  ownerEmail: string
  memberCount: number
  createdAt: string
}

export type ProjectMode = 'scrum' | 'kanban'

export interface Project {
  id: string
  workspaceId: string
  name: string
  description: string
  key: string
  mode: ProjectMode
  productGoal: string
  createdAt: string
  taskCount: number
}

export type IssueType = 'epic' | 'story' | 'task' | 'bug' | 'subtask'
export type StoryStatus = 'draft' | 'in_design' | 'ready' | 'in_progress' | 'in_qa' | 'done'
export type WorkStatus = 'todo' | 'in_progress' | 'in_review' | 'done'
export type IssueStatus = StoryStatus | WorkStatus
export type StatusCategory = 'todo' | 'in_progress' | 'done'
export type IssuePriority = 'low' | 'medium' | 'high' | 'urgent'
export type StoryPoints = 1 | 2 | 3 | 5 | 8 | 13
export const STORY_POINTS: StoryPoints[] = [1, 2, 3, 5, 8, 13]
export type SprintStatus = 'planned' | 'active' | 'closed'

export interface Issue {
  id: string
  projectId: string
  number: number
  key: string
  type: IssueType
  parentId: string | null
  title: string
  description: string
  acceptanceCriteria: string
  status: IssueStatus | null
  points: StoryPoints | null
  priority: IssuePriority
  rank: number | null
  sprintId: string | null
  releaseId?: string | null
  releaseName?: string | null
  role: string | null
  assigneeId: string | null
  assigneeEmail: string | null
  startDate: string | null
  dueDate: string | null
  featureCode?: string | null
  ticketCode?: string | null
  size?: TicketSize | null
  isTicket?: boolean
  publishedAt: string | null
  createdBy: string
  createdAt: string
  updatedAt: string
}

export interface Sprint {
  id: string
  projectId: string
  name: string
  goal: string
  startsOn: string
  endsOn: string
  status: SprintStatus
  startedAt: string | null
  closedAt: string | null
  createdBy: string
  createdAt: string
}

export interface SprintWithIssues extends Sprint {
  issues: Issue[]
}

export interface BacklogData {
  sprints: SprintWithIssues[]
  backlog: Page<Issue>
}

export interface ChecklistItem {
  id: string
  issueId: string
  title: string
  done: boolean
  position: number
}

export interface CreateIssueInput {
  type: IssueType
  title: string
  description?: string
  acceptanceCriteria?: string
  parentId?: string | null
  points?: StoryPoints | null
  priority?: IssuePriority
  role?: string | null
  assigneeId?: string | null
  featurePrefix?: string | null
}

export interface UpdateIssueInput {
  title?: string
  description?: string
  acceptanceCriteria?: string
  status?: IssueStatus
  points?: StoryPoints | null
  priority?: IssuePriority
  parentId?: string | null
  assigneeId?: string | null
  releaseId?: string | null
  startDate?: string | null
  dueDate?: string | null
}

export interface CreateSprintInput {
  name: string
  goal?: string
  startsOn: string
  endsOn: string
}

export const EPIC_DOCUMENT_KINDS = ['spec', 'design', 'contract'] as const
export type EpicDocumentKind = (typeof EPIC_DOCUMENT_KINDS)[number]

export const EPIC_DOCUMENT_SECTIONS: Record<EpicDocumentKind, readonly string[]> = {
  spec: ['body'],
  design: [
    'summary',
    'currentState',
    'architecture',
    'options',
    'dataModel',
    'apiSurface',
    'perRepo',
    'security',
    'rollout',
    'observability',
    'risks',
    'openQuestions',
  ],
  contract: ['summary', 'endpoints', 'errors', 'breakingChanges'],
}

// The same limit as the server.
export const SPEC_MAX_LENGTH = 250_000

export const EPIC_DOCUMENT_OWNER: Record<EpicDocumentKind, 'pm' | 'tech_lead' | 'backend'> = {
  spec: 'pm',
  design: 'tech_lead',
  contract: 'backend',
}

export type EpicDocumentStatus = 'draft' | 'approved' | 'discarded'

export interface EpicDocument {
  id: string
  epicId: string
  kind: EpicDocumentKind
  title: string
  status: EpicDocumentStatus
  version: number
  sections: Record<string, string>
  sourceDocumentId: string | null
  sourceVersion: number | null
  stale: boolean
  approvedBy: string | null
  approvedAt: string | null
  createdBy: string
  updatedAt: string
}

export interface EpicDocuments {
  documents: EpicDocument[]
  blocked: Record<EpicDocumentKind, string | null>
}

export interface DesignMappingEntry {
  repo: string
  component: string
  testLevel: string
}

export interface AcceptanceCriterionCoverage {
  inDesign: boolean
  inTask: boolean
  hasTestCase: boolean
}

export interface AcceptanceCriterion {
  id: string
  number: number
  code: string
  ref: string
  flow: string
  title: string
  given: string
  when: string
  then: string[]
  status: 'active' | 'struck'
  struckReason: string | null
  struckAt: string | null
  designMapping: DesignMappingEntry[]
  coverage: AcceptanceCriterionCoverage
  issues: Array<{ id: string; key: string; type: string; title: string; flagged: boolean }>
  testCases: Array<{ id: string; code: string; title: string; kind: 'positive' | 'negative' | null; flagged: boolean }>
}

export interface EpicAcceptanceCriteria {
  criteria: AcceptanceCriterion[]
  flagged: { issues: string[]; testCases: string[] }
}

export interface CriterionInput {
  flow?: string
  title: string
  given: string
  when: string
  then: string[]
}

export const TICKET_ROLES = ['backend', 'frontend', 'mobile', 'qa', 'ui_ux'] as const
export type TicketRole = (typeof TICKET_ROLES)[number]
export type TicketSize = 'S' | 'M' | 'L'

export interface TicketCheck {
  given: string
  when: string
  then: string[]
}

export interface RequiredTest {
  case: string
  unhappy: boolean
}

export interface TicketDetails {
  repo: string
  goal: string
  scope: string
  designNotes: string
  codeFollow: string
  codeTouch: string
  ticketAcs: TicketCheck[]
  requiredTests: RequiredTest[]
  outOfScope: string
  skills: string[]
  size: TicketSize | null
  usesApi: boolean
  openQuestions: string
}

export interface ReadinessOverride {
  by: string
  at: string
  reason: string
}

export interface Readiness {
  ready: boolean
  failing: Array<{ item: number; rule: string; reason: string }>
  override: ReadinessOverride | null
  startable: boolean
  // Startable, and the engineer named the repo and code areas.
  canStart: boolean
  startMissing: Array<'repo' | 'codeFollow' | 'codeTouch'>
}

export interface EpicUiDesign {
  id: string
  title: string
  url: string
  note: string
  createdBy: string
  viaKey: string | null
}

export interface EpicUiDesigns {
  designs: EpicUiDesign[]
  approvedAt: string | null
  approvedBy: string | null
  stale: boolean
}

export interface Ticket {
  issue: Issue
  details: TicketDetails
  readiness: Readiness
}

export type LinkKind = 'blocks' | 'relates' | 'found_in'

export interface IssueLink {
  id: string
  kind: LinkKind
  // out: this issue makes the link. in: the other issue points at this one.
  direction: 'out' | 'in'
  issueId: string
  issueKey: string
  issueTitle: string
}

export interface IssueAttachment {
  id: string
  fileName: string
  contentType: string
  sizeBytes: number
  uploadedBy: string | null
  createdAt: string
  downloadUrl: string
}

export interface IssueAttachmentsResponse {
  enabled: boolean
  attachments: IssueAttachment[]
}

export interface PresignAttachmentResponse {
  attachment: { id: string; fileName: string; contentType: string; sizeBytes: number; status: 'pending' }
  uploadUrl: string
  headers: Record<string, string>
}

export interface TicketFlow {
  id: string
  name: string
  version: number
}

export interface EpicTicket extends Ticket {
  dependsOn: string[]
}

export interface MemberLoad {
  userId: string
  points: number
  count: number
}

export interface EpicTickets {
  tickets: EpicTicket[]
  load: MemberLoad[]
}

export const PROJECT_DISCIPLINES = ['pm', 'tech_lead', 'backend', 'frontend', 'mobile', 'qa', 'ui_ux', 'devops', 'other'] as const
export type ProjectDiscipline = (typeof PROJECT_DISCIPLINES)[number]

export interface ProjectMember {
  userId: string
  email: string
  disciplines: ProjectDiscipline[]
}

export interface WipLimit {
  status: string
  limit: number
}

export const PRODUCT_FLOW_DIAGRAM_KINDS = ['flowchart', 'sequence'] as const
export type ProductFlowDiagramKind = (typeof PRODUCT_FLOW_DIAGRAM_KINDS)[number]

export const PRODUCT_FLOW_NODE_KINDS = ['start', 'screen', 'decision', 'api', 'subflow', 'end'] as const
export type ProductFlowNodeKind = (typeof PRODUCT_FLOW_NODE_KINDS)[number]

export const SEQUENCE_STEP_KINDS = ['note', 'message'] as const
export type SequenceStepKind = (typeof SEQUENCE_STEP_KINDS)[number]

export const SEQUENCE_ARROW_STYLES = ['solid', 'dashed'] as const
export type SequenceArrowStyle = (typeof SEQUENCE_ARROW_STYLES)[number]

export interface ResolvedEpicLink {
  id: string
  key?: string
  featureCode?: string | null
  title?: string
  missing?: boolean
}

export interface ResolvedIssueLink {
  id: string
  key?: string
  ticketCode?: string | null
  title?: string
  status?: string | null
  missing?: boolean
}

export interface ResolvedRequestLink {
  id: string
  name?: string
  method?: string
  path?: string
  missing?: boolean
}

export interface ResolvedFlowLink {
  id: string
  name?: string
  diagramKind?: ProductFlowDiagramKind
  missing?: boolean
}

export interface ProductFlowNodeLinks {
  epic: ResolvedEpicLink | null
  issue: ResolvedIssueLink | null
  request: ResolvedRequestLink | null
  targetFlow: ResolvedFlowLink | null
}

export interface ProductFlowNode {
  id: string
  kind: ProductFlowNodeKind
  label: string
  description: string
  x: number
  y: number
  epicId: string | null
  issueId: string | null
  requestId: string | null
  targetFlowId?: string | null
  links?: ProductFlowNodeLinks
}

export interface ProductFlowEdge {
  id: string
  from: string
  to: string
  label: string
}

export interface SequenceActor {
  id: string
  name: string
}

export interface SequenceStep {
  id: string
  kind: SequenceStepKind
  label: string
  fromActorId: string
  toActorId: string
  style: SequenceArrowStyle
  epicId: string | null
  issueId: string | null
  requestId: string | null
  targetFlowId: string | null
  links?: ProductFlowNodeLinks
}

export interface SequenceData {
  actors: SequenceActor[]
  steps: SequenceStep[]
}

export interface ProductFlowSummary {
  id: string
  projectId: string
  name: string
  description: string
  diagramKind: ProductFlowDiagramKind
  nodeCount: number
  edgeCount: number
  version: number
  createdBy: string | null
  updatedBy: string | null
  createdAt: string
  updatedAt: string
}

export interface ProductFlow {
  id: string
  projectId: string
  name: string
  description: string
  diagramKind: ProductFlowDiagramKind
  nodes: ProductFlowNode[]
  edges: ProductFlowEdge[]
  sequence: SequenceData | null
  version: number
  mermaid: string
  createdBy: string | null
  updatedBy: string | null
  createdAt: string
  updatedAt: string
}

export interface CreateProductFlowInput {
  name: string
  description?: string
  diagramKind?: ProductFlowDiagramKind
  nodes?: Array<Omit<ProductFlowNode, 'links'>>
  edges?: ProductFlowEdge[]
  sequence?: {
    actors: SequenceActor[]
    steps: Array<Omit<SequenceStep, 'links'>>
  } | null
}

export interface UpdateProductFlowInput {
  version: number
  name?: string
  description?: string
  diagramKind?: ProductFlowDiagramKind
  nodes?: Array<Omit<ProductFlowNode, 'links'>>
  edges?: ProductFlowEdge[]
  sequence?: {
    actors: SequenceActor[]
    steps: Array<Omit<SequenceStep, 'links'>>
  } | null
}

export type CommentTargetKind = 'document' | 'epic' | 'story' | 'task'

// One entry of an issue's audit trail. `details.changes` holds before and after values for field updates.
export interface IssueActivityEvent {
  id: string
  action: string
  details: {
    type?: string
    fields?: string[]
    changes?: Record<string, { from: unknown; to: unknown } | { changed: true }>
    sprintId?: string
    reason?: string
    dependsOn?: string[]
    numbers?: number[]
    kind?: string
    to?: string
    fileName?: string
  }
  createdAt: string
  actor: { id: string; email: string | null; name: string | null }
  agentKeyName: string | null
}

export interface PlanningComment {
  id: string
  targetKind: CommentTargetKind
  targetId: string
  parentId: string | null
  body: string
  isDecision: boolean
  resolvedAt: string | null
  createdBy: string
  authorEmail: string
  authorName?: string | null
  createdAt: string
}

export interface AddPlanningCommentInput {
  body: string
  parentId?: string
  isDecision?: boolean
  mentionIds?: string[]
}

export type ProjectReportTab = 'burndown' | 'velocity' | 'flow'

export interface ReportItem {
  id: string
  key: string
  title: string
  type: string
  status: string | null
  points: number | null
}

export interface ReportPointChange extends ReportItem {
  before: number | null
  after: number | null
}

export interface SprintBurndownDay {
  date: string
  remaining: number | null
  ideal: number
}

export interface SprintBurndown {
  sprintId: string
  total: number
  days: SprintBurndownDay[]
}

export interface SprintReport {
  sprint: Sprint
  committedPoints: number
  completedPoints: number
  completed: ReportItem[]
  notCompleted: ReportItem[]
  addedAfterStart: ReportItem[]
  removedAfterStart: ReportItem[]
  pointsChanged: ReportPointChange[]
}

export interface VelocitySprint {
  sprintId: string
  name: string
  startsOn: string
  endsOn: string
  committedPoints: number
  addedPoints: number
  completedPoints: number
}

export interface VelocityReport {
  sprints: VelocitySprint[]
  averageCompleted: number
}

export interface WipStatusMetric {
  status: string
  count: number
  limit: number | null
  over: boolean
}

export interface FlowMetricsSummary {
  count: number
  average: number
  median: number
  p85: number
}

export interface AgingWorkItem {
  id: string
  key: string
  title: string
  ageDays: number
}

export interface CumulativeFlowPoint {
  date: string
  todo: number
  in_progress: number
  done: number
}

export interface KanbanFlowMetrics {
  days: number
  wip: {
    total: number
    byStatus: WipStatusMetric[]
  }
  throughput: {
    perDay: Array<{ date: string; done: number }>
    total: number
  }
  cycleTime: FlowMetricsSummary
  workItemAge: {
    average: number
    oldest: AgingWorkItem[]
  }
  cumulativeFlow: CumulativeFlowPoint[]
}

export type ReleaseStatus = 'planned' | 'released' | 'archived'

export interface ReleaseChecklistItem {
  id: string
  title: string
  done: boolean
}

export interface ProjectReleaseSummary {
  id: string
  projectId: string
  name: string
  description: string
  status: ReleaseStatus
  targetDate: string | null
  releasedAt: string | null
  totalIssues: number
  doneIssues: number
  totalPoints: number
  donePoints: number
  checklistTotal: number
  checklistDone: number
  createdBy: string | null
  updatedBy: string | null
  createdAt: string
  updatedAt: string
}

export interface ProjectRelease extends ProjectReleaseSummary {
  releaseNotes: string
  checklist: ReleaseChecklistItem[]
  issues: Issue[]
}

export interface CreateReleaseInput {
  name: string
  description?: string
  targetDate?: string | null
  withStarterChecklist?: boolean
  checklist?: ReleaseChecklistItem[]
}

export interface UpdateReleaseInput {
  name?: string
  description?: string
  targetDate?: string | null
  releaseNotes?: string
  checklist?: ReleaseChecklistItem[]
}

export interface AssignReleaseIssuesInput {
  addIssueIds?: string[]
  removeIssueIds?: string[]
  addFromSprintId?: string
  addFromEpicId?: string
}

export interface PublishReleaseInput {
  incompleteAction?: 'keep' | 'unassign' | 'move'
  targetReleaseId?: string | null
}

export interface RequestBacklinkEpic {
  id: string
  projectId: string
  projectName: string
  key: string
  featureCode: string | null
  title: string
  status: string | null
}

export interface RequestBacklinkStory {
  id: string
  projectId: string
  projectName: string
  key: string
  type: string
  title: string
  status: string | null
  epicId: string | null
  epicKey: string | null
  epicFeatureCode: string | null
  epicTitle: string | null
}

export interface RequestBacklinkFlow {
  id: string
  projectId: string
  projectName: string
  name: string
  diagramKind: ProductFlowDiagramKind
  matchedLabels: string[]
}

export interface RequestBacklinks {
  epics: RequestBacklinkEpic[]
  stories: RequestBacklinkStory[]
  flows: RequestBacklinkFlow[]
}
