import type {
  AcceptanceCriterion,
  EpicDocumentKind,
  EpicDocuments,
  EpicTicket,
  Issue,
} from '../models/portal.model'

export type EpicPipelineStage = 'spec' | 'design' | 'contract' | 'tickets'

export type GateVisualState = 'approved' | 'draft' | 'stale' | 'blocked' | 'empty'

export type EpicNextStepKind =
  | 'draft_spec'
  | 'add_criteria'
  | 'approve_spec'
  | 'draft_design'
  | 'approve_design'
  | 'draft_contract'
  | 'approve_contract'
  | 'split_tickets'
  | 'fix_readiness'
  | 'ready_for_board'

export interface EpicNextStep {
  stage: EpicPipelineStage | 'board'
  kind: EpicNextStepKind
  owner: 'pm' | 'tech_lead' | 'team'
  canAct: boolean
  count?: number
}

export interface EpicOverviewSummary {
  spec: GateVisualState
  design: GateVisualState
  contract: GateVisualState
  ticketsReady: boolean
  bucket: 'needs_action' | 'ready'
}

export function isPopulatedSection(value: string | undefined): boolean {
  if (!value) return false
  const trimmed = value.trim()
  if (!trimmed) return false
  if (trimmed === '—' || trimmed === '-') return false
  return trimmed.toLowerCase() !== 'none'
}

export function gateStateForDocument(
  kind: EpicDocumentKind,
  documents: EpicDocuments | undefined,
): GateVisualState {
  const doc = documents?.documents.find(item => item.kind === kind)
  if (doc) {
    if (doc.stale) return 'stale'
    if (doc.status === 'approved') return 'approved'
    if (doc.status === 'draft') return 'draft'
  }
  return documents?.blocked[kind] ? 'blocked' : 'empty'
}

export function summarizeEpicGates(input: {
  documents: EpicDocuments | undefined
  workIssues: ReadonlyArray<Issue>
  epicId: string
}): EpicOverviewSummary {
  const spec = gateStateForDocument('spec', input.documents)
  const design = gateStateForDocument('design', input.documents)
  const contract = gateStateForDocument('contract', input.documents)
  const childCount = input.workIssues.filter(
    issue => issue.type !== 'epic' && issue.parentId === input.epicId,
  ).length
  const upstreamApproved = spec === 'approved' && design === 'approved' && contract === 'approved'
  const ticketsReady = upstreamApproved && childCount > 0
  return {
    spec,
    design,
    contract,
    ticketsReady,
    bucket: ticketsReady ? 'ready' : 'needs_action',
  }
}

export function computeEpicNextStep(input: {
  documents: EpicDocuments | undefined
  criteria: AcceptanceCriterion[] | undefined
  tickets: EpicTicket[]
  isPm: boolean
  isTechLead: boolean
}): EpicNextStep {
  const docs = input.documents?.documents ?? []
  const spec = docs.find(doc => doc.kind === 'spec')
  const design = docs.find(doc => doc.kind === 'design')
  const contract = docs.find(doc => doc.kind === 'contract')
  const activeCriteria = (input.criteria ?? []).filter(item => item.status === 'active')

  if (!spec) {
    return { stage: 'spec', kind: 'draft_spec', owner: 'pm', canAct: input.isPm }
  }
  if (spec.status !== 'approved' && activeCriteria.length === 0) {
    return { stage: 'spec', kind: 'add_criteria', owner: 'pm', canAct: input.isPm }
  }
  if (spec.status !== 'approved') {
    return { stage: 'spec', kind: 'approve_spec', owner: 'pm', canAct: input.isPm }
  }
  if (!design) {
    return { stage: 'design', kind: 'draft_design', owner: 'tech_lead', canAct: input.isTechLead }
  }
  if (design.status !== 'approved' || design.stale) {
    return { stage: 'design', kind: 'approve_design', owner: 'tech_lead', canAct: input.isTechLead }
  }
  if (!contract) {
    return { stage: 'contract', kind: 'draft_contract', owner: 'tech_lead', canAct: input.isTechLead }
  }
  if (contract.status !== 'approved' || contract.stale) {
    return { stage: 'contract', kind: 'approve_contract', owner: 'tech_lead', canAct: input.isTechLead }
  }
  if (input.tickets.length === 0) {
    return { stage: 'tickets', kind: 'split_tickets', owner: 'tech_lead', canAct: input.isTechLead }
  }

  const unreadyCount = input.tickets.filter(ticket => !ticket.readiness.startable).length
  if (unreadyCount > 0) {
    return { stage: 'tickets', kind: 'fix_readiness', owner: 'tech_lead', canAct: input.isTechLead, count: unreadyCount }
  }

  return { stage: 'board', kind: 'ready_for_board', owner: 'team', canAct: true, count: input.tickets.length }
}
