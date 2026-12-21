import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import type { AppContext } from '@/context'
import { type ProjectDiscipline } from '@/models/project'
import { parseInput } from '@/lib/parse-input'
import { projectSettingsBody, sprintBody, sprintCloseBody, sprintItemBody, sprintPatchBody, updateIssueBody } from '@/models/issue-input'
import type { McpPrincipal } from '@/models/mcp'
import {
  addCriterionTestCase,
  addEpicCriterion,
  listCriteriaOfIssue,
  listEpicCriteria,
  mapEpicCriterion,
  setIssueCriteria,
  strikeEpicCriterion,
  updateEpicCriterion,
} from '@/services/acceptance-criteria'
import { listTestCasesOfCriteria } from '@/repositories/acceptance-criteria.repository'
import { approveEpicDocument, createEpicDocument, discardEpicDocument, listEpicDocuments, reviseEpicDocument } from '@/services/epic-documents'
import { approveEpicUiDesign, attachEpicUiDesign, listEpicUiDesigns } from '@/services/epic-ui-designs'
import { publishIssue } from '@/services/issue-backlog'
import { deleteChecklistItem } from '@/services/issue-details'
import { createIssue, getIssue, listIssueActivity, listIssuePage, updateIssue } from '@/services/issues'
import { getFlowMetrics, listWipLimits } from '@/services/kanban'
import { asAgent, issueRef, issueScope, requireWorkspace } from '@/services/mcp-access'
import { deleteEpicDocuments, deleteIssues } from '@/services/project-delete'
import { createProductFlow, deleteProductFlow, getProductFlow, linkedFlowsForTicket, listProductFlows, updateProductFlow } from '@/services/product-flows'
import {
  archiveRelease,
  assignReleaseIssues,
  createRelease,
  deleteRelease,
  generateReleaseNotes,
  getRelease,
  listReleases,
  publishRelease,
  reopenRelease,
  updateRelease,
} from '@/services/releases'
import { assignProjectMember, getProjects } from '@/services/projects'
import { getBurndown, getSprintReport, getVelocity } from '@/services/reports'
import { addSprintItem, closeSprint, createSprint, listSprints, removeSprintItem, startSprint, updateSprint } from '@/services/sprints'
import { rankIssue } from '@/services/issue-backlog'
import { setWipLimit } from '@/services/kanban'
import { updateProjectSettings } from '@/services/project-settings'
import {
  approveTicket,
  clearReadinessOverride,
  getReadiness,
  getTicket,
  listEpicTickets,
  saveTicket,
  saveTicketPlan,
  setReadinessOverride,
  setTicketDependencies,
} from '@/services/tickets'

// The MCP side of the team standard: the epic's documents and acceptance criteria, tickets, and their sub-tasks.
// Every call works as the member who owns the key, so the services apply the same roles as the web app,
// and an agent key never approves.

const TICKET_FIELDS = ['repo', 'goal', 'scope', 'designNotes', 'codeFollow', 'codeTouch', 'ticketAcs', 'requiredTests', 'outOfScope', 'skills', 'size', 'usesApi', 'openQuestions', 'role'] as const

const pickTicketFields = (args: Record<string, unknown>) => Object.fromEntries(TICKET_FIELDS.filter((name) => args[name] !== undefined).map((name) => [name, args[name]]))

const numberOf = (value: unknown): number => {
  if (!Number.isInteger(value) || (value as number) < 1) throw new AppError('ISSUE_INPUT_INVALID')
  return value as number
}

export async function readMcpEpicDocuments(db: SQL, principal: McpPrincipal, workspaceId: unknown, epicId: unknown) {
  const id = await requireWorkspace(db, principal, 'epic_documents_read', workspaceId)
  return listEpicDocuments(db, await issueScope(db, id), asAgent(principal), issueRef(epicId))
}

export async function draftMcpEpicDocument(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'epic_document_draft', workspaceId)
  return createEpicDocument(db, await issueScope(db, id), asAgent(principal), issueRef(args.epicId), { kind: args.kind, title: args.title, sections: args.sections })
}

export async function reviseMcpEpicDocument(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'epic_document_revise', workspaceId)
  if (typeof args.documentId !== 'string') throw new AppError('ISSUE_INPUT_INVALID')
  return reviseEpicDocument(db, await issueScope(db, id), asAgent(principal), issueRef(args.epicId), args.documentId, { expectedVersion: args.expectedVersion, title: args.title, sections: args.sections })
}

