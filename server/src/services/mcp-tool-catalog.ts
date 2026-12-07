import type { SQL } from 'bun'
import { listMcpCatalog } from '@/repositories/mcp-catalog.repository'
import { requireAdmin } from '@/services/admin'

// The groups the MCP catalog page shows, in the order they appear. A tool is in exactly one group.
export const MCP_CATEGORIES = [
  { id: 'workspaces', title: 'Workspaces and team' },
  { id: 'backlog', title: 'Backlog and sprints' },
  { id: 'issues', title: 'Issues and checklists' },
  { id: 'planning', title: 'Planning and documents' },
  { id: 'stories', title: 'Stories and links' },
  { id: 'acceptance', title: 'Acceptance criteria' },
  { id: 'tickets', title: 'Tickets' },
  { id: 'flows', title: 'Product flows' },
  { id: 'releases', title: 'Releases' },
  { id: 'project', title: 'Project' },
  { id: 'notifications', title: 'Notifications' },
  { id: 'dbdesign-projects', title: 'DBDesign projects' },
  { id: 'dbdesign-diagrams', title: 'DBDesign diagrams' },
] as const

export type McpCategory = (typeof MCP_CATEGORIES)[number]['id'] | 'other'

export const MCP_APPS = [
  { id: 'restriflow', name: 'RestriFlow', endpoint: '/api/mcp' },
  { id: 'dbdesign', name: 'DBDesign', endpoint: '/api/mcp' },
] as const

const CATEGORY_OF: Record<string, McpCategory> = {
  workspaces_list: 'workspaces',
  team_members_list: 'workspaces',
  project_read: 'project',
  backlog_list: 'backlog',
  sprint_get_active: 'backlog',
  sprints_list: 'backlog',
  sprint_burndown: 'backlog',
  sprint_report: 'backlog',
  velocity_report: 'backlog',
  wip_limits_list: 'backlog',
  kanban_flow_metrics: 'backlog',
  issue_read: 'issues',
  issues_list: 'issues',
  issue_draft: 'issues',
  issue_update: 'issues',
  issue_comment: 'issues',
  discussion_read: 'issues',
  subtask_add: 'issues',
  subtask_update_status: 'issues',
  checklist_add: 'issues',
  checklist_set_done: 'issues',
  checklist_delete: 'issues',
  planning_list: 'planning',
  planning_guide: 'planning',
  planning_upload_brd: 'planning',
  planning_draft_prd: 'planning',
  planning_draft_item: 'planning',
  planning_draft_task: 'planning',
  planning_comment: 'planning',
  documents_list: 'planning',
  documents_read: 'planning',
  epic_documents_read: 'planning',
  epic_document_draft: 'planning',
  epic_document_revise: 'planning',
  epic_tickets_list: 'planning',
  story_read: 'stories',
  story_write_details: 'stories',
  story_attach_design: 'stories',
  story_link_api_contract: 'stories',
  story_link_data_model: 'stories',
  story_write_test_case: 'stories',
  api_requests_search: 'stories',
  api_folder_create: 'stories',
  acceptance_criteria_list: 'acceptance',
  acceptance_criterion_add: 'acceptance',
  acceptance_criterion_update: 'acceptance',
  acceptance_criterion_strike: 'acceptance',
  acceptance_criterion_map: 'acceptance',
  criterion_test_case_write: 'acceptance',
  ticket_read: 'tickets',
  ticket_readiness: 'tickets',
  ticket_draft: 'tickets',
  ticket_update: 'tickets',
  product_flows_list: 'flows',
  product_flow_read: 'flows',
  product_flow_save: 'flows',
  product_flow_delete: 'flows',
  releases_list: 'releases',
  release_read: 'releases',
  release_save: 'releases',
  release_assign_issues: 'releases',
  release_publish: 'releases',
  release_delete: 'releases',
  notifications_list: 'notifications',
  notifications_mark_read: 'notifications',
  dbdesign_projects_list: 'dbdesign-projects',
  dbdesign_project_get: 'dbdesign-projects',
  dbdesign_project_rename: 'dbdesign-projects',
  dbdesign_diagram_apply: 'dbdesign-diagrams',
  dbdesign_sql_export: 'dbdesign-diagrams',
}

export function categoryFor(name: string): McpCategory {
  return CATEGORY_OF[name] ?? 'other'
}

// The catalog for the admin page. Only an administrator gets it; the rows come from the table `mcp:catalog` writes.
export async function catalogForAdmin(db: SQL, userId: string) {
  await requireAdmin(db, userId)
  const rows = await listMcpCatalog(db)
  return {
    apps: MCP_APPS,
    categories: MCP_CATEGORIES,
    tools: rows.map((row) => ({ ...row, category: row.category as McpCategory })),
  }
}
