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
  // Whether the member holds this project role: the owner holds every one, a viewer none.
  holds: (role: string | null) => boolean
}

// The server's division of work, so the portal only offers what it will accept.
export function workRules({ userId, isPm, isTechLead, isQa, isBackend, holds }: WorkRoles) {
  const createTypes: IssueType[] = [...(isPm ? (['epic', 'task'] as const) : []), ...(isPm || isQa ? (['bug'] as const) : [])]
  const statusOptions = (issue: Pick<Issue, 'type' | 'status' | 'assigneeId'> & { role?: string | null }): IssueStatus[] => {
    const all = statusesForType(issue.type)
    const mineAny = userId !== null && issue.assigneeId === userId
    // The server's rules for a story: PM, tech lead and QA move it, and only the PM and QA finish it.
    if (issue.type === 'story') {
      if (!(isPm || isTechLead || isQa)) return all.filter((status) => status === issue.status)
      return all.filter((status) => status !== 'done' || status === issue.status || isPm || isQa)
    }
    if (issue.type === 'subtask')
      return isPm || isTechLead || mineAny || holds(issue.role ?? null) ? all : all.filter((status) => status === issue.status)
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