export async function listMcpCriteria(db: SQL, principal: McpPrincipal, workspaceId: unknown, epicId: unknown) {
  const id = await requireWorkspace(db, principal, 'acceptance_criteria_list', workspaceId)
  return listEpicCriteria(db, await issueScope(db, id), asAgent(principal), issueRef(epicId))
}

const criterionInput = (args: Record<string, unknown>) => ({ flow: args.flow, title: args.title, given: args.given, when: args.when, then: args.then })

export async function addMcpCriterion(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'acceptance_criterion_add', workspaceId)
  return addEpicCriterion(db, await issueScope(db, id), asAgent(principal), issueRef(args.epicId), criterionInput(args))
}

export async function updateMcpCriterion(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'acceptance_criterion_update', workspaceId)
  return updateEpicCriterion(db, await issueScope(db, id), asAgent(principal), issueRef(args.epicId), numberOf(args.number), criterionInput(args))
}

export async function strikeMcpCriterion(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'acceptance_criterion_strike', workspaceId)
  return strikeEpicCriterion(db, await issueScope(db, id), asAgent(principal), issueRef(args.epicId), numberOf(args.number), args.reason)
}

export async function mapMcpCriterion(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'acceptance_criterion_map', workspaceId)
  return mapEpicCriterion(db, await issueScope(db, id), asAgent(principal), issueRef(args.epicId), numberOf(args.number), args.entries)
}

export async function writeMcpCriterionTestCase(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'criterion_test_case_write', workspaceId)
  // Agents always say whether a case is positive or negative; the web form may still leave it out.
  if (args.kind !== 'positive' && args.kind !== 'negative') throw new AppError('ISSUE_INPUT_INVALID', { details: { kind: 'positive or negative' } })
  return addCriterionTestCase(db, await issueScope(db, id), asAgent(principal), issueRef(args.epicId), numberOf(args.number), {
    title: args.title,
    precondition: args.precondition,
    steps: args.steps,
    expected: args.expected,
    kind: args.kind,
  })
}

// One ticket in one call: the task under the epic, its ticket fields, the criteria it delivers and what it depends on.
// The task is a draft until the PM or the tech lead publishes it.
export async function draftMcpTicket(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'ticket_draft', workspaceId)
  const scope = await issueScope(db, id)
  const actor = asAgent(principal)
  const epic = await getIssue(db, scope, actor, issueRef(args.epicId))
  if (epic.type !== 'epic') throw new AppError('ISSUE_INPUT_INVALID')
  if (typeof args.title !== 'string') throw new AppError('ISSUE_INPUT_INVALID')
  const task = await createIssue(db, scope, actor, {
    type: 'task',
    title: args.title,
    parentId: epic.id,
    priority: typeof args.priority === 'string' ? args.priority : undefined,
    assigneeId: typeof args.assigneeId === 'string' ? args.assigneeId : undefined,
    startDate: args.startDate === null || typeof args.startDate === 'string' ? args.startDate : undefined,
    dueDate: args.dueDate === null || typeof args.dueDate === 'string' ? args.dueDate : undefined,
  })
  return updateTicketParts(db, scope, actor, task.id, args)
}

export async function updateMcpTicket(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'ticket_update', workspaceId)
  const scope = await issueScope(db, id)
  return updateTicketParts(db, scope, asAgent(principal), issueRef(args.ticketId), args)
}

async function updateTicketParts(db: SQL, scope: { workspaceId: string; projectId: string }, actor: ReturnType<typeof asAgent>, ref: string, args: Record<string, unknown>) {
  const issuePatch: Record<string, unknown> = {}
  for (const key of ['title', 'description', 'priority', 'assigneeId', 'startDate', 'dueDate'] as const) {
    if (args[key] !== undefined) issuePatch[key] = args[key]
  }
  if (Object.keys(issuePatch).length > 0) {
    await updateIssue(db, scope, actor, ref, parseInput(updateIssueBody, issuePatch, 'ISSUE_INPUT_INVALID'))
  }
  const fields = pickTicketFields(args)
  if (Object.keys(fields).length > 0) await saveTicket(db, scope, actor, ref, fields)
  if (args.acNumbers !== undefined) await setIssueCriteria(db, scope, actor, ref, args.acNumbers)
  if (args.dependsOn !== undefined) await setTicketDependencies(db, scope, actor, ref, args.dependsOn)
  return readTicket(db, scope, actor, ref)
}

