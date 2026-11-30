import { describe, expect, test } from 'bun:test'
import { defaultToolsFor, isReadTool, MCP_KEY_ROLES, MCP_TOOLS, type McpTool, PLANNING_TOOLS, toolsForRoles } from '@/models/mcp'

const memberTools: McpTool[] = ['workspaces_list', 'story_read', 'planning_guide', 'api_requests_search', 'notifications_list', 'notifications_mark_read', 'team_members_list', 'discussion_read', 'backlog_list', 'sprint_get_active', 'issue_read', 'issue_comment', 'subtask_update_status', 'checklist_set_done', 'checklist_add', 'issue_draft', 'issues_list', 'epic_documents_read', 'acceptance_criteria_list', 'ticket_read', 'ticket_readiness', 'subtask_add', 'product_flows_list', 'product_flow_read', 'project_read', 'epic_tickets_list', 'sprints_list', 'wip_limits_list', 'kanban_flow_metrics', 'sprint_burndown', 'sprint_report', 'velocity_report', 'issue_update', 'checklist_delete', 'releases_list', 'release_read']

describe('default MCP tools per key role', () => {
  test('pm gets every tool except splitting work into tasks or tickets and mapping the design', () => {
    const notPm: McpTool[] = ['planning_draft_task', 'acceptance_criterion_map', 'ticket_draft', 'ticket_update']
    expect(defaultToolsFor('pm').sort()).toEqual(MCP_TOOLS.filter((tool) => !notPm.includes(tool)).sort())
  })

  test('CLOUD-001 AC15: the tech lead drafts tickets and the PM does not; the PM writes the spec and its criteria', () => {
    const lead = defaultToolsFor('tech_lead')
    const pm = defaultToolsFor('pm')
    for (const tool of ['ticket_draft', 'ticket_update', 'planning_draft_task', 'acceptance_criterion_map', 'epic_document_draft'] as const) expect(lead).toContain(tool)
    for (const tool of ['ticket_draft', 'ticket_update', 'planning_draft_task'] as const) expect(pm).not.toContain(tool)
    for (const tool of ['epic_document_draft', 'acceptance_criterion_add', 'acceptance_criterion_strike'] as const) expect(pm).toContain(tool)
    expect(lead).not.toContain('acceptance_criterion_add')
  })

  test('tech_lead reads planning and drafts tasks, but does not draft a PRD or an epic', () => {
    const tools = defaultToolsFor('tech_lead')
    expect(tools).toEqual(expect.arrayContaining([...memberTools, 'issue_draft', 'planning_list', 'documents_read', 'planning_draft_task', 'planning_comment', 'story_attach_design']))
    expect(tools).not.toContain('planning_draft_prd')
    expect(tools).not.toContain('planning_draft_item')
  })

  test.each([
    ['ui_ux', ['story_attach_design']],
    ['backend', ['story_link_api_contract', 'story_link_data_model', 'documents_list', 'documents_read']],
    ['qa', ['story_write_test_case', 'criterion_test_case_write']],
  ] as const)('%s gets the member tools, its own tools, and no planning tool', (role, own) => {
    const tools = defaultToolsFor(role)
    expect(tools.sort()).toEqual([...memberTools, ...own].sort())
    expect(tools.some((tool) => PLANNING_TOOLS.includes(tool))).toBe(false)
  })

  test.each(['frontend', 'mobile'] as const)('%s gets the member tools only', (role) => {
    expect(defaultToolsFor(role).sort()).toEqual([...memberTools].sort())
  })

  test('only backend, the tech lead, and the PM read documents through the document tools', () => {
    for (const role of MCP_KEY_ROLES) expect(defaultToolsFor(role).includes('documents_read')).toBe(['backend', 'tech_lead', 'pm'].includes(role))
  })

  test('only PM and tech lead can save or delete product flows; every role can read them', () => {
    for (const role of MCP_KEY_ROLES) {
      expect(defaultToolsFor(role)).toContain('product_flows_list')
      expect(defaultToolsFor(role)).toContain('product_flow_read')
      expect(defaultToolsFor(role).includes('product_flow_save')).toBe(['pm', 'tech_lead'].includes(role))
      expect(defaultToolsFor(role).includes('product_flow_delete')).toBe(['pm', 'tech_lead'].includes(role))
    }
  })

  test('only PM and tech lead can save, assign, publish, or delete releases; every role can read them', () => {
    for (const role of MCP_KEY_ROLES) {
      expect(defaultToolsFor(role)).toContain('releases_list')
      expect(defaultToolsFor(role)).toContain('release_read')
      for (const writeTool of ['release_save', 'release_assign_issues', 'release_publish', 'release_delete'] as const) {
        expect(defaultToolsFor(role).includes(writeTool)).toBe(['pm', 'tech_lead'].includes(role))
      }
    }
  })

  test('new project, sprint, report, and metrics tools are read-only; issue_update and checklist_delete are writes', () => {
    for (const tool of ['project_read', 'epic_tickets_list', 'sprints_list', 'wip_limits_list', 'kanban_flow_metrics', 'sprint_burndown', 'sprint_report', 'velocity_report'] as const) {
      expect(isReadTool(tool)).toBe(true)
    }
    expect(isReadTool('issue_update')).toBe(false)
    expect(isReadTool('checklist_delete')).toBe(false)
  })

  test('every role can list its workspaces', () => {
    for (const role of MCP_KEY_ROLES) expect(defaultToolsFor(role)).toContain('workspaces_list')
  })

  test('the list returned is a copy', () => {
    defaultToolsFor('qa').push('planning_draft_prd')
    expect(defaultToolsFor('qa')).not.toContain('planning_draft_prd')
  })
})

describe('tools from workspace roles', () => {
  test('a member without a role gets the member tools only', () => {
    expect(toolsForRoles([]).sort()).toEqual([...memberTools].sort())
  })

  test('two roles give the tools of both', () => {
    const tools = toolsForRoles(['backend', 'qa'])
    expect(tools).toEqual(expect.arrayContaining(['story_link_api_contract', 'documents_read', 'story_write_test_case']))
    expect(tools).not.toContain('story_attach_design')
    expect(tools.some((tool) => PLANNING_TOOLS.includes(tool))).toBe(false)
  })

  test('a role without MCP tools of its own adds nothing', () => {
    expect(toolsForRoles(['devops', 'other']).sort()).toEqual([...memberTools].sort())
  })

  test('no tool is listed twice', () => {
    const tools = toolsForRoles(['pm', 'tech_lead', 'backend'])
    expect(new Set(tools).size).toBe(tools.length)
  })
})

describe('tools that were removed', () => {
  test('projects_list, stories_read_participating, and planning_read_document are in no list and no role', () => {
    const gone = ['projects_list', 'stories_read_participating', 'planning_read_document']
    for (const tool of gone) expect(MCP_TOOLS as readonly string[]).not.toContain(tool)
    for (const role of MCP_KEY_ROLES) for (const tool of gone) expect(defaultToolsFor(role) as readonly string[]).not.toContain(tool)
  })
})
