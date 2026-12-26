import * as z from 'zod'
import { SPEC_MAX_LENGTH } from '@/models/epic-document'
import { ISSUE_TYPES } from '@/models/issue'

// These schemas check the shape and the size of a request. The rules of the domain, such as which points are allowed,
// stay in the services. Unknown keys are refused, so a typo in a client fails loudly.
const id = z.string().min(1).max(100)
const nullableId = id.nullable().optional()

export const createIssueBody = z.strictObject({
  type: z.enum(ISSUE_TYPES),
  title: z.string().max(1000),
  description: z.string().max(20_000).optional(),
  acceptanceCriteria: z.string().max(20_000).optional(),
  parentId: nullableId,
  points: z.number().int().nullable().optional(),
  priority: z.string().max(20).optional(),
  role: z.string().max(20).nullable().optional(),
  assigneeId: nullableId,
  startDate: z.string().max(10).nullable().optional(),
  dueDate: z.string().max(10).nullable().optional(),
  sourceDocumentId: nullableId,
  sourceVersion: z.number().int().min(1).nullable().optional(),
  sourceSection: z.string().max(300).nullable().optional(),
  featurePrefix: z.string().max(20).nullable().optional(),
})

export const updateIssueBody = z.strictObject({
  title: z.string().max(1000).optional(),
  description: z.string().max(20_000).optional(),
  acceptanceCriteria: z.string().max(20_000).optional(),
  status: z.string().max(30).optional(),
  points: z.number().int().nullable().optional(),
  priority: z.string().max(20).optional(),
  parentId: nullableId,
  assigneeId: nullableId,
  releaseId: nullableId,
  startDate: z.string().max(10).nullable().optional(),
  dueDate: z.string().max(10).nullable().optional(),
  featurePrefix: z.string().max(20).optional(),
})

// The spec, design and contract of an epic. The service checks which sections each kind needs.
const sections = z.record(z.string().max(60), z.string().max(SPEC_MAX_LENGTH))
export const epicDocumentBody = z.strictObject({ kind: z.enum(['spec', 'design', 'contract']), title: z.string().max(1000).optional(), sections })
export const epicDocumentReviseBody = z.strictObject({ expectedVersion: z.number().int().min(1), title: z.string().max(1000).optional(), sections })

// Acceptance criteria of an epic. The service names missing Given, When or Then parts.
export const criterionBody = z.strictObject({
  flow: z.string().max(1000).optional(),
  title: z.string().max(1000).optional(),
  given: z.string().max(5000).optional(),
  when: z.string().max(5000).optional(),
  then: z.array(z.string().max(5000)).max(50).optional(),
})
export const criterionStrikeBody = z.strictObject({ reason: z.string().max(2000) })
const mappingEntry = z.strictObject({ repo: z.string().max(20), component: z.string().max(1000), testLevel: z.string().max(20) })
export const criterionMappingBody = z.strictObject({ entries: z.array(mappingEntry).max(50) })
export const criterionTestCaseBody = z.strictObject({
  title: z.string().max(1000),
  precondition: z.string().max(5000).optional(),
  steps: z.array(z.string().max(5000)).max(100),
  expected: z.array(z.string().max(5000)).max(100),
  kind: z.enum(['positive', 'negative']).optional(),
})
export const issueCriteriaBody = z.strictObject({ numbers: z.array(z.number().int()).max(100) })

// The ticket fields of a task. The service checks lengths and shapes, and says in the readiness what is still missing.
const ticketCheck = z.strictObject({ given: z.string().max(5000), when: z.string().max(5000), then: z.array(z.string().max(5000)).max(50) })
const requiredTest = z.strictObject({ case: z.string().max(2000), unhappy: z.boolean() })
export const ticketBody = z.strictObject({
  role: z.string().max(20).optional(),
  repo: z.string().max(1000).optional(),
  goal: z.string().max(10_000).optional(),
  scope: z.string().max(10_000).optional(),
  designNotes: z.string().max(20_000).optional(),
  codeFollow: z.string().max(5000).optional(),
  codeTouch: z.string().max(5000).optional(),
  ticketAcs: z.array(ticketCheck).max(100).optional(),
  requiredTests: z.array(requiredTest).max(200).optional(),
  outOfScope: z.string().max(10_000).optional(),
  skills: z.array(z.string().max(200)).max(100).optional(),
  size: z.enum(['S', 'M', 'L']).nullable().optional(),
  usesApi: z.boolean().optional(),
  openQuestions: z.string().max(10_000).optional(),
})
export const readinessOverrideBody = z.strictObject({ reason: z.string().max(500) })
// The engineer's part of a ticket: where the work happens. Nothing else can be changed through it.
export const ticketPlanBody = z.strictObject({ repo: z.string().max(200).optional(), codeFollow: z.string().max(2000).optional(), codeTouch: z.string().max(4000).optional() })
export const epicUiDesignBody = z.strictObject({ title: z.string().max(1000), url: z.string().max(4000), note: z.string().max(1000).optional() })
export const ticketDependenciesBody = z.strictObject({ refs: z.array(id).max(30) })

export const rankBody = z.strictObject({ afterId: nullableId, beforeId: nullableId })
export const checklistAddBody = z.strictObject({ title: z.string().max(1000) })
export const checklistDoneBody = z.strictObject({ done: z.boolean() })
export const linkAddBody = z.strictObject({ toId: id, kind: z.enum(['blocks', 'relates', 'found_in']) })
export const attachmentPresignBody = z.strictObject({
  fileName: z.string().min(1).max(300),
  contentType: z.string().max(200).optional(),
  sizeBytes: z.number().int().min(1),
})

export const sprintBody = z.strictObject({
  name: z.string().max(1000),
  goal: z.string().max(5000).optional(),
  startsOn: z.string().max(10),
  endsOn: z.string().max(10),
})
export const sprintPatchBody = z.strictObject({
  name: z.string().max(1000).optional(),
  goal: z.string().max(5000).optional(),
  startsOn: z.string().max(10).optional(),
  endsOn: z.string().max(10).optional(),
})
export const sprintItemBody = z.strictObject({ issueId: id, overrideReason: z.string().max(2000).optional() })
export const sprintCloseBody = z.strictObject({ carryTo: id })

export const projectSettingsBody = z.strictObject({
  key: z.string().max(20).optional(),
  mode: z.enum(['scrum', 'kanban']).optional(),
  productGoal: z.string().max(10_000).optional(),
})

export const issueListQuery = z.strictObject({
  type: z.enum(ISSUE_TYPES).optional(),
  sprint: id.optional(),
  epic: id.optional(),
  q: z.string().max(60).optional(),
})

const outlineStory = z.strictObject({
  title: z.string().max(1000),
  description: z.string().max(20_000).optional(),
  acceptanceCriteria: z.string().max(20_000).optional(),
  points: z.number().int().nullable().optional(),
  sourceSection: z.string().max(300).nullable().optional(),
})
const outlineEpic = z.strictObject({
  title: z.string().max(1000),
  description: z.string().max(20_000).optional(),
  sourceSection: z.string().max(300).nullable().optional(),
  stories: z.array(outlineStory).max(200).optional(),
})
export const draftBacklogBody = z.strictObject({ epics: z.array(outlineEpic).max(50).optional() })
