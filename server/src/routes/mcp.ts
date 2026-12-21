import type { SQL } from 'bun'
import { type CallToolResult, createMcpHandler, LATEST_PROTOCOL_VERSION, McpServer, ProtocolError, ResourceTemplate, SUPPORTED_PROTOCOL_VERSIONS, type StandardSchemaWithJSON } from '@modelcontextprotocol/server'
import type { AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import { isRecord } from '@/lib/validation'
import { PROJECT_DISCIPLINES } from '@/models/project'
import * as people from '@/services/mcp-people'
import * as account from '@/services/mcp-account-apps'
import * as kit from '@/services/mcp-kit'
import * as knowledge from '@/services/mcp-knowledge'
import { KNOWLEDGE_AREAS, KNOWLEDGE_CATEGORIES } from '@/models/knowledge'
import { defaultToolsFor, isReadTool, MCP_KEY_ROLES, type McpPrincipal, type McpTool, toolsForRoles } from '@/models/mcp'
import { findMcpReplay, releaseMcpReplay, reserveMcpReplay, saveMcpReplay } from '@/repositories/mcp-replays.repository'
import { bearerToken } from '@/services/auth'
import { findAppLink, type AppName } from '@/repositories/app-links.repository'
import { appRolesOf } from '@/services/app-access'
import { appActorOf, APPS, stitchkitActorOf } from '@/services/app-integrations'
import { broadcastPlanningChange, type PlanningScope } from '@/services/events'
import { type AudienceTarget, commentTarget, planningAudience } from '@/services/planning-audience'
import { addMcpChecklistItem, listMcpIssues, commentMcpIssue, draftMcpIssue, getMcpActiveSprint, guideIsFresh, listMcpBacklog, readMcpGuide, readMcpIssue, setMcpChecklistItemDone, updateMcpSubtaskStatus, writeMcpStoryDetails } from '@/services/mcp-access'
import { type GuidePrompt, promptsFor, serverInstructions } from '@/services/mcp-guides'
import {
  addMcpCriterion,
  addMcpSubtask,
  assignMcpReleaseIssues,
  deleteMcpChecklistItem,
  deleteMcpProductFlow,
  deleteMcpRelease,
  draftMcpEpicDocument,
  draftMcpTicket,
  listMcpCriteria,
  listMcpEpicTickets,
  listMcpProductFlows,
  listMcpReleases,
  listMcpSprints,
  listMcpWipLimits,
  mapMcpCriterion,
  publishMcpRelease,
  readMcpEpicDocuments,
  readMcpKanbanFlowMetrics,
  readMcpProductFlow,
  readMcpProject,
  readMcpReadiness,
  readMcpRelease,
  readMcpSprintBurndown,
  readMcpSprintReport,
  readMcpMyWork,
  readMcpTicket,
  readMcpVelocityReport,
  reviseMcpEpicDocument,
  saveMcpProductFlow,
  saveMcpRelease,
  strikeMcpCriterion,
  updateMcpCriterion,
  updateMcpIssue,
  updateMcpTicket,
  writeMcpCriterionTestCase,
  approveMcpEpicDocument,
  approveMcpEpicUiDesign,
  attachMcpEpicUiDesign,
  discardMcpEpicDocument,
  deleteMcpEpicDocuments,
  deleteMcpIssues,
  publishMcpIssue,
  archiveMcpRelease,
  generateMcpReleaseNotes,
  reopenMcpRelease,
  readMcpIssueActivity,
  createMcpSprint,
  updateMcpSprint,
  addMcpSprintItem,
  removeMcpSprintItem,
  startMcpSprint,
  closeMcpSprint,
  setMcpWipLimit,
  rankMcpBacklogItem,
  updateMcpProjectSettings,
  setMcpMemberDisciplines,
  readMcpEpicUiDesigns,
  saveMcpTicketPlan,
} from '@/services/mcp-standard'
import { attachMcpDesign, linkMcpContract, linkMcpDataModel, requireAppWorkspace, readMcpStory, writeMcpTestCase } from '@/services/mcp-access'
import { applyApiChanges, applyApiMerge, createApiBranch, deleteApiBranch, enableApiBranches, listApiBranches, previewApiChanges, previewApiMerge, pullApiBranch, pushApiBranch, readApiRequest } from '@/services/mcp-api-branches'
import { authenticateMcpKey, commentMcpPlanning, draftMcpItem, draftMcpPrd, draftMcpTask, listMcpPlanning, listMcpWorkspaces, uploadMcpBrd } from '@/services/mcp-access'
import { listMcpDocuments, readMcpReadableDocument } from '@/services/mcp-access'
import { createMcpApiFolder } from '@/services/mcp-api-folders'
import { DOCUMENT_URI_TEMPLATE, listMcpDocumentResources, listMcpTeamMembers, readMcpDiscussion, listMcpNotifications, markMcpNotificationsRead, readMcpDocumentResource, searchMcpApiRequests } from '@/services/mcp-access'

export const MCP_CALLS_PER_MINUTE = 240
// The 2026-07-28 revision is served per request from the _meta envelope, with no initialize step. The rest are the SDK's
// stateless legacy versions. Newest first; initialize answers with the client's version when it is here, and with the latest otherwise.
const MODERN_PROTOCOL_VERSION = '2026-07-28'
const SUPPORTED_VERSIONS: readonly string[] = [MODERN_PROTOCOL_VERSION, ...SUPPORTED_PROTOCOL_VERSIONS]

const RPC = { parse: -32700, invalidRequest: -32600, methodNotFound: -32601, invalidParams: -32602, unauthorized: -32001, resourceNotFound: -32002, rateLimited: -32003 }

// Tools that change project data: which part of the project open pages should reload, and who may read the change.
const MCP_WRITES: Partial<Record<McpTool, { scope: PlanningScope; target: (args: Args) => AudienceTarget }>> = {
  planning_upload_brd: { scope: 'documents', target: () => ({ kind: 'managers' }) },
  knowledge_save: { scope: 'documents', target: () => ({ kind: 'everyone' }) },
  knowledge_delete: { scope: 'documents', target: () => ({ kind: 'everyone' }) },
  planning_draft_prd: { scope: 'documents', target: () => ({ kind: 'managers' }) },
  planning_draft_item: { scope: 'items', target: () => ({ kind: 'managers' }) },
  planning_draft_task: { scope: 'items', target: () => ({ kind: 'managers' }) },
  planning_comment: { scope: 'comments', target: (a) => commentTarget(String(a.targetKind), String(a.targetId)) },
  story_attach_design: { scope: 'items', target: (a) => ({ kind: 'item', id: String(a.storyId) }) },
  story_link_api_contract: { scope: 'items', target: (a) => ({ kind: 'item', id: String(a.storyId) }) },
  story_link_data_model: { scope: 'items', target: (a) => ({ kind: 'item', id: String(a.storyId) }) },
  story_write_test_case: { scope: 'items', target: (a) => ({ kind: 'item', id: String(a.storyId) }) },
  story_write_details: { scope: 'items', target: (a) => ({ kind: 'item', id: String(a.storyId) }) },
  issue_draft: { scope: 'items', target: () => ({ kind: 'managers' }) },
  issue_comment: { scope: 'comments', target: (a) => ({ kind: 'item', id: String(a.issueId) }) },
  subtask_update_status: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  checklist_set_done: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  checklist_add: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  epic_document_draft: { scope: 'documents', target: () => ({ kind: 'managers' }) },
  epic_document_revise: { scope: 'documents', target: () => ({ kind: 'managers' }) },
  acceptance_criterion_add: { scope: 'items', target: () => ({ kind: 'managers' }) },
  acceptance_criterion_update: { scope: 'items', target: () => ({ kind: 'managers' }) },
  acceptance_criterion_strike: { scope: 'items', target: () => ({ kind: 'managers' }) },
  acceptance_criterion_map: { scope: 'items', target: () => ({ kind: 'managers' }) },
  criterion_test_case_write: { scope: 'items', target: () => ({ kind: 'managers' }) },
  ticket_draft: { scope: 'items', target: () => ({ kind: 'managers' }) },
  ticket_update: { scope: 'items', target: () => ({ kind: 'managers' }) },
  subtask_add: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  product_flow_save: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  product_flow_delete: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  issue_update: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  checklist_delete: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  release_save: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  release_assign_issues: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  release_publish: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  release_delete: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  epic_ui_design_attach: { scope: 'items', target: () => ({ kind: 'managers' }) },
  ticket_plan_save: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  epic_document_approve: { scope: 'documents', target: () => ({ kind: 'everyone' }) },
  epic_document_discard: { scope: 'documents', target: () => ({ kind: 'managers' }) },
  epic_document_delete: { scope: 'documents', target: () => ({ kind: 'managers' }) },
  issue_delete: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  epic_ui_design_approve: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  issue_publish: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  release_reopen: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  release_archive: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  release_notes_generate: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  sprint_create: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  sprint_update: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  sprint_add_item: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  sprint_remove_item: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  sprint_start: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  sprint_close: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  wip_limit_set: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  backlog_rank: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  project_settings_update: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  project_member_disciplines_set: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  notifications_mark_all_read: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  planning_comment_resolve: { scope: 'comments', target: () => ({ kind: 'everyone' }) },
  member_add: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  member_role_set: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  member_remove: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  invite_create: { scope: 'items', target: () => ({ kind: 'managers' }) },
  invite_cancel: { scope: 'items', target: () => ({ kind: 'managers' }) },
  admin_user_set_app_admin: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  admin_user_roles_set: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  admin_user_invite: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  admin_user_invite_cancel: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  admin_role_create: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  admin_role_delete: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  admin_mcp_key_revoke: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  session_revoke: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  me_name_set: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  app_project_link: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  app_project_unlink: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  workspace_dbdesign_create: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  workspace_dbdesign_trash: { scope: 'items', target: () => ({ kind: 'everyone' }) },
  workspace_dbdesign_restore: { scope: 'items', target: () => ({ kind: 'everyone' }) },
}

// Writes that add something. A retry with the same clientRequestId returns the first result instead of adding twice.
const REPLAYABLE = new Set<McpTool>([
  'planning_upload_brd',
  'sprint_create',
  'planning_draft_prd',
  'planning_draft_item',
  'planning_draft_task',
  'planning_comment',
  'story_attach_design',
  'story_link_api_contract',
  'story_link_data_model',
  'story_write_test_case',
  'api_folder_create',
  'issue_draft',
  'issue_comment',
  'checklist_add',
  'epic_document_draft',
  'acceptance_criterion_add',
  'criterion_test_case_write',
  'ticket_draft',
  'subtask_add',
  'product_flow_save',
  'release_save',
  'epic_ui_design_attach',
])
// story_write_details replaces the Definition of Done. Setting a status or a done flag twice changes nothing more.
const DESTRUCTIVE = new Set<McpTool>(['story_write_details', 'product_flow_delete', 'release_delete', 'epic_document_discard', 'kit_item_delete', 'api_branch_delete', 'issue_delete', 'epic_document_delete', 'knowledge_delete'])
const IDEMPOTENT = new Set<McpTool>(['subtask_update_status', 'checklist_set_done', 'checklist_delete', 'story_write_details', 'notifications_mark_read', 'acceptance_criterion_update', 'acceptance_criterion_map', 'ticket_update', 'issue_update', 'ticket_plan_save', 'epic_ui_design_approve', 'issue_publish'])

type RpcRequest = { id?: string | number | null; method?: string; params?: unknown }
type Args = Record<string, unknown>
type ToolDefinition = { title: string; description: string; properties: Record<string, unknown>; required: string[]; run: (db: SQL, principal: McpPrincipal, args: Args, ctx: AppContext) => Promise<unknown> }

const text = { type: 'string' }
const workspaceId = { type: 'string', description: 'Workspace id from workspaces_list.' }
const commentBody = { type: 'string', description: 'The comment. Write @handle to mention a member; find handles with team_members_list.' }
const parentId = { type: 'string', description: 'Id of the comment you answer, from discussion_read. Leave out to start a new thread.' }
const clientRequestId = { type: 'string', maxLength: 100, description: 'Optional id you choose for this write. Send the same id when you retry after a timeout, and the first result comes back instead of a second copy.' }
const maxBranchDescription = 500
const apiOperations = { type: 'array', minItems: 1, maxItems: 100, items: { type: 'object', description: 'One change, with an action field such as create_request.' } }
const apiMergeChoices = { type: 'object', additionalProperties: { type: 'string', enum: ['branch', 'main'] }, description: 'Optional. For a conflicting request id, "branch" or "main" overrides the default, which keeps the newer change.' }

const ticketProperties = {
  role: { type: 'string', enum: ['backend', 'frontend', 'mobile', 'qa', 'ui_ux'], description: 'The role of the ticket. It gives the ticket its code, such as AUTH-001-BE-2.' },
  repo: text,
  goal: text,
  scope: text,
  designNotes: { type: 'string', description: 'The decisions this ticket implements: endpoints, fields, states, rules, error codes. Never just "see design".' },
  codeFollow: { type: 'string', description: 'An existing path to copy the pattern from.' },
  codeTouch: { type: 'string', description: 'The paths or modules expected to change.' },
  ticketAcs: { type: 'array', items: { type: 'object', properties: { given: text, when: text, then: { type: 'array', items: text } }, required: ['given', 'when', 'then'] }, description: 'The parent criteria restated as technical checks.' },
  requiredTests: { type: 'array', items: { type: 'object', properties: { case: text, unhappy: { type: 'boolean' } }, required: ['case', 'unhappy'] }, description: 'Concrete cases, at least one unhappy path.' },
  outOfScope: { type: 'string', description: 'Work in other tickets, with their codes.' },
  skills: { type: 'array', items: text, description: 'Engineering skills, such as api-endpoint, db-migration, ui-component, mobile-screen.' },
  size: { type: 'string', enum: ['S', 'M', 'L'], description: 'S up to a day, M two to three days. L means split it.' },
  usesApi: { type: 'boolean', description: 'False when the ticket neither builds nor calls an API, so it does not wait for the contract.' },
  openQuestions: { type: 'string', description: 'A question that blocks the ticket. Leave empty when none.' },
  acNumbers: { type: 'array', items: { type: 'integer', minimum: 1 }, description: 'The acceptance criteria of the epic this ticket delivers.' },
  dependsOn: { type: 'array', items: text, description: 'Ticket codes, keys or ids of the work that must finish first. Replaces the current list.' },
}

function inWorkspace(title: string, properties: Record<string, unknown>, required: string[], description: string, run: ToolDefinition['run']): ToolDefinition {
  return { title, description, properties: { workspaceId, ...properties }, required: ['workspaceId', ...required], run }
}

// A tool for the app administrators: it names no workspace, and the service checks the admin role.
function outsideWorkspace(title: string, properties: Record<string, unknown>, required: string[], description: string, run: ToolDefinition['run']): ToolDefinition {
  return { title, description, properties, required, run }
}

const roleEnum = { type: 'string', enum: ['editor', 'viewer'], description: 'editor or viewer. The owner role is never given this way.' }
const kitName = { type: 'string', maxLength: 64, description: 'The item name: the role for a role item, otherwise the folder name of a skill or workflow (a lowercase slug).' }
const kitRole = { type: 'string', enum: ['common', 'pm', 'tech_lead', 'backend', 'frontend', 'mobile', 'qa', 'ui_ux', 'devops'] }
const kitKind = { type: 'string', enum: ['role', 'skill', 'workflow', 'stack'] }
const kitScope = { type: 'string', enum: ['global', 'workspace'], description: 'global for the app default, workspace for one workspace.' }
const kitFiles = { type: 'object', additionalProperties: { type: 'string', maxLength: 100000 }, maxProperties: 40, description: 'The Markdown files of the item by relative path, such as SKILL.md, references/checklist.md, or a role\'s rules/TESTING.md. Each file is the text as it is written to disk.' }
const knowledgeSlugProp = { type: 'string', maxLength: 80, description: 'The page name: lowercase words joined by hyphens.' }
const pageProps = { limit: { type: 'integer', minimum: 1, maximum: 100 }, cursor: { type: 'string', description: 'The nextCursor of the previous answer.' } }

const tools: Record<McpTool, ToolDefinition> = {
  backlog_list: inWorkspace('Read the backlog', { limit: { type: 'integer', minimum: 1, maximum: 100 }, cursor: { type: 'string', description: 'The nextCursor of the previous answer, to read the next page of loose items.' } }, [], 'Read the backlog of the project: the planned and active sprints with their items, then the items that belong to no sprint, in rank order. Drafts are shown only to the PM and the tech lead.', (db, p, a) => listMcpBacklog(db, p, a.workspaceId, { limit: a.limit, cursor: a.cursor })),
  sprint_get_active: inWorkspace('Read the active sprint', {}, [], 'Read the sprint that is running now, with its goal, dates, and items. The sprint is null when none is running.', (db, p, a) => getMcpActiveSprint(db, p, a.workspaceId)),
  issue_read: inWorkspace('Read an issue', { issueId: { type: 'string', description: 'The id of the issue, or its key such as PARI-12.' } }, ['issueId'], 'Read one epic, story, task, bug, or sub-task with its checklist and links.', (db, p, a) => readMcpIssue(db, p, a.workspaceId, a.issueId)),
  issues_list: inWorkspace(
    'List issues',
    {
      type: { type: 'string', enum: ['epic', 'story', 'task', 'bug', 'subtask'] },
      involvement: { type: 'string', enum: ['assigned', 'participating'], description: 'assigned keeps what is assigned to you. participating keeps the stories you take part in.' },
      parentId: { type: 'string', description: 'The id of an epic, for its items, or of a story, task, or bug, for its sub-tasks.' },
      ready: { type: 'boolean', description: 'True lists the work assigned to you that can start: not done, and every blocker done. Work that waits for the design approval of its story is listed with locked true.' },
      limit: { type: 'integer', minimum: 1, maximum: 100 },
      cursor: { type: 'string', description: 'The nextCursor of the previous answer, to read the next page.' },
    },
    [],
    'List the issues of the project in the order of their numbers, a page at a time. Drafts show to the PM and the tech lead only. Read one issue with issue_read.',
    (db, p, a) => listMcpIssues(db, p, a.workspaceId, a),
  ),
  issue_draft: inWorkspace(
    'Draft an issue',
    {
      type: { type: 'string', enum: ['epic', 'story', 'task', 'bug', 'subtask'] },
      title: text,
      description: text,
      acceptanceCriteria: text,
      parentId: { type: 'string', description: 'An epic for a story, task, or bug. A story, task, or bug for a sub-task, which is required there.' },
      points: { type: 'integer', enum: [1, 2, 3, 5, 8, 13] },
      priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
      role: { type: 'string', enum: ['ui_ux', 'backend', 'frontend', 'mobile', 'qa'], description: 'The role of a sub-task. Required for a sub-task.' },
      assigneeId: text,
      startDate: { type: ['string', 'null'], description: 'Optional start date on the timeline, YYYY-MM-DD.' },
      dueDate: { type: ['string', 'null'], description: 'Optional due date on the timeline, YYYY-MM-DD (must be on or after startDate).' },
      featurePrefix: { type: 'string', description: 'For an epic: the product area of its feature code, 2 to 8 capital letters such as AUTH. Leave out to use the project key.' },
      clientRequestId,
    },
    ['type', 'title'],
    'Draft an epic, story, task, bug, or sub-task. A draft waits for the PM or the tech lead to publish it. The PM and the tech lead draft epics, stories, and tasks, and any member drafts a bug. A sub-task is drafted by the tech lead, or by a member whose role matches it. Follow planning_guide for what a good story holds.',
    (db, p, a) => draftMcpIssue(db, p, a.workspaceId, a),
  ),
  issue_comment: inWorkspace('Comment on an issue', { issueId: text, body: commentBody, parentId, clientRequestId }, ['issueId', 'body'], 'Comment on an issue you may read, or answer a comment on it. Write @handle to mention a member.', (db, p, a) => commentMcpIssue(db, p, a.workspaceId, a.issueId, { body: a.body, parentId: a.parentId })),
  subtask_update_status: inWorkspace('Move my sub-task', { subtaskId: text, status: { type: 'string', enum: ['todo', 'in_progress', 'in_review', 'done'] } }, ['subtaskId', 'status'], 'Change the status of a sub-task assigned to this member. Refused while the parent ticket is not ready. Read ticket_read first. The first sub-task to start moves its Ready story or To Do ticket to In Progress. Move a ticket or bug itself with issue_update.', (db, p, a) => updateMcpSubtaskStatus(db, p, a.workspaceId, a.subtaskId, a.status)),
  checklist_set_done: inWorkspace('Tick a checklist line', { issueId: text, itemId: text, done: { type: 'boolean' } }, ['issueId', 'itemId', 'done'], 'Tick or untick one line of the checklist of an issue assigned to this member.', (db, p, a) => setMcpChecklistItemDone(db, p, a.workspaceId, a.issueId, a.itemId, a.done)),
  checklist_add: inWorkspace('Add a checklist line', { issueId: text, title: text, clientRequestId }, ['issueId', 'title'], 'Add one line to the checklist of an issue assigned to this member. Read the checklist with issue_read, and tick a line with checklist_set_done.', (db, p, a) => addMcpChecklistItem(db, p, a.workspaceId, a.issueId, a.title)),
  workspaces_list: { title: 'List workspaces', description: 'List the workspaces this member belongs to. Every other tool needs one of these ids.', properties: {}, required: [], run: (db, p) => listMcpWorkspaces(db, p) },
  documents_list: inWorkspace('List documents', {}, [], 'List the BRDs and PRDs this key may read: all of them for the PM and the tech lead, approved ones for backend.', (db, p, a) => listMcpDocuments(db, p, a.workspaceId)),
  documents_read: inWorkspace('Read a document', { documentId: text }, ['documentId'], 'Read a BRD or PRD this key may read, with its version history.', (db, p, a) => readMcpReadableDocument(db, p, a.workspaceId, a.documentId)),
  planning_list: inWorkspace('Planning overview', {}, [], 'List planning documents, epics, stories and draft tasks of the workspace.', (db, p, a) => listMcpPlanning(db, p, a.workspaceId)),
  planning_upload_brd: inWorkspace(
    'Upload a BRD',
    { title: text, content: { type: 'string', description: 'The full BRD text, exactly as the person gave it. Markdown or plain text.' }, fileName: { type: 'string', description: 'Original file name, ending in .md or .txt.' }, clientRequestId },
    ['title', 'content'],
    'Upload a BRD that the person gave you, unchanged, following step 1 of planning_guide. It waits as a draft until the owner, a PM, or a tech lead confirms it in the web app. Never write a BRD yourself.',
    (db, p, a) => uploadMcpBrd(db, p, a.workspaceId, { title: a.title, content: a.content, fileName: a.fileName }),
  ),
  planning_draft_prd: inWorkspace('Draft a PRD', { title: text, content: text, sourceDocumentId: text, clientRequestId }, ['title', 'content', 'sourceDocumentId'], 'Save a PRD draft linked to a confirmed BRD. Review and approval happen in the web app.', (db, p, a) => draftMcpPrd(db, p, a.workspaceId, { title: a.title, content: a.content, sourceDocumentId: a.sourceDocumentId })),
  planning_draft_item: inWorkspace(
    'Draft an epic or story',
    { kind: { type: 'string', enum: ['epic', 'story'] }, parentId: text, title: text, description: { type: 'string', description: 'For an epic, the labelled lines of step 3 of planning_guide: Tujuan, Mencakup, Di luar cakupan, Ukuran sukses, Kriteria selesai, Risiko & dependensi.' }, acceptanceCriteria: text, sourceDocumentId: text, sourceSection: text, participantIds: { type: 'array', items: text }, clientRequestId },
    ['kind', 'title', 'sourceDocumentId', 'sourceSection'],
    'Create a draft epic or story from an approved PRD, following step 3 or 4 of planning_guide. sourceSection is a line copied exactly from the PRD. A story needs parentId of an epic and acceptanceCriteria.',
    (db, p, a) => draftMcpItem(db, p, a.workspaceId, { kind: a.kind, parentId: a.parentId, title: a.title, description: a.description, acceptanceCriteria: a.acceptanceCriteria, sourceDocumentId: a.sourceDocumentId, sourceSection: a.sourceSection, participantIds: a.participantIds }),
  ),
  planning_draft_task: inWorkspace(
    'Draft a task',
    { storyId: text, title: text, description: text, role: { type: 'string', enum: ['ui_ux', 'backend', 'frontend', 'mobile', 'qa'] }, assigneeId: text, priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] }, clientRequestId },
    ['storyId', 'title', 'role'],
    'Create a task draft inside a story, following step 5 of planning_guide: the UI/UX task first, one task per role. It stays off the task board until its epic is published.',
    (db, p, a) => draftMcpTask(db, p, a.workspaceId, { storyId: a.storyId, title: a.title, description: a.description, role: a.role, assigneeId: a.assigneeId, priority: a.priority }),
  ),
  planning_guide: {
    title: 'Read the playbook',
    description: "Read the playbook for this key's role. Required before any write tool: they refuse until the current guide was read in the last 12 hours.",
    properties: {},
    required: [],
    run: (db, p) => readMcpGuide(db, p),
  },
  story_write_details: inWorkspace(
    'Write story details',
    {
      storyId: text,
      userStory: { type: 'object', properties: { role: text, action: text, benefit: text }, required: ['role', 'action', 'benefit'] },
      flow: { type: 'string', description: 'Main flow as numbered steps and failure flows as a list, in markdown.' },
      definitionOfDone: {
        type: 'array',
        items: { type: 'object', properties: { text, role: { type: 'string', enum: ['ui_ux', 'backend', 'frontend', 'mobile', 'qa'] } }, required: ['text', 'role'] },
      },
    },
    ['storyId', 'userStory', 'flow', 'definitionOfDone'],
    'Write the user story, flow, and Definition of Done of a story, following step 4 of planning_guide. Replaces the current Definition of Done.',
    (db, p, a) => writeMcpStoryDetails(db, p, a.workspaceId, a.storyId, { userStory: a.userStory, flow: a.flow, definitionOfDone: a.definitionOfDone }),
  ),
  planning_comment: inWorkspace('Comment on planning', { targetKind: { type: 'string', enum: ['document', 'epic', 'story', 'task'] }, targetId: text, body: commentBody, parentId, clientRequestId }, ['targetKind', 'targetId', 'body'], 'Comment on a planning document, epic, story, or task, or answer a comment there.', (db, p, a) => commentMcpPlanning(db, p, a.workspaceId, { targetKind: a.targetKind, targetId: a.targetId, body: a.body, parentId: a.parentId })),
  story_read: inWorkspace('Read a story', { storyId: text }, ['storyId'], 'Read a story with its user story, flow, Definition of Done, designs, API contracts, and test cases.', (db, p, a) => readMcpStory(db, p, a.workspaceId, a.storyId)),
  story_attach_design: inWorkspace(
    'Attach a design',
    { storyId: text, title: text, url: { type: 'string', description: 'An http or https link to the design.' }, note: text, clientRequestId },
    ['storyId', 'title', 'url'],
    'Attach a design link to a story. The owner, a PM, or a tech lead approves it in the web app.',
    (db, p, a) => attachMcpDesign(db, p, a.workspaceId, a.storyId, { title: a.title, url: a.url, note: a.note }),
  ),
  story_link_api_contract: inWorkspace(
    'Link an API contract',
    { storyId: text, requestId: { type: 'string', description: 'Request id from api_requests_search.' }, clientRequestId },
    ['storyId', 'requestId'],
    'Link a request from the workspace API docs to a story as its API contract. Find the request id with api_requests_search.',
    (db, p, a) => linkMcpContract(db, p, a.workspaceId, a.storyId, a.requestId),
  ),
  story_link_data_model: inWorkspace(
    'Link a data model table',
    {
      storyId: text,
      projectId: { type: 'string', description: 'DBDesign project id. It must be linked to the workspace; find it with dbdesign_projects_list.' },
      tableId: { type: 'string', description: 'Table id from dbdesign_project_get.' },
      clientRequestId,
    },
    ['storyId', 'projectId', 'tableId'],
    'Add a table from a DBDesign project linked to the workspace to the story data model, next to its API contracts.',
    (db, p, a, ctx) => linkMcpDataModel(db, ctx.apps, p, a.workspaceId, a.storyId, { projectId: a.projectId, tableId: a.tableId }),
  ),
  story_write_test_case: inWorkspace(
    'Write a test case',
    { storyId: text, title: text, precondition: text, steps: { type: 'array', items: text }, expected: { type: 'array', items: text }, clientRequestId },
    ['storyId', 'title', 'steps', 'expected'],
    'Add a test case to a story. The text is what QA hands to Playwright.',
    (db, p, a) => writeMcpTestCase(db, p, a.workspaceId, a.storyId, { title: a.title, precondition: a.precondition, steps: a.steps, expected: a.expected }),
  ),
  api_requests_search: inWorkspace(
    'Search API requests',
    {
      query: { type: 'string', description: 'Text found in the request name, url, or folder. Leave out to list the first 50.' },
      method: { type: 'string', description: 'Only requests of this HTTP method, for example GET or POST.' },
      branchId: { type: 'string', description: 'Search a branch instead of main. Leave out for main. Ids come from api_branch_list.' },
    },
    [],
    'Search the requests of the workspace API docs on main, or on a branch when branchId is given. Returns the id, name, method, url, path, folder, and folderId of each match, up to 50. Use the id with story_link_api_contract, and the folderId as parentId of api_folder_create or of a create_request change.',
    (db, p, a) => searchMcpApiRequests(db, p, a.workspaceId, { query: a.query, method: a.method, branchId: a.branchId }),
  ),
  api_folder_create: inWorkspace(
    'Create a folder in the API docs',
    {
      name: { type: 'string', maxLength: 160, description: 'Folder name, for example Billing.' },
      parentId: { type: 'string', description: 'Id of the folder to put it in, from the folder ids of api_requests_search results. Leave out for the top level.' },
      branchId: { type: 'string', description: 'The branch to write to. Required once branches are on; read the ids with api_branch_list.' },
      clientRequestId,
    },
    ['name'],
    'Add an empty folder to the workspace API docs, at the top level or inside another folder. Without branches it is saved on main, and the desktop app gets it on its next pull. Once branches are on, it waits as a bundle on the branch given until api_branch_push commits it, and reaches main through api_merge_apply. Workspace owners and editors only; with a branch, also the backend or tech lead discipline.',
    (_db, p, a, ctx) => createMcpApiFolder(ctx, p, a.workspaceId, { name: a.name, parentId: a.parentId, branchId: a.branchId }),
  ),
  api_branch_enable: inWorkspace(
    'Turn on API docs branches',
    { confirm: { type: 'boolean', description: 'Must be true. Branches cannot be turned off again.' } },
    [],
    'Turn on branches for the workspace API docs, like git: main holds the current API docs, and each branch is a copy of the whole workspace that can be changed and merged into main. Only the owner can do it. It cannot be undone, and desktop apps that are older than the branch version stop syncing this workspace. Send confirm: true only after the owner agreed.',
    (db, p, a) => enableApiBranches(db, p, a.workspaceId, a),
  ),
  api_branch_create: inWorkspace(
    'Create an API docs branch',
    {
      name: { type: 'string', maxLength: 60, description: 'Branch name, for example login-otp. Main is reserved.' },
      description: { type: 'string', maxLength: maxBranchDescription, description: 'What the branch changes and why, in a sentence or two.' },
      fromBranchId: { type: 'string', description: 'Branch to start from. Leave out to start from main.' },
    },
    ['name'],
    'Open a branch of the workspace API docs, made from main or from another open branch. The branch behaves like a pull request: change it with api_changes_apply, check it with api_merge_preview, and merge it with api_merge_apply. Owner, or an editor with the backend or tech lead discipline.',
    (db, p, a) => createApiBranch(db, p, a.workspaceId, a),
  ),
  api_branch_list: inWorkspace(
    'List API docs branches',
    {},
    [],
    'List the branches of the workspace API docs with their name, description, head, base, and whether they are merged. Main is listed too.',
    (db, p, a) => listApiBranches(db, p, a.workspaceId, a),
  ),
  api_branch_delete: inWorkspace(
    'Delete an API docs branch',
    { branchId: text, confirm: { type: 'boolean', description: 'Must be true. The branch and its changes are no longer listed.' } },
    ['branchId'],
    'Delete one branch that is not merged yet. Main cannot be deleted. The history stays in the database but no tool or page shows it. Owner, or an editor with the backend or tech lead discipline. Send confirm: true only after the person agreed.',
    (db, p, a) => deleteApiBranch(db, p, a.workspaceId, a),
  ),
  api_request_read: inWorkspace(
    'Read an API request',
    { requestId: { type: 'string', description: 'The request id from api_requests_search.' }, branchId: { type: 'string', description: 'Read it on a branch instead of main.' } },
    ['requestId'],
    'Read one request of the API docs as it is on main, or on the branch given. Literal secrets are masked as <redacted>. Write {{variable}} references instead of secrets when you change a request.',
    (db, p, a) => readApiRequest(db, p, a.workspaceId, a),
  ),
  api_changes_preview: inWorkspace(
    'Preview changes to a branch',
    { branchId: text, operations: apiOperations },
    ['branchId', 'operations'],
    'Show what a list of changes would do to a branch, without saving anything. Each change is one of: create_folder (parentId, name, optional ref), create_request (parentId, request), update_request (requestId, patch), rename_folder (folderId, name), move_node (nodeId, parentId, index), deprecate_request (requestId, deprecated, reason), delete_node (nodeId). Requests take the fields name, method, url, body, headers, params, auth, documentation, responses, and deprecated. Scripts cannot be written. A secret must be a {{variable}} reference. A folder with a ref can be the parentId of a later change in the same list. Up to 100 changes.',
    (db, p, a) => previewApiChanges(db, p, a.workspaceId, a),
  ),
  api_changes_apply: inWorkspace(
    'Keep changes on a branch as a waiting bundle',
    {
      branchId: text,
      operations: apiOperations,
      expectedHeadCommitId: { type: ['string', 'null'], description: 'The headCommitId of the preview you show the person. The change is refused if the branch has moved since.' },
    },
    ['branchId', 'operations'],
    'Keep the changes on a branch as one waiting bundle, after the person agreed to the preview. Nothing is committed here: call api_branch_push when the person asks for a commit. Owner, or an editor with the backend or tech lead discipline.',
    (db, p, a) => applyApiChanges(db, p, a.workspaceId, a),
  ),
  api_branch_pull: inWorkspace(
    'Read an API docs branch and its waiting changes',
    { branchId: text },
    ['branchId'],
    'Read the head of a branch of the workspace API docs, its tree, and the changes that wait for a commit. Nothing is written. Read it before you change the branch, and pass headCommitId to api_branch_push.',
    (db, p, a) => pullApiBranch(db, p, a.workspaceId, a),
  ),
  api_branch_push: inWorkspace(
    'Commit the waiting changes of an API docs branch',
    { branchId: text, expectedHeadCommitId: { type: ['string', 'null'], description: 'The headCommitId you read with api_branch_pull. The commit is refused if the branch has moved since.' } },
    ['branchId'],
    'Commit the changes waiting on a branch, one commit per change, oldest first. Only call it when the person asks for a commit. Desktop apps pull the commit after that. Owner, or an editor with the backend or tech lead discipline.',
    (db, p, a, ctx) => pushApiBranch(db, p, a.workspaceId, ctx, a),
  ),
  api_merge_preview: inWorkspace(
    'Preview a branch merge',
    { branchId: text, choices: apiMergeChoices },
    ['branchId'],
    'Show what merging a branch into main would change, and the requests changed on both sides (conflicts). Each conflict already names its winner: the newer change. Pass choices only to override a winner. Returns mainHeadCommitId and branchHeadCommitId to pass to api_merge_apply.',
    (db, p, a) => previewApiMerge(db, p, a.workspaceId, a),
  ),
  api_merge_apply: inWorkspace(
    'Merge a branch into main',
    {
      branchId: text,
      mainHeadCommitId: { type: ['string', 'null'], description: 'mainHeadCommitId from api_merge_preview.' },
      branchHeadCommitId: { type: ['string', 'null'], description: 'branchHeadCommitId from api_merge_preview.' },
      choices: apiMergeChoices,
    },
    ['branchId', 'mainHeadCommitId', 'branchHeadCommitId'],
    'Merge a branch into main after the person agreed to the preview of the same heads, then close the branch. Refused when main or the branch moved since the preview. A conflict needs no choice: the newer change is kept unless choices override it. Owner, or an editor with the backend or tech lead discipline.',
    (db, p, a, ctx) => applyApiMerge(db, p, a.workspaceId, ctx, a),
  ),
  notifications_list: {
    title: 'List my notifications',
    description: 'List this member’s notifications from every workspace, newest first: mentions, replies, comments on assigned tasks, assignments, and design approvals. Each has a link to the page in the web app.',
    properties: { unreadOnly: { type: 'boolean', description: 'Only notifications not read yet.' }, limit: { type: 'integer', minimum: 1, maximum: 50 } },
    required: [],
    run: (db, p, a) => listMcpNotifications(db, p, { unreadOnly: a.unreadOnly, limit: a.limit }),
  },
  team_members_list: inWorkspace('List the team', {}, [], 'List every member of the workspace: id, the handle to write as @handle in a comment, email, workspace role, and project roles.', (db, p, a) => listMcpTeamMembers(db, p, a.workspaceId)),
  discussion_read: inWorkspace(
    'Read a discussion',
    { targetKind: { type: 'string', enum: ['document', 'epic', 'story', 'task'] }, targetId: text },
    ['targetKind', 'targetId'],
    'Read the comments on a document, epic, story, or task you may read, as threads with their replies. Use a comment id as parentId to answer it.',
    (db, p, a) => readMcpDiscussion(db, p, a.workspaceId, { targetKind: a.targetKind, targetId: a.targetId }),
  ),
  epic_documents_read: inWorkspace('Read the documents of an epic', { epicId: { type: 'string', description: 'The epic id, key such as PARI-3, or feature code such as AUTH-001.' } }, ['epicId'], 'Read the spec, design and contract of an epic, with their status, version, sections and staleness, and for each kind what it still waits for (blocked). Members see approved documents; the PM and tech lead see drafts too.', (db, p, a) => readMcpEpicDocuments(db, p, a.workspaceId, a.epicId)),
  epic_document_draft: inWorkspace(
    'Draft a spec, design or contract',
    {
      epicId: text,
      kind: { type: 'string', enum: ['spec', 'design', 'contract'] },
      title: text,
      sections: { type: 'object', additionalProperties: { type: 'string' }, description: 'Every section of the kind, as named in planning_guide. Write "None" for a section with nothing in it.' },
      clientRequestId,
    },
    ['epicId', 'kind', 'sections'],
    'Draft the spec (PM) or the design or contract (tech lead) of an epic, following planning_guide. A design waits for an approved spec, a contract for an approved design. Missing sections are named in EPIC_DOCUMENT_INCOMPLETE. The owner of the kind approves it with epic_document_approve or in the web app.',
    (db, p, a) => draftMcpEpicDocument(db, p, a.workspaceId, a),
  ),
  epic_document_revise: inWorkspace(
    'Revise a spec, design or contract',
    { epicId: text, documentId: text, expectedVersion: { type: 'integer', minimum: 1, description: 'The version you read. A newer one is a conflict: read again.' }, title: text, sections: { type: 'object', additionalProperties: { type: 'string' } } },
    ['epicId', 'documentId', 'expectedVersion', 'sections'],
    'Save a new version of an epic document with all its sections. It goes back to draft and needs approval again. A design revised after a new spec is approved catches up with it. A new version of a published contract is published at once, so revise it only when the person you work for asked for the change.',
    (db, p, a) => reviseMcpEpicDocument(db, p, a.workspaceId, a),
  ),
  acceptance_criteria_list: inWorkspace('Read acceptance criteria', { epicId: text }, ['epicId'], 'Read the acceptance criteria of an epic as Given / When / Then, with their number, status, design mapping, coverage, the tickets and test cases that point at each, and the work flagged by struck criteria.', (db, p, a) => listMcpCriteria(db, p, a.workspaceId, a.epicId)),
  acceptance_criterion_add: inWorkspace(
    'Add an acceptance criterion',
    {
      epicId: text,
      flow: { type: 'string', description: 'The flow it belongs to, such as Sign in.' },
      title: text,
      given: { type: 'string', description: 'The starting state, with concrete data.' },
      when: { type: 'string', description: 'The one action.' },
      then: { type: 'array', items: text, minItems: 1, maxItems: 10, description: 'Every observable outcome: exact message text, limits, timings.' },
      clientRequestId,
    },
    ['epicId', 'title', 'given', 'when', 'then'],
    'Add an acceptance criterion to the spec of an epic while the spec is a draft (PM). The server gives it the next number, never reused.',
    (db, p, a) => addMcpCriterion(db, p, a.workspaceId, a),
  ),
  acceptance_criterion_update: inWorkspace(
    'Edit an acceptance criterion',
    { epicId: text, number: { type: 'integer', minimum: 1 }, flow: text, title: text, given: text, when: text, then: { type: 'array', items: text } },
    ['epicId', 'number', 'title', 'given', 'when', 'then'],
    'Replace the text of an active acceptance criterion while the spec is a draft (PM).',
    (db, p, a) => updateMcpCriterion(db, p, a.workspaceId, a),
  ),
  acceptance_criterion_strike: inWorkspace(
    'Strike an acceptance criterion',
    { epicId: text, number: { type: 'integer', minimum: 1 }, reason: { type: 'string', description: 'Why, and where the work went, such as Moved to AUTH-004.' } },
    ['epicId', 'number', 'reason'],
    'Strike an acceptance criterion instead of deleting it, while the spec is a draft (PM). Its number stays taken, and the tickets and test cases that point at it are flagged.',
    (db, p, a) => strikeMcpCriterion(db, p, a.workspaceId, a),
  ),
  acceptance_criterion_map: inWorkspace(
    'Map a criterion to the design',
    {
      epicId: text,
      number: { type: 'integer', minimum: 1 },
      entries: {
        type: 'array',
        items: { type: 'object', properties: { repo: { type: 'string', enum: ['backend', 'web', 'mobile', 'qa', 'ui_ux'] }, component: text, testLevel: { type: 'string', enum: ['unit', 'integration', 'e2e', 'manual'] } }, required: ['repo', 'component', 'testLevel'] },
      },
    },
    ['epicId', 'number', 'entries'],
    'Say where the design satisfies an acceptance criterion: repo, component and test level, while the design is a draft (tech lead). Replaces the current mapping.',
    (db, p, a) => mapMcpCriterion(db, p, a.workspaceId, a),
  ),
  criterion_test_case_write: inWorkspace(
    'Write a test case for a criterion',
    {
      epicId: text,
      number: { type: 'integer', minimum: 1 },
      kind: { type: 'string', enum: ['positive', 'negative'], description: 'positive checks the success the criterion describes; negative checks a failure: invalid input, no permission, an error code from the contract.' },
      title: text,
      precondition: text,
      steps: { type: 'array', items: text },
      expected: { type: 'array', items: text },
      clientRequestId,
    },
    ['epicId', 'number', 'kind', 'title', 'steps', 'expected'],
    'Add a positive or negative test case that checks one active acceptance criterion of an epic (QA, PM or tech lead). A ticket is Ready only when each criterion it delivers has a test case and at least one of them is negative.',
    (db, p, a) => writeMcpCriterionTestCase(db, p, a.workspaceId, a),
  ),
  my_work: inWorkspace('What waits for me', {}, [], 'Call this first in a session. Lists what is this member\'s turn by the roles they hold: what to publish, write, assign, review, test or start, with the code of each and why one cannot start yet, plus the unread notification count. Work only on what is listed or on what the person asks for. knowledgeVersion changes when the project knowledge does: when your copy has another version, run restriflow knowledge pull.', (db, p, a) => readMcpMyWork(db, p, a.workspaceId)),
  ticket_read: inWorkspace('Read a ticket', { ticketId: { type: 'string', description: 'The ticket code such as AUTH-001-BE-2, the key, or the id.' } }, ['ticketId'], 'Read a ticket with everything needed to start: its fields, readiness, the acceptance criteria it delivers, its sub-tasks, and the contract of its epic. Work only inside scope and codeTouch. Never change what outOfScope names. Write every requiredTests case.', (db, p, a) => readMcpTicket(db, p, a.workspaceId, a.ticketId)),
  ticket_readiness: inWorkspace('Check a ticket against the Definition of Ready', { ticketId: text }, ['ticketId'], 'Check a ticket against the Definition of Ready: role and goal, linked criteria, published spec, published contract when it calls the API, no dependency cycle, and an assignee. Returns ready, each failing item with its rule and reason, and canStart with the start fields still missing (startMissing).', (db, p, a) => readMcpReadiness(db, p, a.workspaceId, a.ticketId)),
  ticket_draft: inWorkspace(
    'Draft a ticket',
    {
      epicId: text,
      title: text,
      priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
      assigneeId: text,
      startDate: { type: ['string', 'null'], description: 'Optional start date (YYYY-MM-DD).' },
      dueDate: { type: ['string', 'null'], description: 'Optional due date (YYYY-MM-DD).' },
      ...ticketProperties,
      clientRequestId,
    },
    ['epicId', 'title', 'role'],
    'Draft one ticket under an epic (PM): the task, its role and goal, the acceptance criteria that are its definition of done, and what it depends on. A backend, frontend or mobile ticket that calls the API needs the published contract of the epic (TICKET_CONTRACT_MISSING); set usesApi false when it does not. The tech lead assigns it. Leave repo, codeFollow and codeTouch to the engineer. The answer carries the ticket code and its readiness.',
    (db, p, a) => draftMcpTicket(db, p, a.workspaceId, a),
  ),
  ticket_update: inWorkspace(
    'Update a ticket',
    {
      ticketId: text,
      title: text,
      description: text,
      priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
      assigneeId: { type: ['string', 'null'] },
      startDate: { type: ['string', 'null'], description: 'Optional start date (YYYY-MM-DD).' },
      dueDate: { type: ['string', 'null'], description: 'Optional due date (YYYY-MM-DD).' },
      ...ticketProperties,
    },
    ['ticketId'],
    'Update the issue details, ticket fields, criteria, schedule dates, or dependencies of a ticket (PM). Only the tech lead sends assigneeId. Fields left out keep their value. The answer carries its readiness.',
    (db, p, a) => updateMcpTicket(db, p, a.workspaceId, a),
  ),
  ticket_plan_save: inWorkspace(
    'Name where the ticket work happens',
    { ticketId: text, repo: text, codeFollow: { type: 'string', description: 'An existing place in the code to follow as the example.' }, codeTouch: { type: 'string', description: 'The folders or modules this ticket changes.' } },
    ['ticketId'],
    'As the engineer assigned to a ticket, name the repo, the code to follow, and the code you will touch before you start. Nothing else of the ticket changes. Starting the ticket or a sub-task of it is refused with TICKET_PLAN_MISSING until these are filled.',
    (db, p, a) => saveMcpTicketPlan(db, p, a.workspaceId, a),
  ),
  epic_ui_design_attach: inWorkspace(
    'Attach a UI design to an epic',
    { epicId: text, title: text, url: { type: 'string', description: 'An http or https link, usually a Stitchkit screen.' }, note: text, clientRequestId },
    ['epicId', 'title', 'url'],
    'Attach a screen of the UI design to an epic once its spec is approved (UI/UX or PM). A new screen takes the approval away. Only the PM approves the UI design, with epic_ui_design_approve or in the web app; that opens the frontend and mobile tickets.',
    (db, p, a) => attachMcpEpicUiDesign(db, p, a.workspaceId, a),
  ),
  epic_document_approve: inWorkspace(
    'Publish a spec, design or contract',
    { epicId: text, documentId: text },
    ['epicId', 'documentId'],
    'Publish the current draft of an epic document: the spec as PM, the design as tech lead, the API contract as backend. Publish only when the person you work for told you to in this session. A spec needs one active acceptance criterion; a design or contract waits for the published, current spec (EPIC_DOCUMENT_BLOCKED).',
    (db, p, a) => approveMcpEpicDocument(db, p, a.workspaceId, a),
  ),
  epic_document_discard: inWorkspace(
    'Discard a draft spec, design or contract',
    { epicId: text, documentId: text },
    ['epicId', 'documentId'],
    'Discard a draft epic document that should not go on (its owner: PM for the spec, tech lead for the design, backend for the contract). It cannot be published afterwards, and a new draft of the same kind may be written.',
    (db, p, a) => discardMcpEpicDocument(db, p, a.workspaceId, a),
  ),
  issue_delete: inWorkspace(
    'Delete epics, stories, tasks, bugs or tickets',
    {
      issueIds: { type: 'array', minItems: 1, maxItems: 50, items: text, description: 'Ids, keys, feature codes or ticket codes of what to delete.' },
      confirm: { type: 'string', description: 'The confirm value of the preview. Leave out to preview.' },
    },
    ['issueIds'],
    'Permanently delete issues with everything under them: an epic takes its stories, tickets, sub-tasks, documents, acceptance criteria and comments. Workspace owner only. It cannot be undone. First call without confirm: nothing is deleted and the answer lists what would go. Show that to the person you work for, and call again with the same issueIds and the confirm value only after they approve it in a later turn.',
    (db, p, a) => deleteMcpIssues(db, p, a.workspaceId, a),
  ),
  epic_document_delete: inWorkspace(
    'Delete specs, designs or contracts',
    {
      epicId: text,
      documentIds: { type: 'array', minItems: 1, maxItems: 50, items: text },
      confirm: { type: 'string', description: 'The confirm value of the preview. Leave out to preview.' },
    },
    ['epicId', 'documentIds'],
    'Permanently delete documents of an epic, approved ones included. Workspace owner only. It cannot be undone. A document goes only together with the live documents built from it (PLANNING_DOCUMENT_IN_USE names them). First call without confirm: nothing is deleted and the answer lists what would go. Show that to the person you work for, and call again with the confirm value only after they approve it in a later turn. To drop a draft and keep its record, use epic_document_discard.',
    (db, p, a) => deleteMcpEpicDocuments(db, p, a.workspaceId, a),
  ),
  epic_ui_design_approve: inWorkspace(
    'Approve the UI design of an epic',
    { epicId: text },
    ['epicId'],
    'As the PM, approve the screens attached to an epic, when the person you work for told you to. Needs at least one screen. This opens the frontend and mobile tickets.',
    (db, p, a) => approveMcpEpicUiDesign(db, p, a.workspaceId, a.epicId),
  ),
  issue_publish: inWorkspace(
    'Publish a draft issue',
    { issueId: text },
    ['issueId'],
    'As the PM or tech lead, make a draft epic, story or ticket visible to the whole project. A bug is visible from the start. Publishing again changes nothing.',
    (db, p, a) => publishMcpIssue(db, p, a.workspaceId, a.issueId),
  ),
  epic_ui_designs_read: inWorkspace('Read the UI design of an epic', { epicId: text }, ['epicId'], 'Read the screens of the UI design of an epic, whether the PM approved them, and whether they are stale because the spec was approved again.', (db, p, a) => readMcpEpicUiDesigns(db, p, a.workspaceId, a.epicId)),
  subtask_add: inWorkspace('Add a sub-task to a ticket', { ticketId: text, title: text, description: text, clientRequestId }, ['ticketId', 'title'], 'Add a step to a ticket you work on. It is assigned to you and shows right away. Move it with subtask_update_status. Sub-tasks never change the ticket scope.', (db, p, a) => addMcpSubtask(db, p, a.workspaceId, a)),
  product_flows_list: inWorkspace('List product flow diagrams', {}, [], 'List the project product flow diagrams with ids, names, diagramKind ("flowchart" | "sequence"), element counts, and versions.', (db, p, a) => listMcpProductFlows(db, p, a.workspaceId)),
  product_flow_read: inWorkspace('Read a product flow diagram', { flowId: text }, ['flowId'], 'Read one product flow diagram with its diagramKind, flowchart nodes/edges or sequence actors/steps, resolved epic/issue/API/sub-flow links, version, and Mermaid text.', (db, p, a) => readMcpProductFlow(db, p, a.workspaceId, a.flowId)),
  product_flow_save: inWorkspace(
    'Create or update a product flow diagram',
    {
      flowId: { type: 'string', description: 'Leave out to create a new flow. Provide it with version to update an existing flow (omitted fields stay unchanged).' },
      version: { type: 'integer', minimum: 1, description: 'Current version when updating an existing flow. Rejected with PRODUCT_FLOW_VERSION_CONFLICT if stale.' },
      name: text,
      description: text,
      diagramKind: { type: 'string', enum: ['flowchart', 'sequence'], description: 'Use "flowchart" for screen/API/decision graphs, or "sequence" for multi-actor process & lifeline diagrams.' },
      autoLayout: { type: 'string', enum: ['TB', 'LR'], description: 'Optional automatic layout for flowcharts ("TB" vertical top-to-bottom or "LR" horizontal left-to-right). Automatically applied if node x/y are omitted.' },
      nodes: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: text,
            kind: { type: 'string', enum: ['start', 'screen', 'decision', 'api', 'subflow', 'end'] },
            label: text,
            description: text,
            x: { type: 'number', description: 'Optional X coordinate. Omit or pass autoLayout to arrange automatically.' },
            y: { type: 'number', description: 'Optional Y coordinate. Omit or pass autoLayout to arrange automatically.' },
            epicId: { type: ['string', 'null'] },
            issueId: { type: ['string', 'null'] },
            requestId: { type: ['string', 'null'] },
            targetFlowId: { type: ['string', 'null'], description: 'Target product flow id for subflow drill-down links.' },
          },
          required: ['id', 'kind', 'label'],
        },
      },
      edges: {
        type: 'array',
        items: {
          type: 'object',
          properties: { id: text, from: text, to: text, label: text },
          required: ['id', 'from', 'to'],
        },
      },
      sequence: {
        type: ['object', 'null'],
        description: 'Sequence diagram data when diagramKind is "sequence".',
        properties: {
          actors: {
            type: 'array',
            items: { type: 'object', properties: { id: text, name: text }, required: ['id', 'name'] },
          },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: text,
                kind: { type: 'string', enum: ['note', 'message'], description: '"note" renders a phase banner spanning fromActorId..toActorId; "message" renders an arrow.' },
                label: text,
                fromActorId: text,
                toActorId: { type: 'string', description: 'Set equal to fromActorId for a self-call loop.' },
                style: { type: 'string', enum: ['solid', 'dashed'], description: '"solid" for requests/actions, "dashed" for responses/confirmations.' },
                epicId: { type: ['string', 'null'] },
                issueId: { type: ['string', 'null'] },
                requestId: { type: ['string', 'null'] },
                targetFlowId: { type: ['string', 'null'] },
              },
              required: ['id', 'kind', 'label', 'fromActorId', 'toActorId'],
            },
          },
        },
      },
      clientRequestId,
    },
    [],
    'Create or update a flowchart (with optional autoLayout TB/LR and subflow nodes) or sequence diagram (PM or tech lead only). Partial updates preserve omitted fields.',
    (db, p, a) => saveMcpProductFlow(db, p, a.workspaceId, a),
  ),
  product_flow_delete: inWorkspace(
    'Delete a product flow diagram',
    { flowId: { type: 'string', description: 'Id of the product flow to remove, from product_flows_list.' } },
    ['flowId'],
    'Permanently delete a product flow diagram from the project (PM or tech lead only).',
    (db, p, a) => deleteMcpProductFlow(db, p, a.workspaceId, a.flowId),
  ),
  project_read: inWorkspace('Read project settings', {}, [], 'Read the active project of the workspace: id, key, name, methodology mode (scrum or kanban), description, and product goal.', (db, p, a) => readMcpProject(db, p, a.workspaceId)),
  epic_tickets_list: inWorkspace('List tickets of an epic with member load', { epicId: { type: 'string', description: 'The epic id, key, or feature code such as AUTH-001.' } }, ['epicId'], 'List every ticket under an epic with its contract fields, readiness, dependencies, and the current workload (points and ticket count) of each member.', (db, p, a) => listMcpEpicTickets(db, p, a.workspaceId, a.epicId)),
  sprints_list: inWorkspace('List all sprints', {}, [], 'List every sprint of the project (planned, active, and closed) with their goals, start/end dates, and statuses for timeline and reporting context.', (db, p, a) => listMcpSprints(db, p, a.workspaceId)),
  wip_limits_list: inWorkspace('List board WIP limits', {}, [], 'Read the work-in-progress limits configured for each board column status.', (db, p, a) => listMcpWipLimits(db, p, a.workspaceId)),
  kanban_flow_metrics: inWorkspace('Read Kanban flow metrics', { days: { type: 'integer', minimum: 1, maximum: 365, description: 'Window in days (default 30).' } }, [], 'Read Kanban flow metrics for the project: cycle time, throughput, and WIP over the requested day window.', (db, p, a) => readMcpKanbanFlowMetrics(db, p, a.workspaceId, a.days)),
  sprint_burndown: inWorkspace('Read sprint burndown', { sprintId: text }, ['sprintId'], 'Read the daily remaining-points burndown series for one sprint.', (db, p, a) => readMcpSprintBurndown(db, p, a.workspaceId, a.sprintId)),
  sprint_report: inWorkspace('Read sprint report', { sprintId: text }, ['sprintId'], 'Read the completion and scope-change report for one sprint.', (db, p, a) => readMcpSprintReport(db, p, a.workspaceId, a.sprintId)),
  velocity_report: inWorkspace('Read velocity report', { limit: { type: 'integer', minimum: 1, maximum: 24, description: 'Number of recent closed sprints (default 6).' } }, [], 'Read committed vs completed points across recent closed sprints.', (db, p, a) => readMcpVelocityReport(db, p, a.workspaceId, a.limit)),
  issue_update: inWorkspace(
    'Update an issue',
    {
      issueId: { type: 'string', description: 'Issue id, key, feature code, or ticket code.' },
      title: text,
      description: text,
      acceptanceCriteria: text,
      points: { type: ['integer', 'null'], enum: [1, 2, 3, 5, 8, 13, null] },
      status: { type: 'string', enum: ['todo', 'in_progress', 'in_review', 'done'], description: 'For a ticket or bug: the assignee moves it up to in_review, the tech lead to done, and QA sends a bug back to todo.' },
      priority: { type: 'string', enum: ['low', 'medium', 'high', 'urgent'] },
      parentId: { type: ['string', 'null'] },
      assigneeId: { type: ['string', 'null'] },
      releaseId: { type: ['string', 'null'], description: 'Planned release id for story, task, or bug issues (PM or tech lead).' },
      startDate: { type: ['string', 'null'], description: 'Start date on the timeline (YYYY-MM-DD) or null to clear.' },
      dueDate: { type: ['string', 'null'], description: 'Due date on the timeline (YYYY-MM-DD) or null to clear.' },
    },
    ['issueId'],
    'Update an issue: the status of a ticket or bug, its assignee (tech lead, or QA for a bug), or its content (PM). Move a sub-task with subtask_update_status; featurePrefix stays human-only. An agent start of a ticket needs it Ready and planned (TICKET_NOT_READY, TICKET_PLAN_MISSING).',
    (db, p, a) => updateMcpIssue(db, p, a.workspaceId, a),
  ),
  checklist_delete: inWorkspace('Delete a checklist line', { issueId: text, itemId: text }, ['issueId', 'itemId'], 'Remove one line from the checklist of an issue assigned to this member.', (db, p, a) => deleteMcpChecklistItem(db, p, a.workspaceId, a.issueId, a.itemId)),
  releases_list: inWorkspace('List project releases', {}, [], 'List every release of the project with its status ("planned" | "released" | "archived"), targetDate, releasedAt, issue/points progress, and checklist counts.', (db, p, a) => listMcpReleases(db, p, a.workspaceId)),
  release_reopen: inWorkspace('Reopen a released release', { releaseId: text }, ['releaseId'], 'Move a released release back to planned, clearing releasedAt (PM or tech lead).', (db, p, a) => reopenMcpRelease(db, p, a.workspaceId, a.releaseId)),
  release_archive: inWorkspace('Archive a release', { releaseId: text }, ['releaseId'], 'Archive a release so it leaves the active list (PM or tech lead).', (db, p, a) => archiveMcpRelease(db, p, a.workspaceId, a.releaseId)),
  release_notes_generate: inWorkspace('Generate release notes', { releaseId: text }, ['releaseId'], 'Write the release notes of a release in Markdown from the issues linked to it (PM or tech lead). Replaces the notes that were there.', (db, p, a) => generateMcpReleaseNotes(db, p, a.workspaceId, a.releaseId)),
  issue_activity_read: inWorkspace('Read the activity of an issue', { issueId: text }, ['issueId'], 'Read the recent activity of an issue or ticket: who changed what and when, newest first. Only members who can see the issue.', (db, p, a) => readMcpIssueActivity(db, p, a.workspaceId, a.issueId)),
  sprint_create: inWorkspace(
    'Plan a sprint',
    { name: text, goal: { type: 'string', description: 'The sprint goal, up to 5000 characters.' }, startsOn: { type: 'string', description: 'First day (YYYY-MM-DD).' }, endsOn: { type: 'string', description: 'Last day (YYYY-MM-DD).' }, clientRequestId },
    ['name', 'startsOn', 'endsOn'],
    'Plan a sprint with its name, goal and dates (PM or tech lead). Not in a Kanban project.',
    (db, p, a) => createMcpSprint(db, p, a.workspaceId, a),
  ),
  sprint_update: inWorkspace(
    'Change a sprint',
    { sprintId: text, name: text, goal: { type: 'string' }, startsOn: { type: 'string' }, endsOn: { type: 'string' } },
    ['sprintId'],
    'Change the name, goal or dates of a planned or active sprint (PM or tech lead). Fields left out keep their value.',
    (db, p, a) => updateMcpSprint(db, p, a.workspaceId, a),
  ),
  sprint_add_item: inWorkspace(
    'Put a ticket or item in a sprint',
    { sprintId: text, issueId: text, overrideReason: { type: 'string', description: 'Required to add an item the sprint rules would refuse, such as a ticket that is not Ready.' } },
    ['sprintId', 'issueId'],
    'Add a published issue to a sprint (PM or tech lead). A ticket that is not startable needs an overrideReason, as in the web app.',
    (db, p, a) => addMcpSprintItem(db, p, a.workspaceId, a),
  ),
  sprint_remove_item: inWorkspace('Take an item out of a sprint', { sprintId: text, issueId: text }, ['sprintId', 'issueId'], 'Take an issue out of a sprint (PM or tech lead).', (db, p, a) => removeMcpSprintItem(db, p, a.workspaceId, a)),
  sprint_start: inWorkspace('Start a sprint', { sprintId: text }, ['sprintId'], 'Start a planned sprint (PM or tech lead). Only one sprint runs at a time, and every ticket in it must be Ready or overridden.', (db, p, a) => startMcpSprint(db, p, a.workspaceId, a.sprintId)),
  sprint_close: inWorkspace(
    'Close a sprint',
    { sprintId: text, carryTo: { type: 'string', description: 'The sprint that takes the unfinished items.' } },
    ['sprintId', 'carryTo'],
    'Close the running sprint (PM or tech lead). Items not done move to the sprint named in carryTo.',
    (db, p, a) => closeMcpSprint(db, p, a.workspaceId, a),
  ),
  wip_limit_set: inWorkspace(
    'Set the work-in-progress limit of a column',
    { status: { type: 'string', description: 'The column status, such as in_progress.' }, limit: { type: ['integer', 'null'], minimum: 1, description: 'The limit, or null to remove it.' } },
    ['status', 'limit'],
    'Set or remove the WIP limit of a board column (PM or tech lead). A limit warns and never blocks a card.',
    (db, p, a) => setMcpWipLimit(db, p, a.workspaceId, a),
  ),
  backlog_rank: inWorkspace(
    'Move a backlog item',
    { issueId: text, afterId: { type: 'string', description: 'The item directly above it.' }, beforeId: { type: 'string', description: 'The item directly below it.' } },
    ['issueId'],
    'Place a backlog item between two others (PM or tech lead). Give afterId, beforeId, or both.',
    (db, p, a) => rankMcpBacklogItem(db, p, a.workspaceId, a),
  ),
  project_settings_update: inWorkspace(
    'Change the project settings',
    { key: { type: 'string', description: 'The project key, such as AUTH.' }, mode: { type: 'string', enum: ['scrum', 'kanban'] }, productGoal: { type: 'string' } },
    [],
    'Change the project key, the mode, or the product goal (PM only). Switching to Kanban needs no running sprint.',
    (db, p, a) => updateMcpProjectSettings(db, p, a.workspaceId, a),
  ),
  project_member_disciplines_set: inWorkspace(
    'Set the disciplines of a project member',
    { userId: text, disciplines: { type: 'array', items: { type: 'string', enum: [...PROJECT_DISCIPLINES] }, uniqueItems: true, description: 'Every discipline the member holds on this project. Replaces the current ones.' } },
    ['userId', 'disciplines'],
    'Set every project discipline of a member, such as backend or qa (PM only). Replaces the current set; an empty list removes all.',
    (_db, p, a, ctx) => setMcpMemberDisciplines(ctx, p, a.workspaceId, a),
  ),
  notifications_mark_all_read: inWorkspace('Mark every notification read', {}, [], 'Mark all of your notifications as read once you have handled them.', (db, p, a) => people.markMcpNotificationsRead(db, p, a.workspaceId)),
  planning_comment_resolve: inWorkspace('Resolve a planning comment', { commentId: text }, ['commentId'], 'Resolve a planning comment: its author or the PM does it, once the question is answered.', (db, p, a) => people.resolveMcpPlanningComment(db, p, a.workspaceId, a.commentId)),
  member_add: inWorkspace('Add a member to the workspace', { userId: text, role: roleEnum }, ['userId', 'role'], 'Add a person who already has an account to this workspace (owner only). They can use the workspace at once.', (_db, p, a, ctx) => people.addMcpMember(ctx, p, a.workspaceId, a)),
  member_role_set: inWorkspace('Change a member role', { userId: text, role: roleEnum }, ['userId', 'role'], 'Change a member between editor and viewer (owner only). The owner role cannot be changed.', (_db, p, a, ctx) => people.changeMcpMemberRole(ctx, p, a.workspaceId, a)),
  member_remove: inWorkspace('Remove a member from the workspace', { userId: text }, ['userId'], 'Remove a member (owner only), or leave the workspace yourself. The owner cannot leave.', (_db, p, a, ctx) => people.removeMcpMember(ctx, p, a.workspaceId, a)),
  invite_create: inWorkspace(
    'Invite someone to the workspace by email',
    { email: text, role: roleEnum },
    ['email', 'role'],
    'Invite a person by email as editor or viewer (owner only). The email carries the join link; the answer does not include it.',
    (_db, p, a, ctx) => people.createMcpInvite(ctx, p, a.workspaceId, a),
  ),
  invite_cancel: inWorkspace('Cancel a workspace invite', { inviteId: text }, ['inviteId'], 'Cancel an invite that has not been used yet (owner only).', (_db, p, a, ctx) => people.cancelMcpInvite(ctx, p, a.workspaceId, a.inviteId)),
  admin_users_list: outsideWorkspace('List users (app admin)', { search: text, ...pageProps }, [], 'List the accounts of the app, searchable by email or name (app admin only).', (db, p, a) => people.listMcpAdminUsers(db, p, a)),
  admin_user_set_app_admin: outsideWorkspace('Give or take the app admin role (app admin)', { userId: text, isAdmin: { type: 'boolean' } }, ['userId', 'isAdmin'], 'Make a user an app admin or remove it (app admin only). An admin cannot change their own status.', (db, p, a) => people.setMcpAppAdmin(db, p, a)),
  admin_user_roles_set: outsideWorkspace('Set the roles of a user (app admin)', { userId: text, roles: { type: 'array', items: text } }, ['userId', 'roles'], 'Replace the app roles of a user with the given role ids (app admin only).', (db, p, a) => people.setMcpUserRoles(db, p, a)),
  admin_user_invite: outsideWorkspace('Invite a new account (app admin)', { email: text }, ['email'], 'Invite a person to create an account (app admin only). The email carries the link; the answer does not include it.', (_db, p, a, ctx) => people.inviteMcpUser(ctx, p, a)),
  admin_user_invite_cancel: outsideWorkspace('Cancel an account invite (app admin)', { inviteId: text }, ['inviteId'], 'Cancel an account invite that has not been used (app admin only).', (db, p, a) => people.cancelMcpUserInvite(db, p, a)),
  admin_user_invites_list: outsideWorkspace('List account invites (app admin)', pageProps, [], 'List the pending account invites (app admin only).', (db, p, a) => people.listMcpUserInvites(db, p, a)),
  admin_roles_list: outsideWorkspace('List the app role master (app admin)', {}, [], 'List the app roles that can be given to users (app admin only).', (db, p) => people.listMcpUserRoles(db, p)),
  admin_role_create: outsideWorkspace('Create an app role (app admin)', { name: text }, ['name'], 'Create an app role that users can be given (app admin only).', (db, p, a) => people.createMcpUserRole(db, p, a)),
  admin_role_delete: outsideWorkspace('Delete an app role (app admin)', { roleId: text }, ['roleId'], 'Delete an app role that no user holds (app admin only).', (db, p, a) => people.deleteMcpUserRole(db, p, a)),
  admin_workspaces_list: outsideWorkspace('List every workspace (app admin)', { search: text, ...pageProps }, [], 'List all workspaces of the app, searchable by name (app admin only).', (db, p, a) => people.listMcpAdminWorkspaces(db, p, a)),
  admin_mcp_keys_list: outsideWorkspace('List every MCP key (app admin)', { q: text, ...pageProps }, [], 'List MCP keys of all accounts, searchable by name or owner (app admin only).', (db, p, a) => people.listMcpAdminKeys(db, p, a)),
  admin_mcp_key_revoke: outsideWorkspace('Revoke any MCP key (app admin)', { keyId: text }, ['keyId'], 'Revoke an MCP key of any account (app admin only).', (db, p, a) => people.revokeMcpAdminKey(db, p, a)),
  sessions_list: outsideWorkspace('List your sessions', {}, [], 'List your own signed-in sessions: the web browsers and desktop apps. Tokens are never shown.', (db, p) => account.listMcpSessions(db, p)),
  session_revoke: outsideWorkspace('Sign out one of your sessions', { sessionId: text }, ['sessionId'], 'Sign out one of your own sessions by its id from sessions_list. The MCP keys stay active.', (db, p, a) => account.revokeMcpSession(db, p, a.sessionId)),
  me_name_set: outsideWorkspace('Change your name', { name: text }, ['name'], 'Change the name shown for your account in every workspace.', (db, p, a) => account.setMcpMyName(db, p, a.name)),
  apps_list: inWorkspace('List the linked apps', {}, [], 'Read which DBDesign and Stitchkit projects this workspace is linked to, and whether you can use them.', (_db, p, a, ctx) => account.listMcpLinkedApps(ctx, p, a.workspaceId)),
  app_projects_available: inWorkspace('List app projects to link', { app: { type: 'string', enum: ['dbdesign'] } }, ['app'], 'List DBDesign projects that are not linked to this workspace yet (owner only). Stitchkit projects belong to their workspace and are never linked.', (_db, p, a, ctx) => account.listMcpAvailableAppProjects(ctx, p, a.workspaceId, a.app)),
  app_project_link: inWorkspace('Link an app project', { app: { type: 'string', enum: ['dbdesign'] }, appProjectId: text }, ['app', 'appProjectId'], 'Link a DBDesign project to this workspace (owner only). The project must be one your app account can open.', (_db, p, a, ctx) => account.linkMcpAppProject(ctx, p, a.workspaceId, a)),
  app_project_unlink: inWorkspace('Unlink an app project', { linkId: text }, ['linkId'], 'Remove a link between this workspace and an app project (owner only). The app project itself is kept.', (_db, p, a, ctx) => account.unlinkMcpAppProject(ctx, p, a.workspaceId, a.linkId)),
  workspace_dbdesign_create: inWorkspace('Create the workspace DBDesign project', { name: text }, ['name'], 'Create a DBDesign project for this workspace and link it (owner only).', (_db, p, a, ctx) => account.createMcpDbdesignWorkspace(ctx, p, a.workspaceId, a.name)),
  workspace_dbdesign_trash: inWorkspace('Move the workspace DBDesign project to trash', {}, [], 'Soft delete the workspace DBDesign project (owner only). It can be restored with workspace_dbdesign_restore.', (_db, p, a, ctx) => account.setMcpDbdesignWorkspaceTrashed(ctx, p, a.workspaceId, 'workspace_dbdesign_trash')),
  workspace_dbdesign_restore: inWorkspace('Restore the workspace DBDesign project', {}, [], 'Restore the workspace DBDesign project from trash (owner only).', (_db, p, a, ctx) => account.setMcpDbdesignWorkspaceTrashed(ctx, p, a.workspaceId, 'workspace_dbdesign_restore')),
  kit_items_list: inWorkspace('List agent kit items', { kind: kitKind, role: kitRole }, [], 'List the published kit items that apply in the workspace, without their files: rules, skills, workflows and stacks, with the app defaults replaced by the workspace\'s own items of the same name. Drafts are not listed. source says which: global, override, or workspace. Filter with kind and role.', (db, p, a) => kit.listMcpKit(db, p, a)),
  kit_bundle: inWorkspace('Read one role\'s kit', { role: kitRole, version: { type: 'integer', minimum: 1, description: 'An older version to read, from kit_version_check. Omit for the latest.' } }, ['role'], 'Read the files that install one role: its AGENTS.md and rules.md, common\'s rules, and every skill and workflow of the role, with their files as the workspace sees them. The picked stacks come in the stacks field with their rules.md. They are not installed: read their other files, listed in more, with kit_stack_read. Only published content.', (db, p, a) => kit.bundleMcpKit(db, p, a)),
  kit_stack_read: inWorkspace(
    'Read a picked stack',
    { role: kitRole, name: kitName, path: { type: 'string', description: 'A file the stack lists under more in kit_bundle, such as references/API-CONTRACTS.md. Omit for rules.md.' } },
    ['role', 'name'],
    'Read one stack the workspace picked for a role: its rules.md, or one of its other files by path. Only published content.',
    (db, p, a) => kit.readMcpKitStack(db, p, a),
  ),
  kit_version_check: inWorkspace('Check kit versions', { installed: { type: 'object', additionalProperties: { type: 'integer', minimum: 1 }, description: 'The version installed for each role, by role name, such as {"backend": 3}.' } }, [], 'Compare the versions installed for each role with the latest published version in the workspace. Call at the start of a session and tell the person when updateAvailable is true.', (db, p, a) => kit.versionCheckMcpKit(db, p, a)),
  kit_item_save: outsideWorkspace(
    'Publish an agent kit item',
    { scope: kitScope, workspaceId: { type: 'string', description: 'Workspace id from workspaces_list. Required when scope is workspace.' }, kind: { ...kitKind, description: 'role for a role\'s AGENTS.md, rules.md, and rules/ files, skill, or workflow. stack for rules.md and optional references/ files that add to the roles in appliesTo (scope global, role common).' }, role: kitRole, name: kitName, files: kitFiles, appliesTo: { type: 'array', items: kitRole, description: 'For a stack: the roles it adds its rules to.' } },
    ['scope', 'kind', 'role', 'name', 'files'],
    'Create or replace a kit item. scope global sets the app default (app admin only). scope workspace sets the workspace\'s own item (workspace owner only); a name that matches a default replaces it in this workspace. The SKILL.md frontmatter names the item and gives its description, steps and uses.',
    (db, p, a) => kit.saveMcpKitItem(db, p, a),
  ),
  knowledge_read: inWorkspace('Read project knowledge', { slug: knowledgeSlugProp, version: { type: 'integer', minimum: 1, description: 'An older version of the page, from knowledge_history.' } }, [], 'Without slug, list the written knowledge pages with their summaries and what you may write (canWrite). With slug, read one page with its version and Markdown body.', (db, p, a) => knowledge.readMcpKnowledge(db, p, a)),
  knowledge_export: inWorkspace('Export project knowledge', {}, [], 'Read all knowledge as Markdown files by path: INDEX.md, the written pages, the published specs and contracts, product flows and the API request list. version changes when any of them does. The command restriflow knowledge pull writes these files into a repository.', (db, p, a) => knowledge.exportMcpKnowledge(db, p, a)),
  knowledge_history: inWorkspace('Read the history of a knowledge page', { slug: knowledgeSlugProp }, ['slug'], 'List who saved each version of a knowledge page and when. Read an old one with knowledge_read and version.', (db, p, a) => knowledge.historyMcpKnowledge(db, p, a)),
  knowledge_save: inWorkspace(
    'Save a knowledge page',
    {
      slug: knowledgeSlugProp,
      title: { type: 'string', maxLength: 180 },
      summary: { type: 'string', maxLength: 300, description: 'One line for INDEX.md saying when to open the page.' },
      category: { type: 'string', enum: [...KNOWLEDGE_CATEGORIES] },
      area: { type: 'string', enum: [...KNOWLEDGE_AREAS], description: 'Only for an architecture page. Frontend and mobile engineers write their own area only.' },
      body: { type: 'string', maxLength: 50000, description: 'Markdown. Never put a secret, a token or a password here.' },
      expectedVersion: { type: 'integer', minimum: 1, description: 'The version you read. Required when the page exists.' },
    },
    ['slug', 'title', 'summary', 'category', 'body'],
    'Create or replace a knowledge page. It is live at once, with no approval, so save only what the person asked you to publish: show them the text first. The PM, tech lead and backend write any page.',
    (db, p, a) => knowledge.saveMcpKnowledge(db, p, a),
  ),
  knowledge_delete: inWorkspace('Delete a knowledge page', { slug: knowledgeSlugProp }, ['slug'], 'Remove a knowledge page. Its history is kept, and saving the same slug brings it back. Delete only when the person asks.', (db, p, a) => knowledge.deleteMcpKnowledge(db, p, a)),
  kit_item_delete: outsideWorkspace(
    'Remove an agent kit item',
    { scope: kitScope, workspaceId: { type: 'string', description: 'Workspace id from workspaces_list. Required when scope is workspace.' }, name: kitName },
    ['scope', 'name'],
    'Remove a kit item. scope global removes the app default (app admin only). scope workspace removes the workspace\'s own item (workspace owner only), and a default it replaced applies again. Confirm with the person first.',
    (db, p, a) => kit.deleteMcpKitItem(db, p, a),
  ),
  release_read: inWorkspace('Read a project release', { releaseId: text }, ['releaseId'], 'Read one release with its checklist items, Markdown releaseNotes, and full list of linked work issues.', (db, p, a) => readMcpRelease(db, p, a.workspaceId, a.releaseId)),
  release_save: inWorkspace(
    'Create or update a project release',
    {
      releaseId: { type: 'string', description: 'Leave out to create a new planned release. Provide it to update an existing release.' },
      name: { type: 'string', description: 'Unique release name in the project (e.g. "v1.4.0" or "2026-11 Launch").' },
      description: text,
      targetDate: { type: ['string', 'null'], description: 'Optional planned release date (YYYY-MM-DD).' },
      withStarterChecklist: { type: 'boolean', description: 'When creating, populate 3 starter go-live checklist items (default true).' },
      checklist: {
        type: 'array',
        items: {
          type: 'object',
          properties: { id: text, title: text, done: { type: 'boolean' } },
          required: ['id', 'title', 'done'],
        },
      },
      releaseNotes: { type: 'string', description: 'Editable Markdown release notes.' },
      generateNotes: { type: 'boolean', description: 'Set true when updating to regenerate releaseNotes from completed issues in the release.' },
      action: { type: 'string', enum: ['reopen', 'archive'], description: 'Optional status transition ("reopen" back to planned, or "archive").' },
      clientRequestId,
    },
    [],
    'Create a release or update its metadata, checklist, Markdown releaseNotes, or reopen/archive status (PM or tech lead only).',
    (db, p, a) => saveMcpRelease(db, p, a.workspaceId, a),
  ),
  release_assign_issues: inWorkspace(
    'Assign or unassign issues on a planned release',
    {
      releaseId: text,
      addIssueIds: { type: 'array', items: text, description: 'Work issue ids (story/task/bug) to include in the release.' },
      removeIssueIds: { type: 'array', items: text, description: 'Issue ids to remove from the release.' },
      addFromSprintId: { type: 'string', description: 'Bulk-assign every story/task/bug currently in the given sprint.' },
      addFromEpicId: { type: 'string', description: 'Bulk-assign every story/task/bug under the given epic.' },
    },
    ['releaseId'],
    'Add or remove work issues from a planned release, including bulk assignment from a sprint or epic (PM or tech lead only). Refused once released.',
    (db, p, a) => assignMcpReleaseIssues(db, p, a.workspaceId, a),
  ),
  release_publish: inWorkspace(
    'Mark a release as released',
    {
      releaseId: text,
      incompleteAction: { type: 'string', enum: ['keep', 'unassign', 'move'], description: 'How to handle issues not in Done: "keep" (default), "unassign", or "move" to another planned release.' },
      targetReleaseId: { type: ['string', 'null'], description: 'Required when incompleteAction is "move": destination planned release id.' },
    },
    ['releaseId'],
    'Publish a planned release as released, setting releasedAt, optionally generating empty releaseNotes, and handling incomplete issues (PM or tech lead only).',
    (db, p, a) => publishMcpRelease(db, p, a.workspaceId, a),
  ),
  release_delete: inWorkspace(
    'Delete a project release',
    { releaseId: text },
    ['releaseId'],
    'Permanently delete a release and unassign its issues (PM or tech lead only).',
    (db, p, a) => deleteMcpRelease(db, p, a.workspaceId, a.releaseId),
  ),
  notifications_mark_read: {
    title: 'Mark notifications read',
    description: 'Mark notifications as read, by id or all at once, after you handled them.',
    properties: { ids: { type: 'array', items: text, maxItems: 50 }, all: { type: 'boolean' } },
    required: [],
    run: (db, p, a) => markMcpNotificationsRead(db, p, { ids: a.ids, all: a.all }),
  },
}