async function readTicket(db: SQL, scope: { workspaceId: string; projectId: string }, actor: ReturnType<typeof asAgent>, ref: string) {
  const ticket = await getTicket(db, scope, actor, ref)
  const criteria = await listCriteriaOfIssue(db, scope, actor, ticket.issue.id)
  const subtasks = await listIssuePage(db, scope, actor, { type: 'subtask', parentId: ticket.issue.id }, { limit: 100, cursor: null })
  const contract = ticket.issue.parentId ? (await listEpicDocuments(db, scope, actor, ticket.issue.parentId)).documents.find((document) => document.kind === 'contract') : undefined
  const linkedFlows = await linkedFlowsForTicket(db, scope.projectId, ticket.issue.id, ticket.issue.parentId)
  const uiDesign = ticket.issue.parentId ? await listEpicUiDesigns(db, scope, actor, ticket.issue.parentId) : null
  const testCases = await listTestCasesOfCriteria(db, criteria.map((criterion) => criterion.id))
  return { ...ticket, criteria, subtasks: subtasks.items, contract: contract ? { status: contract.status, version: contract.version, sections: contract.sections } : null, uiDesign, testCases, linkedFlows }
}

// Everything an engineer needs to start: the ticket fields, readiness, the criteria with their Given / When / Then and
// test cases, the sub-tasks, the epic's UI design and contract, and linked product flows.
export async function readMcpTicket(db: SQL, principal: McpPrincipal, workspaceId: unknown, ticketId: unknown) {
  const id = await requireWorkspace(db, principal, 'ticket_read', workspaceId)
  return readTicket(db, await issueScope(db, id), asAgent(principal), issueRef(ticketId))
}

export async function readMcpReadiness(db: SQL, principal: McpPrincipal, workspaceId: unknown, ticketId: unknown) {
  const id = await requireWorkspace(db, principal, 'ticket_readiness', workspaceId)
  return getReadiness(db, await issueScope(db, id), asAgent(principal), issueRef(ticketId))
}

// A step of the ticket for the member who owns the key. It goes to them and shows right away.
export async function addMcpSubtask(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'subtask_add', workspaceId)
  const scope = await issueScope(db, id)
  const actor = asAgent(principal)
  const ticket = await getIssue(db, scope, actor, issueRef(args.ticketId))
  if (ticket.type !== 'task' || typeof args.title !== 'string') throw new AppError('ISSUE_INPUT_INVALID')
  return createIssue(db, scope, actor, { type: 'subtask', title: args.title, parentId: ticket.id, description: typeof args.description === 'string' ? args.description : undefined })
}

export async function listMcpProductFlows(db: SQL, principal: McpPrincipal, workspaceId: unknown) {
  const id = await requireWorkspace(db, principal, 'product_flows_list', workspaceId)
  return { flows: await listProductFlows(db, await issueScope(db, id), asAgent(principal)) }
}

export async function readMcpProductFlow(db: SQL, principal: McpPrincipal, workspaceId: unknown, flowId: unknown) {
  const id = await requireWorkspace(db, principal, 'product_flow_read', workspaceId)
  if (typeof flowId !== 'string' || flowId.trim() === '') throw new AppError('PRODUCT_FLOW_INPUT_INVALID')
  return { flow: await getProductFlow(db, await issueScope(db, id), asAgent(principal), flowId.trim()) }
}

export async function saveMcpProductFlow(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'product_flow_save', workspaceId)
  const scope = await issueScope(db, id)
  const actor = asAgent(principal)
  if (typeof args.flowId === 'string' && args.flowId.trim() !== '') {
    return {
      flow: await updateProductFlow(db, scope, actor, args.flowId.trim(), {
        version: args.version,
        name: args.name,
        description: args.description,
        diagramKind: args.diagramKind,
        nodes: args.nodes,
        edges: args.edges,
        autoLayout: args.autoLayout,
        sequence: args.sequence,
      }),
    }
  }
  return {
    flow: await createProductFlow(db, scope, actor, {
      name: args.name,
      description: args.description,
      diagramKind: args.diagramKind,
      nodes: args.nodes,
      edges: args.edges,
      autoLayout: args.autoLayout,
      sequence: args.sequence,
    }),
  }
}

