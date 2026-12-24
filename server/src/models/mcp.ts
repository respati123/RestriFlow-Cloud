export const MCP_KEY_ROLES = ['pm', 'tech_lead', 'ui_ux', 'backend', 'frontend', 'mobile', 'qa'] as const
export type McpKeyRole = (typeof MCP_KEY_ROLES)[number]

export const MCP_TOOLS = [
  'workspaces_list',
  'planning_list',
  'planning_draft_prd',
  'planning_draft_item',
  'planning_draft_task',
  'planning_comment',
  'story_read',
  'story_attach_design',
  'story_link_api_contract',
  'story_link_data_model',
  'story_write_test_case',
  'planning_guide',
  'story_write_details',
  'planning_upload_brd',
  'documents_list',
  'documents_read',
  'api_requests_search',
  'api_folder_create',
  'api_branch_enable',
  'api_branch_create',
  'api_branch_delete',
  'api_changes_apply',
  'api_branch_push',
  'api_merge_apply',
  'api_branch_list',
  'api_branch_pull',
  'api_request_read',
  'api_changes_preview',
  'api_merge_preview',
  'notifications_list',
  'notifications_mark_read',
  'team_members_list',
  'discussion_read',
  'backlog_list',
  'sprint_get_active',
  'issue_read',
  'issues_list',
  'issue_draft',
  'issue_comment',
  'subtask_update_status',
  'checklist_set_done',
  'checklist_add',
  'epic_documents_read',
  'epic_document_draft',
  'epic_document_revise',
  'acceptance_criteria_list',
  'acceptance_criterion_add',
  'acceptance_criterion_update',
  'acceptance_criterion_strike',
  'acceptance_criterion_map',
  'criterion_test_case_write',
  'ticket_read',
  'my_work',
  'ticket_readiness',
  'ticket_draft',
  'ticket_update',
  'subtask_add',
  'product_flows_list',
  'product_flow_read',
  'product_flow_save',
  'product_flow_delete',
  'project_read',
  'epic_tickets_list',
  'sprints_list',
  'wip_limits_list',
  'kanban_flow_metrics',
  'sprint_burndown',
  'sprint_report',
  'velocity_report',
  'issue_update',
  'checklist_delete',
  'releases_list',
  'release_read',
  'release_save',
  'release_assign_issues',
  'release_publish',
  'release_delete',
  'epic_ui_design_attach',
  'epic_ui_designs_read',
  'epic_document_approve',
  'epic_document_discard',
  'issue_delete',
  'epic_document_delete',
  'epic_ui_design_approve',
  'issue_publish',
  'release_reopen',
  'release_archive',
  'release_notes_generate',
  'issue_activity_read',
  'sprint_create',
  'sprint_update',
  'sprint_add_item',
  'sprint_remove_item',
  'sprint_start',
  'sprint_close',
  'wip_limit_set',
  'backlog_rank',
  'project_settings_update',
  'project_member_disciplines_set',
  'notifications_mark_all_read',
  'planning_comment_resolve',
  'member_add',
  'member_role_set',
  'member_remove',
  'invite_create',
  'invite_cancel',
  'admin_users_list',
  'admin_user_set_app_admin',
  'admin_user_roles_set',
  'admin_user_invite',
  'admin_user_invite_cancel',
  'admin_user_invites_list',
  'admin_roles_list',
  'admin_role_create',
  'admin_role_delete',
  'admin_workspaces_list',
  'admin_mcp_keys_list',
  'admin_mcp_key_revoke',
  'sessions_list',
  'session_revoke',
  'me_name_set',
  'apps_list',
  'app_projects_available',
  'app_project_link',
  'app_project_unlink',
  'workspace_dbdesign_create',
  'workspace_dbdesign_trash',
  'workspace_dbdesign_restore',
  'ticket_plan_save',
  'kit_items_list',
  'kit_bundle',
  'kit_stack_read',
  'kit_item_save',
  'kit_item_delete',
  'kit_version_check',
  'knowledge_read',
  'knowledge_export',
  'knowledge_history',
  'knowledge_save',
  'knowledge_delete',
] as const
export type McpTool = (typeof MCP_TOOLS)[number]