function annotationsFor(name: McpTool) {
  if (isReadTool(name)) return { readOnlyHint: true, openWorldHint: false }
  return { readOnlyHint: false, destructiveHint: DESTRUCTIVE.has(name), idempotentHint: IDEMPOTENT.has(name), openWorldHint: false }
}

function rpcResponse(value: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
}

function errorResponse(id: RpcRequest['id'], code: number, message: string, { status = 200, data, headers }: { status?: number; data?: unknown; headers?: Record<string, string> } = {}): Response {
  return rpcResponse({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data === undefined ? {} : { data }) } }, status, headers)
}

// The text block keeps the plain JSON for older clients. structuredContent must be an object, so a list is wrapped.
function textResult(value: unknown, isError = false): CallToolResult {
  const content = [{ type: 'text' as const, text: JSON.stringify(value) }]
  if (isError) return { content, isError }
  return { content, structuredContent: isRecord(value) ? value : Array.isArray(value) ? { items: value } : { value }, isError }
}

async function authenticate(ctx: AppContext, request: Request, id: RpcRequest['id']): Promise<McpPrincipal | Response> {
  try {
    return await authenticateMcpKey(ctx.db, bearerToken(request))
  } catch (error) {
    if (!(error instanceof AppError)) throw error
    return errorResponse(id, RPC.unauthorized, error.message, { status: error.status, data: { code: error.code }, headers: { 'WWW-Authenticate': 'Bearer realm="restriflow", error="invalid_token"' } })
  }
}