export async function deleteMcpProductFlow(db: SQL, principal: McpPrincipal, workspaceId: unknown, flowId: unknown) {
  const id = await requireWorkspace(db, principal, 'product_flow_delete', workspaceId)
  if (typeof flowId !== 'string' || flowId.trim() === '') throw new AppError('PRODUCT_FLOW_INPUT_INVALID')
  await deleteProductFlow(db, await issueScope(db, id), asAgent(principal), flowId.trim())
  return { deleted: true, flowId: flowId.trim() }
}

export async function readMcpProject(db: SQL, principal: McpPrincipal, workspaceId: unknown) {
  const id = await requireWorkspace(db, principal, 'project_read', workspaceId)
  const [project] = await getProjects(db, id)
  return { project: project ?? null }
}

export async function listMcpEpicTickets(db: SQL, principal: McpPrincipal, workspaceId: unknown, epicId: unknown) {
  const id = await requireWorkspace(db, principal, 'epic_tickets_list', workspaceId)
  return listEpicTickets(db, await issueScope(db, id), asAgent(principal), issueRef(epicId))
}

export async function listMcpSprints(db: SQL, principal: McpPrincipal, workspaceId: unknown) {
  const id = await requireWorkspace(db, principal, 'sprints_list', workspaceId)
  return { sprints: await listSprints(db, await issueScope(db, id), asAgent(principal)) }
}

export async function listMcpWipLimits(db: SQL, principal: McpPrincipal, workspaceId: unknown) {
  const id = await requireWorkspace(db, principal, 'wip_limits_list', workspaceId)
  return { limits: await listWipLimits(db, await issueScope(db, id), asAgent(principal)) }
}

export async function readMcpKanbanFlowMetrics(db: SQL, principal: McpPrincipal, workspaceId: unknown, days: unknown) {
  const id = await requireWorkspace(db, principal, 'kanban_flow_metrics', workspaceId)
  if (days !== undefined && (typeof days !== 'number' || !Number.isInteger(days))) throw new AppError('ISSUE_INPUT_INVALID')
  return getFlowMetrics(db, await issueScope(db, id), asAgent(principal), { days })
}

export async function readMcpSprintBurndown(db: SQL, principal: McpPrincipal, workspaceId: unknown, sprintId: unknown) {
  const id = await requireWorkspace(db, principal, 'sprint_burndown', workspaceId)
  if (typeof sprintId !== 'string' || sprintId.trim() === '') throw new AppError('SPRINT_INPUT_INVALID')
  return getBurndown(db, await issueScope(db, id), asAgent(principal), sprintId.trim())
}

export async function readMcpSprintReport(db: SQL, principal: McpPrincipal, workspaceId: unknown, sprintId: unknown) {
  const id = await requireWorkspace(db, principal, 'sprint_report', workspaceId)
  if (typeof sprintId !== 'string' || sprintId.trim() === '') throw new AppError('SPRINT_INPUT_INVALID')
  return getSprintReport(db, await issueScope(db, id), asAgent(principal), sprintId.trim())
}

export async function readMcpVelocityReport(db: SQL, principal: McpPrincipal, workspaceId: unknown, limit: unknown) {
  const id = await requireWorkspace(db, principal, 'velocity_report', workspaceId)
  const resolved = typeof limit === 'number' && Number.isInteger(limit) && limit >= 1 ? Math.min(limit, 24) : 6
  return getVelocity(db, await issueScope(db, id), asAgent(principal), resolved)
}

export async function updateMcpIssue(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'issue_update', workspaceId)
  const { workspaceId: _workspace, issueId, status: _blockedStatus, featurePrefix: _blockedPrefix, ...fields } = args
  const patch = parseInput(updateIssueBody, fields, 'ISSUE_INPUT_INVALID')
  return { issue: await updateIssue(db, await issueScope(db, id), asAgent(principal), issueRef(issueId), patch) }
}

export async function deleteMcpChecklistItem(db: SQL, principal: McpPrincipal, workspaceId: unknown, issueId: unknown, itemId: unknown) {
  const id = await requireWorkspace(db, principal, 'checklist_delete', workspaceId)
  if (typeof itemId !== 'string' || itemId.trim() === '') throw new AppError('ISSUE_INPUT_INVALID')
  await deleteChecklistItem(db, await issueScope(db, id), asAgent(principal), issueRef(issueId), itemId.trim())
  return { deleted: true }
}