// Tools that only read. Every other tool waits until the agent has read the planning guide.
export const MCP_READ_TOOLS: readonly McpTool[] = [
  'workspaces_list',
  'api_branch_list',
  'api_branch_pull',
  'api_request_read',
  'api_changes_preview',
  'api_merge_preview',
  'planning_list',
  'story_read',
  'planning_guide',
  'documents_list',
  'documents_read',
  'api_requests_search',
  'notifications_list',
  'team_members_list',
  'discussion_read',
  'backlog_list',
  'sprint_get_active',
  'issue_read',
  'issue_activity_read',
  'issues_list',
  'epic_documents_read',
  'acceptance_criteria_list',
  'ticket_read',
  'my_work',
  'ticket_readiness',
  'product_flows_list',
  'product_flow_read',
  'project_read',
  'epic_tickets_list',
  'sprints_list',
  'wip_limits_list',
  'kanban_flow_metrics',
  'sprint_burndown',
  'sprint_report',
  'velocity_report',
  'releases_list',
  'release_read',
  'kit_items_list',
  'kit_bundle',
  'kit_stack_read',
  'kit_version_check',
  'knowledge_read',
  'knowledge_export',
  'knowledge_history',
  'epic_ui_designs_read',
  'admin_users_list',
  'admin_user_invites_list',
  'admin_roles_list',
  'admin_workspaces_list',
  'admin_mcp_keys_list',
  'sessions_list',
  'apps_list',
  'app_projects_available',
]

export function isReadTool(tool: McpTool): boolean {
  return MCP_READ_TOOLS.includes(tool)
}

// Tools that act on planning drafts.
export const PLANNING_TOOLS: readonly McpTool[] = ['planning_list', 'planning_draft_prd', 'planning_draft_item', 'planning_draft_task', 'planning_comment']

const memberTools: McpTool[] = [
  'workspaces_list',
  'sessions_list',
  'session_revoke',
  'me_name_set',
  'apps_list',
  'app_projects_available',
  'app_project_link',
  'app_project_unlink',
  'workspace_dbdesign_create',
  'workspace_dbdesign_trash',
  'workspace_dbdesign_restore',
  'notifications_mark_all_read',
  'planning_comment_resolve',
  'story_read',
  'planning_guide',
  'api_requests_search',
  'api_branch_list',
  'api_branch_pull',
  'api_request_read',
  'api_changes_preview',
  'api_merge_preview',
  'notifications_list',
  'notifications_mark_read',
  'team_members_list',
  'discussion_read',
  'backlog_list',
  'sprint_get_active',
  'issue_read',
  'issue_activity_read',
  'issues_list',
  'issue_comment',
  'subtask_update_status',
  'checklist_set_done',
  'checklist_add',
  'issue_draft',
  'epic_documents_read',
  'acceptance_criteria_list',
  'ticket_read',
  'my_work',
  'ticket_readiness',
  'subtask_add',
  'product_flows_list',
  'product_flow_read',
  'project_read',
  'epic_tickets_list',
  'sprints_list',
  'wip_limits_list',
  'kanban_flow_metrics',
  'sprint_burndown',
  'sprint_report',
  'velocity_report',
  'issue_update',
  'checklist_delete',
  'releases_list',
  'release_read',
  'epic_ui_designs_read',
  'ticket_plan_save',
  'kit_items_list',
  'kit_bundle',
  'kit_stack_read',
  'kit_version_check',
  'knowledge_read',
  'knowledge_export',
  'knowledge_history',
  // The service checks who may write which page.
  'knowledge_save',
  'knowledge_delete',
]

// Documents the role may read: the PM and tech lead read all of them, backend the BRD and approved PRDs.
const documentTools: McpTool[] = ['documents_list', 'documents_read']

const artifactTools: McpTool[] = ['story_attach_design', 'story_link_api_contract', 'story_link_data_model', 'story_write_test_case']
const storyDetailTools: McpTool[] = ['story_write_details']

