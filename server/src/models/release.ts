import { z } from 'zod'
import { isCalendarDate } from '@/lib/calendar-date'
import type { IssueRow } from '@/models/issue'

export const RELEASE_STATUSES = ['planned', 'released', 'archived'] as const
export type ReleaseStatus = (typeof RELEASE_STATUSES)[number]

export const MAX_RELEASE_CHECKLIST = 50

const calendarDateSchema = z
  .string()
  .trim()
  .refine(value => isCalendarDate(value), { message: 'Invalid calendar date' })

export const releaseChecklistItemSchema = z.object({
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(200),
  done: z.boolean(),
})

export type ReleaseChecklistItem = z.infer<typeof releaseChecklistItemSchema>

export const STARTER_RELEASE_CHECKLIST: ReleaseChecklistItem[] = [
  { id: 'chk_qa', title: 'QA verification passed on staging', done: false },
  { id: 'chk_migrations', title: 'Database migrations and rollback plan verified', done: false },
  { id: 'chk_notes', title: 'Release notes reviewed with team', done: false },
]

export const createReleaseBody = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(2000).optional().default(''),
  targetDate: calendarDateSchema.nullable().optional().default(null),
  withStarterChecklist: z.boolean().optional().default(true),
  checklist: z.array(releaseChecklistItemSchema).max(MAX_RELEASE_CHECKLIST).optional(),
})

export const updateReleaseBody = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().max(2000).optional(),
  targetDate: calendarDateSchema.nullable().optional(),
  releaseNotes: z.string().max(30_000).optional(),
  checklist: z.array(releaseChecklistItemSchema).max(MAX_RELEASE_CHECKLIST).optional(),
})

export const assignReleaseIssuesBody = z.object({
  addIssueIds: z.array(z.string().trim().min(1).max(100)).max(200).optional().default([]),
  removeIssueIds: z.array(z.string().trim().min(1).max(100)).max(200).optional().default([]),
  addFromSprintId: z.string().trim().min(1).max(100).optional(),
  addFromEpicId: z.string().trim().min(1).max(100).optional(),
})

export const publishReleaseBody = z.object({
  incompleteAction: z.enum(['keep', 'unassign', 'move']).optional().default('keep'),
  targetReleaseId: z.string().trim().min(1).max(100).nullable().optional(),
})

export interface ProjectReleaseSummary {
  id: string
  projectId: string
  name: string
  description: string
  status: ReleaseStatus
  targetDate: string | null
  releasedAt: Date | null
  totalIssues: number
  doneIssues: number
  totalPoints: number
  donePoints: number
  checklistTotal: number
  checklistDone: number
  createdBy: string | null
  updatedBy: string | null
  createdAt: Date
  updatedAt: Date
}

export interface ProjectRelease extends ProjectReleaseSummary {
  releaseNotes: string
  checklist: ReleaseChecklistItem[]
  issues: IssueRow[]
}

function issueLabel(issue: Pick<IssueRow, 'key' | 'ticketCode' | 'title'>): string {
  const code = issue.ticketCode ?? issue.key
  return `- **${code}** ${issue.title}`
}

export function generateReleaseNotesMarkdown(
  release: Pick<ProjectReleaseSummary, 'name' | 'targetDate' | 'releasedAt' | 'description'>,
  issues: Array<Pick<IssueRow, 'id' | 'key' | 'ticketCode' | 'title' | 'type' | 'status'>>,
): string {
  const doneIssues = issues.filter(issue => issue.status === 'done')
  const features = doneIssues.filter(issue => issue.type === 'story')
  const tasks = doneIssues.filter(issue => issue.type === 'task')
  const bugs = doneIssues.filter(issue => issue.type === 'bug')

  const dateLabel = release.releasedAt
    ? release.releasedAt.toISOString().slice(0, 10)
    : release.targetDate
      ? release.targetDate
      : null

  const lines: string[] = [
    dateLabel ? `# ${release.name} (${dateLabel})` : `# ${release.name}`,
  ]
  if (release.description.trim()) {
    lines.push('', release.description.trim())
  }
  if (features.length > 0) {
    lines.push('', '### Features', ...features.map(issueLabel))
  }
  if (tasks.length > 0) {
    lines.push('', '### Improvements & Tasks', ...tasks.map(issueLabel))
  }
  if (bugs.length > 0) {
    lines.push('', '### Bug Fixes', ...bugs.map(issueLabel))
  }
  if (doneIssues.length === 0) {
    lines.push('', '_No completed issues included in this release yet._')
  }
  return lines.join('\n')
}