export async function listMcpReleases(db: SQL, principal: McpPrincipal, workspaceId: unknown) {
  const id = await requireWorkspace(db, principal, 'releases_list', workspaceId)
  return { releases: await listReleases(db, await issueScope(db, id), asAgent(principal)) }
}

export async function readMcpRelease(db: SQL, principal: McpPrincipal, workspaceId: unknown, releaseId: unknown) {
  const id = await requireWorkspace(db, principal, 'release_read', workspaceId)
  if (typeof releaseId !== 'string' || releaseId.trim() === '') throw new AppError('RELEASE_INPUT_INVALID')
  return { release: await getRelease(db, await issueScope(db, id), asAgent(principal), releaseId.trim()) }
}

export async function saveMcpRelease(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'release_save', workspaceId)
  const scope = await issueScope(db, id)
  const actor = asAgent(principal)

  if (typeof args.releaseId === 'string' && args.releaseId.trim() !== '') {
    const releaseId = args.releaseId.trim()
    if (args.action === 'reopen') {
      return { release: await reopenRelease(db, scope, actor, releaseId) }
    }
    if (args.action === 'archive') {
      return { release: await archiveRelease(db, scope, actor, releaseId) }
    }
    const patchFields: Record<string, unknown> = {}
    for (const key of ['name', 'description', 'targetDate', 'releaseNotes', 'checklist'] as const) {
      if (args[key] !== undefined) patchFields[key] = args[key]
    }
    if (Object.keys(patchFields).length > 0) {
      await updateRelease(db, scope, actor, releaseId, patchFields)
    }
    if (args.generateNotes === true) {
      return { release: await generateReleaseNotes(db, scope, actor, releaseId) }
    }
    return { release: await getRelease(db, scope, actor, releaseId) }
  }

  return {
    release: await createRelease(db, scope, actor, {
      name: args.name,
      description: args.description,
      targetDate: args.targetDate,
      withStarterChecklist: args.withStarterChecklist,
      checklist: args.checklist,
    }),
  }
}

export async function assignMcpReleaseIssues(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'release_assign_issues', workspaceId)
  if (typeof args.releaseId !== 'string' || args.releaseId.trim() === '') throw new AppError('RELEASE_INPUT_INVALID')
  return {
    release: await assignReleaseIssues(db, await issueScope(db, id), asAgent(principal), args.releaseId.trim(), {
      addIssueIds: args.addIssueIds,
      removeIssueIds: args.removeIssueIds,
      addFromSprintId: args.addFromSprintId,
      addFromEpicId: args.addFromEpicId,
    }),
  }
}

export async function publishMcpRelease(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'release_publish', workspaceId)
  if (typeof args.releaseId !== 'string' || args.releaseId.trim() === '') throw new AppError('RELEASE_INPUT_INVALID')
  return {
    release: await publishRelease(db, await issueScope(db, id), asAgent(principal), args.releaseId.trim(), {
      incompleteAction: args.incompleteAction,
      targetReleaseId: args.targetReleaseId,
    }),
  }
}

export async function reopenMcpRelease(db: SQL, principal: McpPrincipal, workspaceId: unknown, releaseId: unknown) {
  const id = await requireWorkspace(db, principal, 'release_reopen', workspaceId)
  return { release: await reopenRelease(db, await issueScope(db, id), asAgent(principal), issueRef(releaseId)) }
}

export async function archiveMcpRelease(db: SQL, principal: McpPrincipal, workspaceId: unknown, releaseId: unknown) {
  const id = await requireWorkspace(db, principal, 'release_archive', workspaceId)
  return { release: await archiveRelease(db, await issueScope(db, id), asAgent(principal), issueRef(releaseId)) }
}

export async function generateMcpReleaseNotes(db: SQL, principal: McpPrincipal, workspaceId: unknown, releaseId: unknown) {
  const id = await requireWorkspace(db, principal, 'release_notes_generate', workspaceId)
  return { release: await generateReleaseNotes(db, await issueScope(db, id), asAgent(principal), issueRef(releaseId)) }
}

