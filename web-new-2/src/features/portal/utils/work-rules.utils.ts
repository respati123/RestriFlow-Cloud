import type { EpicDocumentKind, Issue, IssueStatus, IssueType } from '../models/portal.model'
import { EPIC_DOCUMENT_OWNER } from '../models/portal.model'

const STORY_STATUSES: IssueStatus[] = ['draft', 'in_design', 'ready', 'in_progress', 'in_qa', 'done']
const WORK_STATUSES: IssueStatus[] = ['todo', 'in_progress', 'in_review', 'done']

export function statusesForType(type: IssueType): IssueStatus[] {
  if (type === 'epic') return []
  return type === 'story' ? STORY_STATUSES : WORK_STATUSES
}

export interface WorkRoles {
  userId: string | null
  isPm: boolean
  isTechLead: boolean
  isQa: boolean
  isBackend: boolean
}

// The server's division of work, so the portal only offers what it will accept.
export function workRules({ userId, isPm, isTechLead, isQa, isBackend }: WorkRoles) {
  const createTypes: IssueType[] = [...(isPm ? (['epic', 'task'] as const) : []), ...(isPm || isQa ? (['bug'] as const) : [])]
  const statusOptions = (issue: Pick<Issue, 'type' | 'status' | 'assigneeId'>): IssueStatus[] => {
    const all = statusesForType(issue.type)
    if ((issue.type !== 'task' && issue.type !== 'bug') || isTechLead) return all
    const retest = issue.type === 'bug' && isQa
    const mine = userId !== null && issue.assigneeId === userId && issue.status !== 'done'
    const allowed: IssueStatus[] = [
      ...(mine ? (['todo', 'in_progress', 'in_review'] as const) : []),
      ...(retest ? (['todo'] as const) : []),
    ]
    return all.filter((status) => status === issue.status || allowed.includes(status))
  }
  return {
    createTypes,
    statusOptions,
    // The tech lead assigns; QA hands a bug to an engineer. A sub-task is a step an engineer takes on their own.
    canAssign: (type: IssueType) => type === 'subtask' || isTechLead || (type === 'bug' && isQa),
    canEditContent: (issue: Pick<Issue, 'type'>) => issue.type === 'subtask' || isPm || (issue.type === 'bug' && isQa),
    canAuthorDocument: (kind: EpicDocumentKind) => ({ pm: isPm, tech_lead: isTechLead, backend: isBackend })[EPIC_DOCUMENT_OWNER[kind]],
  }
}

export type WorkRules = ReturnType<typeof workRules>
