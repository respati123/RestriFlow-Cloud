import { describe, expect, test } from 'bun:test'
import { defaultToolsFor, isReadTool, MCP_KEY_ROLES, MCP_TOOLS, PLANNING_TOOLS, roleTools, toolsForRoles } from '@/models/mcp'

describe('MCP tools while every role is open', () => {
  test('every key role gets every tool', () => {
    for (const role of MCP_KEY_ROLES) expect(defaultToolsFor(role).sort()).toEqual([...MCP_TOOLS].sort())
  })

  test('a member without a role gets every tool', () => {
    expect(toolsForRoles([]).sort()).toEqual([...MCP_TOOLS].sort())
  })

  test('a role without MCP tools of its own still gets every tool', () => {
    expect(toolsForRoles(['devops', 'other']).sort()).toEqual([...MCP_TOOLS].sort())
  })

  test('planning tools are open to every role too', () => {
    for (const role of MCP_KEY_ROLES) expect(defaultToolsFor(role)).toEqual(expect.arrayContaining([...PLANNING_TOOLS]))
  })

  test('the list returned is a copy', () => {
    defaultToolsFor('qa').pop()
    expect(defaultToolsFor('qa').length).toBe(MCP_TOOLS.length)
  })
})

describe('read-only tools', () => {
  test('project, sprint, report, activity, and metrics tools are read-only; issue_update and checklist_delete are writes', () => {
    for (const tool of ['project_read', 'issue_activity_read', 'epic_tickets_list', 'sprints_list', 'wip_limits_list', 'kanban_flow_metrics', 'sprint_burndown', 'sprint_report', 'velocity_report'] as const) {
      expect(isReadTool(tool)).toBe(true)
    }
    expect(roleTools.pm).toContain('issue_activity_read')
    expect(isReadTool('issue_update')).toBe(false)
    expect(isReadTool('checklist_delete')).toBe(false)
  })
})

describe('which tools read', () => {
  test('admin, account, app, and design lists are read-only', () => {
    for (const tool of ['epic_ui_designs_read', 'admin_users_list', 'admin_user_invites_list', 'admin_roles_list', 'admin_workspaces_list', 'admin_mcp_keys_list', 'sessions_list', 'apps_list', 'app_projects_available'] as const) {
      expect(isReadTool(tool)).toBe(true)
    }
  })
})

describe('tools that were removed', () => {
  test('projects_list, stories_read_participating, and planning_read_document are in no list and no role', () => {
    const gone = ['projects_list', 'stories_read_participating', 'planning_read_document']
    for (const tool of gone) expect(MCP_TOOLS as readonly string[]).not.toContain(tool)
    for (const role of MCP_KEY_ROLES) for (const tool of gone) expect(defaultToolsFor(role) as readonly string[]).not.toContain(tool)
  })
})