export async function readMcpIssueActivity(db: SQL, principal: McpPrincipal, workspaceId: unknown, issueId: unknown) {
  const id = await requireWorkspace(db, principal, 'issue_activity_read', workspaceId)
  return { events: await listIssueActivity(db, await issueScope(db, id), asAgent(principal), issueRef(issueId)) }
}

export async function createMcpSprint(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'sprint_create', workspaceId)
  return { sprint: await createSprint(db, await issueScope(db, id), asAgent(principal), parseInput(sprintBody, pick(args, ['name', 'goal', 'startsOn', 'endsOn']), 'SPRINT_INPUT_INVALID')) }
}

export async function updateMcpSprint(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'sprint_update', workspaceId)
  const patch = parseInput(sprintPatchBody, pick(args, ['name', 'goal', 'startsOn', 'endsOn']), 'SPRINT_INPUT_INVALID')
  return { sprint: await updateSprint(db, await issueScope(db, id), asAgent(principal), String(args.sprintId), patch) }
}

export async function addMcpSprintItem(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'sprint_add_item', workspaceId)
  const body = parseInput(sprintItemBody, pick(args, ['issueId', 'overrideReason']), 'SPRINT_INPUT_INVALID')
  await addSprintItem(db, await issueScope(db, id), asAgent(principal), String(args.sprintId), body.issueId, { overrideReason: body.overrideReason })
  return { added: true, sprintId: args.sprintId, issueId: body.issueId }
}

export async function removeMcpSprintItem(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'sprint_remove_item', workspaceId)
  await removeSprintItem(db, await issueScope(db, id), asAgent(principal), String(args.sprintId), issueRef(args.issueId))
  return { removed: true, sprintId: args.sprintId, issueId: args.issueId }
}

export async function startMcpSprint(db: SQL, principal: McpPrincipal, workspaceId: unknown, sprintId: unknown) {
  const id = await requireWorkspace(db, principal, 'sprint_start', workspaceId)
  return { sprint: await startSprint(db, await issueScope(db, id), asAgent(principal), String(sprintId)) }
}

export async function closeMcpSprint(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'sprint_close', workspaceId)
  const body = parseInput(sprintCloseBody, pick(args, ['carryTo']), 'SPRINT_INPUT_INVALID')
  return { sprint: await closeSprint(db, await issueScope(db, id), asAgent(principal), String(args.sprintId), { carryTo: body.carryTo }) }
}

export async function setMcpWipLimit(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'wip_limit_set', workspaceId)
  return { limits: await setWipLimit(db, await issueScope(db, id), asAgent(principal), String(args.status), args.limit === undefined ? null : (args.limit as number | null)) }
}

export async function updateMcpProjectSettings(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'project_settings_update', workspaceId)
  const patch = parseInput(projectSettingsBody, pick(args, ['key', 'mode', 'productGoal']), 'PROJECT_INPUT_INVALID')
  return updateProjectSettings(db, await issueScope(db, id), asAgent(principal), patch)
}

export async function rankMcpBacklogItem(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'backlog_rank', workspaceId)
  const placement = { afterId: typeof args.afterId === 'string' ? issueRef(args.afterId) : null, beforeId: typeof args.beforeId === 'string' ? issueRef(args.beforeId) : null }
  return rankIssue(db, await issueScope(db, id), asAgent(principal), issueRef(args.issueId), placement)
}

// The disciplines a member has in the project: the PM sets them, as in the web app. The workspace owner may too.
export async function setMcpMemberDisciplines(ctx: AppContext, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(ctx.db, principal, 'project_member_disciplines_set', workspaceId)
  const scope = await issueScope(ctx.db, id)
  if (typeof args.userId !== 'string' || !Array.isArray(args.disciplines)) throw new AppError('PROJECT_INPUT_INVALID')
  return assignProjectMember(ctx, id, scope.projectId, principal.userId, args.userId, args.disciplines as ProjectDiscipline[])
}

// Keeps only the keys a tool was given, so an absent field stays absent for the service.
function pick(args: Record<string, unknown>, keys: string[]): Record<string, unknown> {
  return Object.fromEntries(keys.filter((key) => args[key] !== undefined).map((key) => [key, args[key]]))
}