// The team standard: the PM writes the spec and its acceptance criteria and approves the UI design, UI/UX attaches the
// screens, the backend writes the contract, QA writes the test cases, the PM writes the tickets, and the tech lead
// assigns and finishes them. Approvals work through the key as in the web app.
const pmStandardTools: McpTool[] = ['project_settings_update', 'project_member_disciplines_set', 'sprint_create', 'sprint_update', 'sprint_add_item', 'sprint_remove_item', 'sprint_start', 'sprint_close', 'wip_limit_set', 'backlog_rank', 'release_reopen', 'release_archive', 'release_notes_generate', 'epic_document_approve', 'epic_document_discard', 'epic_ui_design_approve', 'issue_publish', 'epic_ui_design_attach', 'ticket_draft', 'ticket_update', 'epic_document_draft', 'epic_document_revise', 'acceptance_criterion_add', 'acceptance_criterion_update', 'acceptance_criterion_strike', 'criterion_test_case_write', 'product_flow_save', 'product_flow_delete', 'release_save', 'release_assign_issues', 'release_publish', 'release_delete', 'issue_delete', 'epic_document_delete']
const techLeadStandardTools: McpTool[] = ['sprint_create', 'sprint_update', 'sprint_add_item', 'sprint_remove_item', 'sprint_start', 'sprint_close', 'wip_limit_set', 'backlog_rank', 'release_reopen', 'release_archive', 'release_notes_generate', 'epic_document_approve', 'epic_document_discard', 'issue_publish', 'epic_document_draft', 'epic_document_revise', 'acceptance_criterion_map', 'criterion_test_case_write', 'ticket_draft', 'ticket_update', 'product_flow_save', 'product_flow_delete', 'release_save', 'release_assign_issues', 'release_publish', 'release_delete']

export const roleTools: Record<McpKeyRole, McpTool[]> = {
  pm: [...memberTools, ...PLANNING_TOOLS.filter((tool) => tool !== 'planning_draft_task'), 'planning_upload_brd', ...documentTools, ...artifactTools, ...storyDetailTools, ...pmStandardTools],
  tech_lead: [...memberTools, 'api_folder_create', 'api_branch_create', 'api_branch_delete', 'api_changes_apply', 'api_merge_apply', 'planning_list', 'planning_draft_task', 'planning_comment', ...documentTools, ...artifactTools, ...storyDetailTools, ...techLeadStandardTools],
  ui_ux: [...memberTools, 'story_attach_design', 'epic_ui_design_attach'],
  backend: [...memberTools, ...documentTools, 'epic_document_draft', 'epic_document_revise', 'epic_document_approve', 'epic_document_discard', 'planning_comment', 'story_link_api_contract', 'story_link_data_model', 'api_folder_create', 'api_branch_create', 'api_branch_delete', 'api_changes_apply', 'api_merge_apply'],
  frontend: memberTools,
  mobile: memberTools,
  qa: [...memberTools, 'story_write_test_case', 'criterion_test_case_write'],
}

// Temporary: every role gets every MCP tool. Restore the per-role lists in roleTools to narrow it again.
export function defaultToolsFor(_role: McpKeyRole): McpTool[] {
  return [...MCP_TOOLS]
}

export function isMcpRole(value: string): value is McpKeyRole {
  return (MCP_KEY_ROLES as readonly string[]).includes(value)
}

// Temporary: every member in a workspace gets every MCP tool, whatever roles or workspace role they hold. Restore the
// per-role lists above to narrow it again.
export function toolsForRoles(_roles: readonly string[]): McpTool[] {
  return [...MCP_TOOLS]
}

export const MCP_KEY_LIMIT = 10
export const MCP_KEY_VALID_DAYS = [30, 90, 365] as const

export type McpKeyStatus = 'active' | 'expired' | 'revoked'

export interface McpKeyRow {
  id: string
  userId: string
  name: string
  keySuffix: string | null
  expiresAt: Date | null
  lastUsedAt: Date | null
  revokedAt: Date | null
  createdAt: Date
}

// roles and tools are the union over every workspace the member belongs to, for tools/list and the playbook.
// Each call is checked again against the roles in the workspace it names.
export interface McpPrincipal {
  keyId: string
  // A command line session stands in for a key. Its keyId is the session id.
  kind?: 'key' | 'session'
  userId: string
  roles: McpKeyRole[]
  tools: McpTool[]
  guideVersion?: string | null
  guideReadAt?: Date | null
}

