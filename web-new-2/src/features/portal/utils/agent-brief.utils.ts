import type { EpicTicket, Issue, Ticket } from '../models/portal.model'

export function agentBrief(ticket: Ticket | EpicTicket, epic: Issue | null, workspaceId: string): string {
  const { issue, details, readiness } = ticket
  const code = issue.ticketCode ?? issue.key
  const epicRef = epic?.featureCode ?? epic?.key ?? issue.parentId ?? ''
  const lines: string[] = []

  if (!readiness.startable) {
    lines.push('This ticket is not ready. Do not start.')
    lines.push('Missing readiness rules:')
    for (const miss of readiness.failing) {
      lines.push(`- Rule ${miss.item}: ${miss.reason} (${miss.rule})`)
    }
    lines.push('')
  } else if (!readiness.ready && readiness.override) {
    lines.push(`Readiness override active: "${readiness.override.reason}"`)
    lines.push('')
  }

  lines.push(`Workspace ID: ${workspaceId}`)
  lines.push(`Ticket: ${code} — ${issue.title}`)
  if (epicRef) lines.push(`Epic: ${epicRef}${epic ? ` — ${epic.title}` : ''}`)
  if (issue.role) lines.push(`Role: ${issue.role}`)
  if (details.repo) lines.push(`Repository: ${details.repo}`)
  if (details.size) lines.push(`Size: ${details.size}`)
  lines.push('')

  lines.push('MCP workflow (use your personal MCP key; never hardcode or print any secret):')
  lines.push(`1. Call ticket_read with ticketId="${code}" (also returns linkedFlows as Mermaid diagrams).`)
  if (epicRef) {
    lines.push(`2. Call epic_documents_read and acceptance_criteria_list for epicId="${epicRef}".`)
  }
  lines.push('3. Call product_flows_list / product_flow_read if you need the full E2E user journey context.')
  lines.push('4. Report work progress using subtask_add, subtask_update_status, and checklist_set_done.')
  lines.push('')

  lines.push('Goal:')
  lines.push(details.goal || 'Not set')
  lines.push('')

  lines.push('Scope (work only inside this boundary):')
  lines.push(details.scope || 'Not set')
  lines.push('')

  lines.push('OUT OF SCOPE — DO NOT TOUCH:')
  lines.push(details.outOfScope || 'Not set')
  lines.push('')

  if (details.codeFollow || details.codeTouch) {
    lines.push('Code areas:')
    if (details.codeFollow) lines.push(`- Follow pattern: ${details.codeFollow}`)
    if (details.codeTouch) lines.push(`- Expected files/areas to touch: ${details.codeTouch}`)
    lines.push('')
  }

  if (details.ticketAcs.length > 0) {
    lines.push('Ticket acceptance checks:')
    for (const check of details.ticketAcs) {
      lines.push(`- Given ${check.given} | When ${check.when} | Then ${check.then.join('; ')}`)
    }
    lines.push('')
  }

  if (details.requiredTests.length > 0) {
    lines.push('Required tests:')
    for (const testCase of details.requiredTests) {
      lines.push(`- [${testCase.unhappy ? 'unhappy' : 'happy'}] ${testCase.case}`)
    }
    lines.push('')
  }

  return lines.join('\n').trim()
}