// Older clients send only the protocol version, and an unknown one falls back to the first supported version.
function initializeParams(params: Args): Args {
  const requested = params.protocolVersion
  return {
    ...params,
    protocolVersion: typeof requested === 'string' && SUPPORTED_VERSIONS.includes(requested) ? requested : LATEST_PROTOCOL_VERSION,
    clientInfo: isRecord(params.clientInfo) ? params.clientInfo : { name: 'client', version: '0' },
    capabilities: isRecord(params.capabilities) ? params.capabilities : {},
  }
}

export async function handleMcpRequest(ctx: AppContext, request: Request, method: string): Promise<Response> {
  if (method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse(null, RPC.parse, 'Invalid JSON.')
  }
  if (!isRecord(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string') return errorResponse(null, RPC.invalidRequest, 'Invalid request.')
  const rpc = body as RpcRequest
  const id = rpc.id ?? null
  const version = request.headers.get('MCP-Protocol-Version')
  if (version && !SUPPORTED_VERSIONS.includes(version)) return errorResponse(id, RPC.invalidRequest, `Unsupported protocol version ${version}.`, { status: 400, data: { supported: SUPPORTED_VERSIONS } })

  const principal = await authenticate(ctx, request, id)
  if (principal instanceof Response) return principal
  if (!ctx.limiter.hit(`mcp:${principal.keyId}`, MCP_CALLS_PER_MINUTE, 60_000)) {
    const limited = new AppError('MCP_RATE_LIMITED')
    return errorResponse(id, RPC.rateLimited, limited.message, { status: limited.status, data: { code: limited.code }, headers: { 'Retry-After': '60' } })
  }
  // A notification has no id and never gets an answer.
  if (!('id' in body)) return new Response(null, { status: 202, headers: { 'Cache-Control': 'no-store' } })
  const server = await mcpServerFor(ctx, principal)
  if (rpc.method === 'initialize') body = { ...(body as Args), params: initializeParams(isRecord(rpc.params) ? rpc.params : {}) }
  // createMcpHandler serves both eras statelessly: 2026-07-28 from the _meta envelope, and 2025-era clients through initialize.
  const handler = createMcpHandler(() => server)
  try {
    // Older clients send only application/json, which the SDK refuses with 406. The body is already read, so the request is rebuilt from it.
    const headers = new Headers(request.headers)
    headers.set('Accept', 'application/json, text/event-stream')
    const forwarded = new Request(request.url, { method: 'POST', headers, body: JSON.stringify(body) })
    return await asJsonResponse(await handler.fetch(forwarded, { parsedBody: body }), rpc.id ?? null)
  } finally {
    await server.close()
  }
}

// The SDK may answer a request as a server-sent event stream. The portal answers with one JSON object, as before, so every client
// that reads JSON keeps working. The message with the request's id is the answer; anything else in the stream is dropped.
async function asJsonResponse(response: Response, id: RpcRequest['id']): Promise<Response> {
  if (!(response.headers.get('content-type') ?? '').includes('text/event-stream')) return response
  const events = (await response.text()).split(/\r?\n\r?\n/)
  for (const event of events) {
    const data = event.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n')
    if (!data) continue
    let message: unknown
    try {
      message = JSON.parse(data)
    } catch {
      continue
    }
    if (isRecord(message) && message.id === id && ('result' in message || 'error' in message)) {
      return new Response(JSON.stringify(message), { status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
    }
  }
  return response
}

async function runTool(ctx: AppContext, principal: McpPrincipal, tool: McpTool, args: Args, replayId: string | null): Promise<unknown> {
  try {
    const result = await tools[tool].run(ctx.db, principal, args, ctx)
    if (replayId) await saveMcpReplay(ctx.db, principal.keyId, tool, replayId, result)
    return result
  } catch (error) {
    if (replayId) await releaseMcpReplay(ctx.db, principal.keyId, tool, replayId)
    throw error
  }
}

// DBDesign and Stitchkit tools, offered through this endpoint so an agent keeps one portal key. Each call is sent to the
// app with a 60-second service token for the member, so the app applies the member's own access there too.
// Stitchkit tool names get a stitchkit_ prefix. DBDesign tools already start with dbdesign_.
const APP_PREFIX: Record<AppName, string> = { dbdesign: '', stitchkit: 'stitchkit_' }
const APP_LABEL: Record<AppName, string> = { dbdesign: 'DBDesign', stitchkit: 'Stitchkit' }
// Projects are created, removed, and shared in the app itself, then linked to the workspace by its owner.
export const BLOCKED_APP_TOOLS = new Set([
  'dbdesign_project_create',
  'dbdesign_project_trash',
  'dbdesign_project_restore',
  'dbdesign_projects_trash',
  'dbdesign_project_invite',
  'stitchkit_create_project',
  'stitchkit_duplicate_project',
])
// Comments are open to every member who can read the app; the other Stitchkit changes need edit rights.
const COMMENT_APP_TOOLS = new Set(['stitchkit_add_comment', 'stitchkit_reply_comment'])
const APP_TOOLS_TTL_MS = 5 * 60_000
type AppTool = { name: string; title?: string; description?: string; inputSchema?: { properties?: Record<string, unknown>; required?: string[] }; annotations?: Record<string, unknown> }
const appToolCache = new Map<AppName, { at: number; tools: AppTool[] }>()

function appOfTool(name: string): AppName | null {
  if (name.startsWith('dbdesign_')) return 'dbdesign'
  if (name.startsWith('stitchkit_')) return 'stitchkit'
  return null
}

// Only a good answer is cached. A failed answer is never stored, so the next list asks the app again.
async function appToolsOf(ctx: AppContext, app: AppName, principal: McpPrincipal): Promise<AppTool[]> {
  const cached = appToolCache.get(app)
  if (cached && Date.now() - cached.at < APP_TOOLS_TTL_MS) return cached.tools
  // restri-ui wants a workspace on every token. The tool list is the same in every workspace, so a workspace no one is in
  // (portal ids are UUIDs) with the read-only member role is named here.
  const actor = await appActorOf(ctx.db, principal.userId)
  if (app === 'stitchkit') actor.workspace = { id: '_', role: 'member', uiUx: false }
  const answer = await ctx.apps.mcp(app, actor, 'tools/list', {})
  const listed = (answer.result as { tools?: unknown } | undefined)?.tools
  if (answer.error || !Array.isArray(listed)) throw new AppError('APP_UNAVAILABLE')
  const tools = listed as AppTool[]
  appToolCache.set(app, { at: Date.now(), tools })
  return tools
}

// Tests start from an empty cache, so one test's app answers do not leak into another.
export function resetAppToolCacheForTests(): void {
  appToolCache.clear()
}

async function appToolList(ctx: AppContext, principal: McpPrincipal) {
  const listed = []
  const access = await appRolesOf(ctx.db, principal.userId)
  for (const app of APPS) {
    if (!ctx.apps.enabled(app) || access[app] === 'none') continue
    let tools: AppTool[]
    try {
      tools = await appToolsOf(ctx, app, principal)
    } catch (error) {
      // An app that is down leaves the portal tools working. Its tools come back on the next list.
      if (!(error instanceof AppError)) throw error
      ctx.logger.warn('mcp.app_tools_unavailable', { app, code: error.code })
      continue
    }
    for (const tool of tools) {
      const name = `${APP_PREFIX[app]}${tool.name}`
      if (BLOCKED_APP_TOOLS.has(name)) continue
      // Changes are listed only to the members the app gives edit rights (Stitchkit: UI/UX).
      if (!tool.annotations?.readOnlyHint && !COMMENT_APP_TOOLS.has(name) && access[app] !== 'editor') continue
      listed.push({
        name,
        title: `${APP_LABEL[app]}: ${tool.title ?? tool.name}`,
        description: `${tool.description ?? ''} Needs workspaceId, and a project linked to that workspace under Design.`.trim(),
        inputSchema: {
          type: 'object',
          properties: { workspaceId, ...(tool.inputSchema?.properties ?? {}) },
          required: ['workspaceId', ...(tool.inputSchema?.required ?? []).filter((field) => field !== 'workspaceId')],
        },
        annotations: { ...(tool.annotations ?? {}), openWorldHint: true },
      })
    }
  }
  return listed
}

async function callAppTool(ctx: AppContext, principal: McpPrincipal, name: string, args: Args): Promise<unknown> {
  const app = appOfTool(name) as AppName
  const forwarded = { ...args }
  try {
    if (!ctx.apps.enabled(app)) throw new AppError('APP_NOT_CONFIGURED')
    if (BLOCKED_APP_TOOLS.has(name)) throw new AppError('MCP_PERMISSION_DENIED')
    const tools = await appToolsOf(ctx, app, principal)
    const readOnly = tools.find((tool) => `${APP_PREFIX[app]}${tool.name}` === name)?.annotations?.readOnlyHint === true
    const workspaceId = await requireAppWorkspace(ctx.db, principal, app, forwarded.workspaceId, !readOnly && !COMMENT_APP_TOOLS.has(name))
    // A DBDesign tool that names a project may only touch a project linked to this workspace. Stitchkit projects belong
    // to one workspace in restri-ui, which refuses any id outside the workspace named in the token.
    if (app === 'dbdesign' && typeof forwarded.projectId === 'string' && !(await findAppLink(ctx.db, workspaceId, app, forwarded.projectId))) throw new AppError('APP_PROJECT_NOT_LINKED')
    delete forwarded.workspaceId
    // DBDesign members come from the workspace roles, so the member's own account is the actor.
    const actor = app === 'stitchkit' ? await stitchkitActorOf(ctx.db, principal.userId, workspaceId) : await appActorOf(ctx.db, principal.userId)
    const answer = await ctx.apps.mcp(app, actor, 'tools/call', { name: name.slice(APP_PREFIX[app].length), arguments: forwarded })
    if (answer.error) return textResult({ code: 'APP_TOOL_FAILED', error: answer.error.message }, true)
    return answer.result
  } catch (error) {
    if (error instanceof AppError) return textResult({ code: error.code, error: error.message }, true)
    throw error
  }
}

// The services check their own arguments and answer with their own messages, so the SDK only needs the shape of each tool.
function passThroughSchema(jsonSchema: Record<string, unknown>): StandardSchemaWithJSON<unknown> {
  const standard = {
    version: 1,
    vendor: 'restriflow',
    validate: (value: unknown) => ({ value }),
    jsonSchema: { input: () => jsonSchema, output: () => jsonSchema },
  }
  return { '~standard': standard } as unknown as StandardSchemaWithJSON<unknown>
}

// The tools this key may use, as they are listed. Calls to others are still answered, with the permission refusal.
function toolList(principal: McpPrincipal) {
  return principal.tools
    .filter((name) => name in tools)
    .map((name) => ({ name, title: tools[name].title, description: tools[name].description, inputSchema: inputSchemaOf(name), annotations: annotationsFor(name) }))
}

// The portal's tools as the MCP catalog page lists them. roles names who gets the tool by default: every member, or a key role.
export function portalToolCatalog() {
  return (Object.keys(tools) as McpTool[]).map((name) => {
    const roles = [
      ...(toolsForRoles([]).includes(name) ? ['member'] : []),
      ...MCP_KEY_ROLES.filter((role) => defaultToolsFor(role).includes(name) && !toolsForRoles([]).includes(name)),
    ]
    return { name, title: tools[name].title, description: tools[name].description, inputSchema: inputSchemaOf(name), annotations: annotationsFor(name), roles }
  })
}

function inputSchemaOf(tool: McpTool): Record<string, unknown> {
  return { type: 'object', properties: tools[tool].properties, required: tools[tool].required, additionalProperties: false }
}

type ToolOutcome = { value: unknown; isError: boolean }

// One portal tool call: the guide check, the replay of a retried write, the run, and the broadcast after a write.
async function runToolCall(ctx: AppContext, principal: McpPrincipal, tool: McpTool, args: Args): Promise<ToolOutcome> {
  const write = MCP_WRITES[tool]
  // The playbook is the agent's mandatory context. A refused write carries it, and reading it here counts.
  if (write && principal.tools.includes(tool) && !guideIsFresh(principal)) {
    const error = new AppError('MCP_GUIDE_REQUIRED')
    return { value: { code: error.code, error: error.message, guide: await readMcpGuide(ctx.db, principal) }, isError: true }
  }
  // shortcut: replay cache keys on mcp_keys(id); skip for CLI sessions until replays drop the FK
  const replayId = principal.kind !== 'session' && REPLAYABLE.has(tool) && typeof args.clientRequestId === 'string' && args.clientRequestId.length > 0 && args.clientRequestId.length <= 100 ? args.clientRequestId : null
  try {
    if (replayId && !(await reserveMcpReplay(ctx.db, principal.keyId, tool, replayId))) {
      const stored = await findMcpReplay(ctx.db, principal.keyId, tool, replayId)
      if (!stored) throw new AppError('MCP_REQUEST_IN_PROGRESS')
      return { value: stored.result, isError: false }
    }
    const result = await runTool(ctx, principal, tool, args, replayId)
    if (write && typeof args.workspaceId === 'string')
      broadcastPlanningChange(ctx, args.workspaceId, write.scope, principal.userId, await planningAudience(ctx.db, args.workspaceId, write.target(args)))
    return { value: result, isError: false }
  } catch (error) {
    // The details name what to fix: missing sections, the approval a step waits for, failing readiness items.
    if (error instanceof AppError) return { value: { code: error.code, error: error.message, ...(error.details === undefined ? {} : { details: error.details }) }, isError: true }
    throw error
  }
}

function promptResult(prompt: GuidePrompt, args: Args | undefined) {
  const values = Object.fromEntries(Object.entries(args ?? {}).map(([key, value]) => [key, String(value)]))
  if (prompt.arguments.some((argument) => argument.required && !values[argument.name])) throw new ProtocolError(RPC.invalidParams, 'Prompt arguments are missing.')
  return { description: prompt.description, messages: [{ role: 'user' as const, content: { type: 'text' as const, text: prompt.text(values) } }] }
}

function promptArgumentsSchema(prompt: GuidePrompt): Record<string, unknown> {
  return {
    type: 'object',
    properties: Object.fromEntries(prompt.arguments.map((argument) => [argument.name, { type: 'string', description: argument.description }])),
    required: prompt.arguments.filter((argument) => argument.required).map((argument) => argument.name),
  }
}

// One MCP server per request, built from the key that made it: the tools, prompts, and documents it may use.
async function mcpServerFor(ctx: AppContext, principal: McpPrincipal): Promise<McpServer> {
  const server = new McpServer(
    { name: 'restriflow', title: 'RestriFlow', version: '1.1.0' },
    {
      instructions: serverInstructions(principal.roles),
      // Advertised as before, whatever the key holds, so clients that check these up front keep working.
      capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: { listChanged: false, subscribe: false } },
    },
  )
  // Every portal tool answers a call, so a key that may not use one gets the same refusal as before. Only the list is per key.
  for (const name of Object.keys(tools) as McpTool[]) {
    const tool = name
    server.registerTool(
      tool,
      { title: tools[tool].title, description: tools[tool].description, inputSchema: passThroughSchema(inputSchemaOf(tool)), annotations: annotationsFor(tool) },
      async (args) => {
        const outcome = await runToolCall(ctx, principal, tool, isRecord(args) ? args : {})
        return textResult(outcome.value, outcome.isError)
      },
    )
  }
  // Every app tool answers a call, as portal tools do; the list below holds only what this key may see.
  for (const app of APPS) {
    if (!ctx.apps.enabled(app)) continue
    let all: AppTool[]
    try {
      all = await appToolsOf(ctx, app, principal)
    } catch (error) {
      if (!(error instanceof AppError)) throw error
      continue
    }
    for (const tool of all) {
      const name = `${APP_PREFIX[app]}${tool.name}`
      server.registerTool(
        name,
        { title: tool.title, description: tool.description, inputSchema: passThroughSchema(tool.inputSchema ?? { type: 'object', properties: {} }), annotations: tool.annotations },
        async (args) => (await callAppTool(ctx, principal, name, isRecord(args) ? args : {})) as CallToolResult,
      )
    }
  }
  const appTools = await appToolList(ctx, principal)
  const listed = [...toolList(principal), ...appTools]
  server.server.setRequestHandler('tools/list', () => ({ tools: listed as never }))
  for (const prompt of promptsFor(principal.roles)) {
    server.registerPrompt(prompt.name, { title: prompt.title, description: prompt.description, argsSchema: passThroughSchema(promptArgumentsSchema(prompt)) }, async (args) =>
      promptResult(prompt, isRecord(args) ? (args as Args) : undefined),
    )
  }
  server.registerResource(
    'planning-document',
    new ResourceTemplate(DOCUMENT_URI_TEMPLATE, { list: async () => ({ resources: await listMcpDocumentResources(ctx.db, principal) }) }),
    { title: 'Planning document', description: 'A BRD or PRD of a workspace, as markdown.', mimeType: 'text/markdown' },
    async (uri) => {
      try {
        return { contents: await readMcpDocumentResource(ctx.db, principal, uri.toString()) }
      } catch (error) {
        if (!(error instanceof AppError)) throw error
        // The SDK turns a -32002 error that carries data.uri into -32602, so the URI goes under another key.
        throw new ProtocolError(RPC.resourceNotFound, 'Resource not found.', { requested: uri.toString(), code: error.code })
      }
    },
  )
  return server
}