export async function deleteMcpRelease(db: SQL, principal: McpPrincipal, workspaceId: unknown, releaseId: unknown) {
  const id = await requireWorkspace(db, principal, 'release_delete', workspaceId)
  if (typeof releaseId !== 'string' || releaseId.trim() === '') throw new AppError('RELEASE_INPUT_INVALID')
  await deleteRelease(db, await issueScope(db, id), asAgent(principal), releaseId.trim())
  return { deleted: true, releaseId: releaseId.trim() }
}

export async function saveMcpTicketPlan(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'ticket_plan_save', workspaceId)
  return saveTicketPlan(db, await issueScope(db, id), asAgent(principal), issueRef(args.ticketId), { repo: args.repo, codeFollow: args.codeFollow, codeTouch: args.codeTouch })
}

export async function attachMcpEpicUiDesign(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'epic_ui_design_attach', workspaceId)
  return attachEpicUiDesign(db, await issueScope(db, id), asAgent(principal), issueRef(args.epicId), { title: args.title, url: args.url, note: args.note })
}

// Approvals and the other gates act with the roles of the key's owner, as in the web app.
export async function approveMcpEpicDocument(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'epic_document_approve', workspaceId)
  if (typeof args.documentId !== 'string') throw new AppError('ISSUE_INPUT_INVALID')
  return approveEpicDocument(db, await issueScope(db, id), asAgent(principal), issueRef(args.epicId), args.documentId)
}

export async function discardMcpEpicDocument(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'epic_document_discard', workspaceId)
  if (typeof args.documentId !== 'string') throw new AppError('ISSUE_INPUT_INVALID')
  return discardEpicDocument(db, await issueScope(db, id), asAgent(principal), issueRef(args.epicId), args.documentId)
}

export async function approveMcpEpicUiDesign(db: SQL, principal: McpPrincipal, workspaceId: unknown, epicId: unknown) {
  const id = await requireWorkspace(db, principal, 'epic_ui_design_approve', workspaceId)
  return approveEpicUiDesign(db, await issueScope(db, id), asAgent(principal), issueRef(epicId))
}

export async function approveMcpTicket(db: SQL, principal: McpPrincipal, workspaceId: unknown, ticketId: unknown) {
  const id = await requireWorkspace(db, principal, 'ticket_approve', workspaceId)
  return approveTicket(db, await issueScope(db, id), asAgent(principal), issueRef(ticketId))
}

export async function overrideMcpReadiness(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'ticket_readiness_override', workspaceId)
  return setReadinessOverride(db, await issueScope(db, id), asAgent(principal), issueRef(args.ticketId), args.reason)
}

export async function clearMcpReadinessOverride(db: SQL, principal: McpPrincipal, workspaceId: unknown, ticketId: unknown) {
  const id = await requireWorkspace(db, principal, 'ticket_readiness_override_clear', workspaceId)
  return clearReadinessOverride(db, await issueScope(db, id), asAgent(principal), issueRef(ticketId))
}

export async function publishMcpIssue(db: SQL, principal: McpPrincipal, workspaceId: unknown, issueId: unknown) {
  const id = await requireWorkspace(db, principal, 'issue_publish', workspaceId)
  return publishIssue(db, await issueScope(db, id), asAgent(principal), issueRef(issueId))
}

export async function readMcpEpicUiDesigns(db: SQL, principal: McpPrincipal, workspaceId: unknown, epicId: unknown) {
  const id = await requireWorkspace(db, principal, 'epic_ui_designs_read', workspaceId)
  return listEpicUiDesigns(db, await issueScope(db, id), asAgent(principal), issueRef(epicId))
}

// Deleting takes a list of ids, and the confirm value of the preview that showed them.
function idList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > 50) throw new AppError('ISSUE_INPUT_INVALID')
  return value.map(issueRef)
}

const confirmArg = (value: unknown): string | undefined => (value === undefined ? undefined : issueRef(value))

export async function deleteMcpIssues(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'issue_delete', workspaceId)
  return deleteIssues(db, await issueScope(db, id), asAgent(principal), idList(args.issueIds), confirmArg(args.confirm))
}

export async function deleteMcpEpicDocuments(db: SQL, principal: McpPrincipal, workspaceId: unknown, args: Record<string, unknown>) {
  const id = await requireWorkspace(db, principal, 'epic_document_delete', workspaceId)
  return deleteEpicDocuments(db, await issueScope(db, id), asAgent(principal), issueRef(args.epicId), idList(args.documentIds), confirmArg(args.confirm))
}
