import { describe, expect, test } from 'bun:test'
import { guideFor, promptsFor } from '@/services/mcp-guides'

function prdStep(guide: string): string {
  const start = guide.indexOf('## Step 2. Write the PRD')
  return guide.slice(start, guide.indexOf('## Step 3.', start))
}

describe('PM playbook, PRD step', () => {
  const step = prdStep(guideFor(['pm']))

  test('follows the Confluence product requirements template, in order', () => {
    const headings = ['Product overview', 'Objective', 'Success metrics', 'Assumptions', 'Milestones', 'Requirements', 'Out of scope', 'Design', 'Technical decisions', 'Open questions', 'Reference links']
    const positions = headings.map((heading) => step.search(new RegExp(`\\d+\\. ${heading}:`)))
    expect(positions.every((position) => position >= 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })

  test('writes the template tables, with requirement ids epics can quote', () => {
    expect(step).toContain('| Goal | Metric |')
    expect(step).toContain('| ID | Requirement | User story | Importance | Jira issue | Notes |')
    expect(step).toContain('| Question | Answer | Date answered |')
    expect(step).toContain('"R1 | <requirement>"')
    expect(step).toContain('team_members_list')
  })

  test('synthesizes instead of interviewing, and keeps file paths and code out', () => {
    expect(step).toContain('Do not interview the person')
    expect(step).toContain('No file paths or code')
    expect(step).toContain('As <actor>, I want <feature>, so that <benefit>')
  })

  test('asks for as few test seams as possible, at the highest level', () => {
    expect(step).toContain('as few places as possible')
    expect(step).toContain('confirm the technical decisions')
  })
})

describe('PM playbook, epic step', () => {
  test('quotes a requirement row from its id through the requirement text', () => {
    const guide = guideFor(['pm'])
    const step = guide.slice(guide.indexOf('## Step 3.'), guide.indexOf('## Step 4.'))
    expect(step).toContain('"R1 | <requirement>"')
  })
})

describe('discussion rules', () => {
  test('every agent learns to read the thread first, reply with parentId, and mention by handle from the team list', () => {
    for (const role of ['pm', 'backend', 'qa'] as const) {
      const guide = guideFor([role])
      expect(guide).toContain('discussion_read')
      expect(guide).toContain('parentId')
      expect(guide).toContain('team_members_list')
      expect(guide).toContain('@handle')
    }
  })

  test('every agent learns to read the knowledge index, pull it again when it changed, and save only what was asked', () => {
    for (const roles of [['pm'], ['tech_lead'], ['ui_ux'], ['backend'], ['frontend'], ['qa'], []] as const) {
      const guide = guideFor(roles)
      expect(guide).toContain('restriflow knowledge pull')
      expect(guide).toContain('.restriflow/knowledge/INDEX.md')
      expect(guide).toContain('knowledgeVersion')
      expect(guide).toContain('expectedVersion')
    }
  })
})

describe('tech lead playbook', () => {
  test('reviews the implementation and testing decisions of PRD drafts', () => {
    expect(guideFor(['tech_lead'])).toContain('Technical decisions')
  })
})

describe('the team standard in the playbooks', () => {
  test('every agent learns the epic hub order, who may do what, and that grilling stays local', () => {
    for (const role of ['pm', 'tech_lead', 'ui_ux', 'backend', 'frontend', 'qa'] as const) {
      const guide = guideFor([role])
      expect(guide).toContain('The PM writes the spec and its acceptance criteria, and publishes the spec')
      expect(guide).toContain('| Assign a ticket | tech lead |')
      expect(guide).toContain('my_work')
      expect(guide).toContain('do not write the code')
      expect(guide).toContain('is fixed inside that ticket')
      expect(guide).toContain('UI design')
      expect(guide).toContain('Given / When / Then')
      expect(guide).toContain('Never upload a grilling transcript')
    }
  })

  test('the PM playbook leads with the standard flow, names every spec section, approves the UI design and writes tickets', () => {
    const guide = guideFor(['pm'])
    expect(guide.indexOf('## The standard flow')).toBeLessThan(guide.indexOf('## The older BRD and PRD flow'))
    for (const section of ['problem', 'goals', 'users', 'decisions', 'businessRules', 'flows', 'nonFunctional', 'impact', 'dependencies', 'outOfScope', 'openQuestions']) expect(guide).toContain(`- ${section}:`)
    expect(guide).toContain('acceptance_criterion_strike')
    expect(guide).toContain('ticket_draft')
    expect(guide).toContain('role, title, goal, and acNumbers')
    expect(guide).toContain('Only the PM approves the UI design')
    expect(guide).not.toContain('Create tasks with planning_draft_task')
  })

  test('the tech lead assigns and finishes, and leaves writing tickets and the contract to others', () => {
    const guide = guideFor(['tech_lead'])
    expect(guide).toContain('Set assigneeId only after a person confirms it')
    expect(guide).toContain('set status done with issue_update')
    expect(guide).toContain('The PM writes tickets and the backend writes the contract')
    expect(guide).not.toContain('ticket_draft, one per ticket')
    expect(guideFor(['backend'])).toContain('epic_document_draft kind "contract"')
  })

  test('no playbook names the removed ticket approval or override', () => {
    for (const role of ['pm', 'tech_lead', 'ui_ux', 'backend', 'frontend', 'qa'] as const) {
      const guide = guideFor([role])
      expect(guide).not.toContain('ticket_approve')
      expect(guide).not.toContain('ticket_readiness_override')
    }
  })

  test('the PM and tech lead approve through their tools, only when their person tells them to', () => {
    for (const role of ['pm', 'tech_lead'] as const) {
      const guide = guideFor([role])
      expect(guide).toContain('only when the person you work for tells you to')
      expect(guide).toContain('epic_document_approve')
      expect(guide).not.toContain('Only a person approves, in the web app')
    }
    for (const tool of ['epic_ui_design_approve', 'issue_publish', 'epic_document_discard']) expect(guideFor(['pm'])).toContain(tool)
      })

  test('the PM and tech lead run sprints, the backlog, WIP limits and releases through their tools', () => {
    for (const role of ['pm', 'tech_lead'] as const) {
      const guide = guideFor([role])
      for (const tool of ['sprint_create', 'sprint_start', 'sprint_close', 'backlog_rank', 'wip_limit_set', 'release_notes_generate', 'issue_activity_read']) expect(guide).toContain(tool)
      expect(guide).toContain('only when the person you work for tells you to')
    }
    expect(guideFor(['pm'])).toContain('project_settings_update')
    expect(guideFor(['pm'])).toContain('project_member_disciplines_set')
    for (const tool of ['member_add', 'invite_create', 'notifications_mark_all_read', 'planning_comment_resolve']) expect(guideFor(['pm'])).toContain(tool)
    expect(guideFor(['tech_lead'])).toContain('invite_create')
    for (const tool of ['sessions_list', 'me_name_set', 'app_project_link', 'workspace_dbdesign_create']) expect(guideFor(['pm'])).toContain(tool)
  })

  test('engineers read their ticket, name where the work goes, and add sub-tasks; UI/UX attaches to the epic; QA labels test cases', () => {
    for (const role of ['backend', 'frontend', 'ui_ux', 'qa'] as const) {
      expect(guideFor([role])).toContain('ticket_read')
      expect(guideFor([role])).toContain('subtask_add')
    }
    for (const role of ['backend', 'frontend'] as const) expect(guideFor([role])).toContain('ticket_plan_save')
    expect(guideFor(['ui_ux'])).toContain('epic_ui_design_attach')
    expect(guideFor(['qa'])).toContain('criterion_test_case_write')
    expect(guideFor(['qa'])).toContain('negative')
  })
})

describe('product flow & release playbooks & prompts', () => {
  test('pm and tech_lead guides explain flowchart, sequence, autoLayout, subflow, product_flow_delete, and releases', () => {
    for (const role of ['pm', 'tech_lead'] as const) {
      const guide = guideFor([role])
      expect(guide).toContain('## Product flows')
      expect(guide).toContain('autoLayout')
      expect(guide).toContain('targetFlowId')
      expect(guide).toContain('product_flow_delete')
      expect(guide).toContain('## Releases & release notes')
      expect(guide).toContain('release_publish')
    }
  })
})

describe('prompts', () => {
  test('the PM gets spec, ticket, flow & release prompts; the tech lead gets design, assignment, flow & release prompts', () => {
    const pmNames = promptsFor(['pm']).map((prompt) => prompt.name)
    expect(pmNames).toContain('pm_spec_to_epic')
    expect(pmNames).toContain('map_product_flow')
    expect(pmNames).toContain('prepare_release')
    expect(pmNames).toContain('pm_epic_to_tickets')
    expect(promptsFor(['tech_lead']).map((prompt) => prompt.name)).toEqual(['tl_design_epic', 'tl_assign_tickets', 'map_product_flow', 'prepare_release'])
  })

  test('a member who is both PM and tech lead gets each prompt once, so the MCP server can register them', () => {
    const names = promptsFor(['pm', 'tech_lead']).map((prompt) => prompt.name)
    expect(names.length).toBe(new Set(names).size)
    expect(names).toContain('map_product_flow')
    expect(names).toContain('pm_epic_to_tickets')
  })
})
