import { cn } from 'cn'
import { AlertCircle, Check, ChevronRight, FileCode2, ListChecks, Paperclip, Plus, Sparkles, Trash2 } from 'lucide-react'
import { type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { AttachmentTile } from '@/components/ui/attachment-tile'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { IssueTypeIcon, PriorityIcon, ProgressRing, StatusIcon } from '@/components/ui/issue-indicators'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { issueTypeTone, priorityTone, roleTone, statusTone, type Tone, toneChip, toneText } from '@/components/ui/tone'
import { useIsMobile } from '@/hooks/use-mobile'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import type { Issue, IssuePriority, IssueStatus, MemberOption, StoryPoints, Ticket } from '../models/portal.model'
import { STORY_POINTS } from '../models/portal.model'
import { agentBrief } from '../utils/agent-brief.utils'
import { formatRelativeTime } from '../utils/comments.utils'
import { ReadinessBadge } from './epic-tickets.view'
import { IssueActivityView } from './issue-activity.view'
import { IssueCommentsSection } from './issue-comments.view'
import { DoneSection, RelatedSection, SubtasksSection } from './ticket-sections.view'

const PRIORITIES: IssuePriority[] = ['urgent', 'high', 'medium', 'low']

// A select that reads as plain text until hovered, like the property rows of a document. Read-only viewers see the
// same text at full contrast, not a faded control.
const INLINE_TRIGGER =
  'h-8 w-full max-w-full min-w-0 justify-between gap-1.5 border-transparent bg-transparent px-2 text-sm/5 shadow-none hover:bg-accent focus-visible:border-ring disabled:cursor-default disabled:opacity-100 disabled:hover:bg-transparent dark:bg-transparent [&>svg:last-child]:opacity-0 hover:[&>svg:last-child]:opacity-60 disabled:[&>svg:last-child]:hidden'
// The select's own dark fill would hide the status colour.
const STATUS_FILL: Partial<Record<Tone, string>> = {
  slate: 'dark:bg-tone-slate-soft',
  sky: 'dark:bg-tone-sky-soft',
  teal: 'dark:bg-tone-teal-soft',
  blue: 'dark:bg-tone-blue-soft',
  violet: 'dark:bg-tone-violet-soft',
  green: 'dark:bg-tone-green-soft',
}
const INLINE_INPUT =
  'h-8 w-full min-w-0 border-transparent bg-transparent px-2 text-sm/5 shadow-none hover:bg-accent focus-visible:border-ring disabled:cursor-default disabled:opacity-100 disabled:hover:bg-transparent dark:bg-transparent'

export function ProjectIssueDetailView({ vm, members }: { vm: ProjectsViewModel; members: MemberOption[] }) {
  const issue = vm.selectedIssue
  if (!issue) return null
  return <ProjectIssueDetailContent key={issue.id} vm={vm} members={members} issue={issue} />
}

function PropertyRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <ProjectRow className="min-h-8 min-w-0 text-xs/4 text-muted-foreground">
        <ProjectText className="truncate text-xs/4">{label}</ProjectText>
      </ProjectRow>
      <ProjectRow className="min-h-8 min-w-0 flex-wrap gap-1.5">{children}</ProjectRow>
    </>
  )
}

function IssueTitleInput({
  value: serverTitle,
  canEdit,
  onCommit,
}: {
  value: string
  canEdit: boolean
  onCommit: (nextTitle: string, clearDraft: () => void) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const title = draft ?? serverTitle
  const submit = () => {
    const trimmed = title.trim()
    if (!trimmed || trimmed === serverTitle) {
      setDraft(null)
      return
    }
    onCommit(trimmed, () => setDraft(null))
  }
  return (
    <Textarea
      value={title}
      rows={1}
      onChange={(event) => setDraft(event.target.value.replace(/\n/g, ' '))}
      onBlur={submit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          submit()
        }
      }}
      disabled={!canEdit}
      className="min-h-0 resize-none border-0 bg-transparent px-0 py-0 text-xl/7 font-medium tracking-tight shadow-none focus-visible:ring-0 disabled:cursor-default disabled:opacity-100 md:text-2xl/8 dark:bg-transparent"
      data-testid="project-detail-title"
    />
  )
}

function IssueTextareaField({
  label,
  value: serverValue,
  placeholder,
  rows,
  canEdit,
  testId,
  onCommit,
}: {
  label: string
  value: string
  placeholder?: string
  rows: number
  canEdit: boolean
  testId: string
  onCommit: (nextValue: string, clearDraft: () => void) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const value = draft ?? serverValue
  return (
    <ProjectStack className="gap-2">
      <ProjectText className="text-sm/5 font-medium text-foreground">{label}</ProjectText>
      <Textarea
        value={value}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (value !== serverValue) onCommit(value, () => setDraft(null))
          else setDraft(null)
        }}
        placeholder={placeholder}
        disabled={!canEdit}
        rows={rows}
        className="rounded-lg bg-card text-sm/6 disabled:cursor-default disabled:opacity-100"
        data-testid={testId}
      />
    </ProjectStack>
  )
}

function ChecklistAddRow({ issueId, vm }: { issueId: string; vm: ProjectsViewModel }) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  const submit = () => {
    const trimmed = draft.trim()
    if (!trimmed) return
    vm.addChecklistItem.mutate({ ref: issueId, title: trimmed }, { onSuccess: () => setDraft('') })
  }
  return (
    <ProjectRow className="gap-2 rounded-lg border border-dashed border-border bg-card px-3 py-1.5 focus-within:border-ring">
      <Plus className="size-4 shrink-0 text-muted-foreground" />
      <Input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && draft.trim()) {
            event.preventDefault()
            submit()
          }
        }}
        placeholder={t('projects.checklistPlaceholder')}
        className="h-8 border-0 bg-transparent px-0 text-sm shadow-none focus-visible:ring-0 dark:bg-transparent"
        data-testid="project-checklist-input"
      />
      {draft.trim() && (
        <Button
          size="sm"
          className="h-7 cursor-pointer text-xs"
          disabled={vm.addChecklistItem.isPending}
          onClick={submit}
          data-testid="project-checklist-add"
        >
          {t('projects.addChecklistItem')}
        </Button>
      )}
    </ProjectRow>
  )
}

// Files picked here stay on this screen only. shortcut: there is no upload endpoint yet, so tiles are a preview and are
// cleared when the panel closes; wire them to the attachment API when it exists.
// The engineer who takes the ticket names where the work goes; it does not change what the ticket delivers.
function TicketPlanSection({ ticket, vm }: { ticket: Ticket; vm: ProjectsViewModel }) {
  const { t } = useTranslation()
  const canEdit = vm.isTechLead || (!!vm.currentUserId && ticket.issue.assigneeId === vm.currentUserId)
  const [plan, setPlan] = useState({
    repo: ticket.details.repo,
    codeFollow: ticket.details.codeFollow,
    codeTouch: ticket.details.codeTouch,
  })
  const changed =
    plan.repo !== ticket.details.repo || plan.codeFollow !== ticket.details.codeFollow || plan.codeTouch !== ticket.details.codeTouch
  const fields = [
    { key: 'repo', label: t('projects.ticketPlan.repo') },
    { key: 'codeFollow', label: t('projects.ticketPlan.codeFollow') },
    { key: 'codeTouch', label: t('projects.ticketPlan.codeTouch') },
  ] as const

  return (
    <ProjectStack className="gap-2" data-testid="project-detail-ticket-plan">
      {ticket.readiness.startMissing.length > 0 && (
        <FieldDescription className={cn('text-xs/4', toneText.amber)}>{t('projects.ticketPlan.missing')}</FieldDescription>
      )}
      {fields.map((field) => (
        <Field key={field.key} className="gap-1">
          <FieldLabel htmlFor={`ticket-plan-${field.key}`} className="text-xs">
            {field.label}
          </FieldLabel>
          {field.key === 'repo' ? (
            <Input
              id={`ticket-plan-${field.key}`}
              value={plan[field.key]}
              disabled={!canEdit}
              onChange={(event) => setPlan({ ...plan, [field.key]: event.target.value })}
            />
          ) : (
            <Textarea
              id={`ticket-plan-${field.key}`}
              rows={2}
              value={plan[field.key]}
              disabled={!canEdit}
              onChange={(event) => setPlan({ ...plan, [field.key]: event.target.value })}
            />
          )}
        </Field>
      ))}
      {vm.saveTicketPlan.error && <FieldError>{vm.saveTicketPlan.error.message}</FieldError>}
      {canEdit && (
        <ProjectRow className="justify-end">
          <Button
            size="sm"
            variant="outline"
            className="h-7 cursor-pointer text-xs"
            disabled={!changed || vm.saveTicketPlan.isPending}
            onClick={() => vm.saveTicketPlan.mutate({ ref: ticket.issue.id, plan })}
            data-testid="project-detail-ticket-plan-save"
          >
            {vm.saveTicketPlan.isPending ? t('common.saving') : t('projects.ticketPlan.save')}
          </Button>
        </ProjectRow>
      )}
    </ProjectStack>
  )
}

function AttachmentsSection({ vm, issueId, canManage }: { vm: ProjectsViewModel; issueId: string; canManage: boolean }) {
  const { t } = useTranslation()
  const pickerRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState<Array<{ key: string; name: string; size: number }>>([])
  const query = vm.selectedIssueAttachments
  const attachments = query.data?.attachments ?? []
  const enabled = query.data?.enabled ?? true
  const totalCount = attachments.length + uploading.length

  const uploadFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return
    const picked = Array.from(list)
    for (const file of picked) {
      const key = `${file.name}-${file.size}-${file.lastModified}-${crypto.randomUUID()}`
      setUploading((current) => [...current, { key, name: file.name, size: file.size }])
      void vm.uploadAttachment
        .mutateAsync({ ref: issueId, file })
        .catch(() => undefined)
        .finally(() => {
          setUploading((current) => current.filter((item) => item.key !== key))
        })
    }
  }

  const error = query.error ?? vm.uploadAttachment.error ?? vm.deleteAttachment.error

  return (
    <ProjectStack className="gap-2.5" data-testid="project-detail-attachments">
      <ProjectRow className="justify-between gap-2">
        <ProjectRow className="gap-2 text-sm/5 font-medium text-foreground">
          <Paperclip className="size-4 text-muted-foreground" />
          <ProjectText>{t('projects.detail.attachments', { count: totalCount })}</ProjectText>
        </ProjectRow>
        {canManage && (
          <ProjectRow className="gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!enabled}
              title={enabled ? undefined : t('projects.detail.attachmentsUnavailable')}
              className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => pickerRef.current?.click()}
              aria-label={t('projects.detail.addAttachment')}
              data-testid="project-detail-add-attachment"
            >
              <Plus className="size-3.5" />
              {t('projects.detail.addAttachment')}
            </Button>
            <Input
              ref={pickerRef}
              type="file"
              multiple
              className="hidden"
              data-testid="project-detail-attachment-input"
              onChange={(event) => {
                uploadFiles(event.target.files)
                event.target.value = ''
              }}
            />
          </ProjectRow>
        )}
      </ProjectRow>
      {!enabled && <FieldDescription className="text-xs/4">{t('projects.detail.attachmentsUnavailable')}</FieldDescription>}
      {(attachments.length > 0 || uploading.length > 0) && (
        <ProjectRow className="flex-wrap gap-2">
          {attachments.map((file) => {
            const canDelete =
              canManage && (vm.isApprover || vm.selectedIssue?.assigneeId === vm.currentUserId || file.uploadedBy === vm.currentUserId)
            return (
              <AttachmentTile
                key={file.id}
                name={file.fileName}
                size={file.sizeBytes}
                downloadHref={file.downloadUrl}
                downloadLabel={t('projects.detail.download')}
                onRemove={canDelete ? () => vm.deleteAttachment.mutate({ ref: issueId, attachmentId: file.id }) : undefined}
                removing={vm.deleteAttachment.isPending && vm.deleteAttachment.variables?.attachmentId === file.id}
                removeLabel={t('projects.detail.removeAttachment')}
                data-testid={`project-detail-attachment-${file.id}`}
              />
            )
          })}
          {uploading.map((file) => (
            <AttachmentTile
              key={file.key}
              name={file.name}
              size={file.size}
              meta={<ProjectText className={cn('text-xs', toneText.blue)}>{t('projects.detail.uploading')}</ProjectText>}
            />
          ))}
        </ProjectRow>
      )}
      {error && <FieldError>{error.message}</FieldError>}
    </ProjectStack>
  )
}

function ProjectIssueDetailContent({ vm, members, issue }: { vm: ProjectsViewModel; members: MemberOption[]; issue: Issue }) {
  const { t, i18n } = useTranslation()
  const isMobile = useIsMobile()
  const ticket = vm.selectedTicket.data
  const project = vm.activeProject
  const parentEpic = issue.parentId ? (vm.epicList.find((epic) => epic.id === issue.parentId) ?? null) : null
  const currentSprintId = vm.sprints.find((s) => s.issues.some((item) => item.id === issue.id))?.id ?? issue.sprintId ?? null

  const [briefCopied, setBriefCopied] = useState(false)
  const [humanNotReadyWarning, setHumanNotReadyWarning] = useState(false)
  const [startDateDraft, setStartDateDraft] = useState<string | null>(null)
  const [dueDateDraft, setDueDateDraft] = useState<string | null>(null)
  const [dateOrderError, setDateOrderError] = useState(false)

  const startDate = startDateDraft ?? issue.startDate ?? ''
  const dueDate = dueDateDraft ?? issue.dueDate ?? ''

  const patchField = (patch: Parameters<typeof vm.updateIssue.mutate>[0]['patch']) => {
    if (patch.status === 'in_progress' && ticket && !ticket.readiness.startable) setHumanNotReadyWarning(true)
    vm.updateIssue.mutate({ ref: issue.id, patch })
  }

  const saveDates = (nextStart: string, nextDue: string) => {
    if (nextStart && nextDue && nextStart > nextDue) {
      setDateOrderError(true)
      return
    }
    setDateOrderError(false)
    const patch: { startDate?: string | null; dueDate?: string | null } = {}
    if (nextStart !== (issue.startDate ?? '')) patch.startDate = nextStart || null
    if (nextDue !== (issue.dueDate ?? '')) patch.dueDate = nextDue || null
    if (Object.keys(patch).length > 0) {
      vm.updateIssue.mutate(
        { ref: issue.id, patch },
        {
          onSettled: () => {
            setStartDateDraft(null)
            setDueDateDraft(null)
          },
        },
      )
    }
  }

  const copyAgentBrief = () => {
    if (!ticket) return
    void navigator.clipboard?.writeText(agentBrief(ticket, parentEpic, vm.workspaceId))
    setBriefCopied(true)
    window.setTimeout(() => setBriefCopied(false), 1500)
  }

  const openEpic = () => {
    if (!parentEpic) return
    vm.setSelectedIssueId(null)
    vm.openEpicWorkspace(parentEpic.id)
  }

  const checklistItems = vm.checklist.data ?? []
  const checklistDone = checklistItems.filter((item) => item.done).length
  const checklistPercent = checklistItems.length > 0 ? Math.round((checklistDone / checklistItems.length) * 100) : 0
  const commentCount = vm.selectedIssueComments.data?.length ?? 0
  const statusChoices = vm.rules.statusOptions(issue)
  const canAssign = vm.canEdit && vm.rules.canAssign(issue.type)
  const canEditContent = vm.canEdit && vm.rules.canEditContent(issue)
  const parentTicket = issue.type === 'subtask' ? vm.allIssues.data?.find((item) => item.id === issue.parentId) : undefined
  const createdBy = members.find((member) => member.id === issue.createdBy)?.email
  const locale = i18n.resolvedLanguage === 'id' ? 'id-ID' : 'en-US'

  const statusBlock = (
    <ProjectStack className="gap-2">
      <ProjectRow className="flex-wrap gap-2">
        {issue.type !== 'epic' && (
          <Select
            value={issue.status ?? ''}
            disabled={!vm.canEdit || statusChoices.length < 2}
            onValueChange={(value) => patchField({ status: value as IssueStatus })}
          >
            <SelectTrigger
              className={cn(
                'w-auto gap-2 font-medium shadow-none disabled:opacity-100',
                toneChip[statusTone(issue.status)],
                STATUS_FILL[statusTone(issue.status)],
              )}
              aria-label={t('projects.statusLabel')}
              data-testid="project-detail-status"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusChoices.map((status) => (
                <SelectItem key={status} value={status}>
                  <ProjectRow className="gap-2">
                    <StatusIcon status={status} />
                    <ProjectText className={cn('font-medium', toneText[statusTone(status)])}>{t(`projects.status.${status}`)}</ProjectText>
                  </ProjectRow>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {ticket && <ReadinessBadge readiness={ticket.readiness} />}
      </ProjectRow>
      {ticket && (ticket.readiness.override || ticket.readiness.failing.length > 0) && (
        <ProjectStack className="gap-1" data-testid="project-detail-ticket-summary">
          {ticket.readiness.override && (
            <FieldDescription className={cn('text-xs/4', toneText.amber)}>
              {t('projects.readiness.overrideReason', { reason: ticket.readiness.override.reason })}
            </FieldDescription>
          )}
          {ticket.readiness.failing.map((miss) => (
            <ProjectRow key={miss.item} className="gap-1.5 text-xs/4 text-destructive">
              <AlertCircle className="size-3.5 shrink-0" />
              <FieldDescription className="text-xs/4 text-destructive">{`${miss.item}. ${miss.reason}`}</FieldDescription>
            </ProjectRow>
          ))}
        </ProjectStack>
      )}
    </ProjectStack>
  )

  const propertiesGrid = (
    <ProjectPane className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5" data-testid="project-detail-properties">
      {createdBy && (
        <PropertyRow label={t('projects.detail.createdBy')}>
          <ProjectText className="truncate px-2">{createdBy}</ProjectText>
        </PropertyRow>
      )}

      <PropertyRow label={t('projects.priorityLabel')}>
        <Select
          value={issue.priority}
          disabled={!canEditContent}
          onValueChange={(value) => patchField({ priority: value as IssuePriority })}
        >
          <SelectTrigger className={INLINE_TRIGGER} data-testid="project-detail-priority">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRIORITIES.map((priority) => (
              <SelectItem key={priority} value={priority}>
                <Badge variant="secondary" className={cn('gap-1 font-normal', toneChip[priorityTone(priority)])}>
                  <PriorityIcon priority={priority} className="size-3" />
                  {t(`projects.priority.${priority}`)}
                </Badge>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </PropertyRow>

      <PropertyRow label={t('projects.assigneeLabel')}>
        <Select
          value={issue.assigneeId ?? 'unassigned'}
          disabled={!canAssign}
          onValueChange={(value) => patchField({ assigneeId: value === 'unassigned' ? null : value })}
        >
          <SelectTrigger className={INLINE_TRIGGER} data-testid="project-detail-assignee">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="unassigned">
              <ProjectText className="text-muted-foreground">{t('projects.unassigned')}</ProjectText>
            </SelectItem>
            {members.map((member) => (
              <SelectItem key={member.id} value={member.id}>
                <ProjectRow className="min-w-0 gap-2">
                  <Avatar name={member.email} size="sm" className="size-5 shrink-0" />
                  <ProjectText className="truncate">{member.email}</ProjectText>
                </ProjectRow>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </PropertyRow>

      {project?.mode === 'scrum' && issue.type !== 'epic' && (
        <PropertyRow label={t('projects.sprintLabel')}>
          <Select
            value={currentSprintId ?? 'backlog'}
            disabled={!vm.isApprover}
            onValueChange={(value) => void vm.moveIssueToSprint(issue, value === 'backlog' ? null : value)}
          >
            <SelectTrigger className={INLINE_TRIGGER} data-testid="project-detail-sprint">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="backlog">{t('projects.noSprint')}</SelectItem>
              {vm.sprints
                .filter((s) => s.status !== 'closed')
                .map((sprint) => (
                  <SelectItem key={sprint.id} value={sprint.id}>
                    {sprint.name}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </PropertyRow>
      )}

      {issue.type !== 'epic' && (
        <PropertyRow label={t('projects.epicLabel')}>
          <Select
            value={issue.parentId ?? 'none'}
            disabled={!canEditContent}
            onValueChange={(value) => patchField({ parentId: value === 'none' ? null : value })}
          >
            <SelectTrigger className={INLINE_TRIGGER} data-testid="project-detail-epic">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t('projects.noEpic')}</SelectItem>
              {vm.epicList.map((epic) => (
                <SelectItem key={epic.id} value={epic.id}>
                  <ProjectRow className="min-w-0 gap-2">
                    <Badge variant="secondary" className={`shrink-0 font-mono font-normal ${toneChip.violet}`}>
                      {epic.featureCode ?? epic.key}
                    </Badge>
                    <ProjectText className="truncate">{epic.title}</ProjectText>
                  </ProjectRow>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PropertyRow>
      )}

      {(issue.type === 'story' || issue.type === 'task' || issue.type === 'bug') && (
        <PropertyRow label={t('projects.releases.fieldLabel')}>
          {vm.isApprover ? (
            <Select
              value={issue.releaseId ?? 'none'}
              disabled={Boolean(vm.releaseList.find((rel) => rel.id === issue.releaseId)?.releasedAt)}
              onValueChange={(value) => patchField({ releaseId: value === 'none' ? null : value })}
            >
              <SelectTrigger className={INLINE_TRIGGER} data-testid="project-detail-release">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t('projects.releases.unreleased')}</SelectItem>
                {vm.releaseList
                  .filter((rel) => rel.status === 'planned' || rel.id === issue.releaseId)
                  .map((rel) => (
                    <SelectItem key={rel.id} value={rel.id}>{`${rel.name} (${t(`projects.releases.status.${rel.status}`)})`}</SelectItem>
                  ))}
              </SelectContent>
            </Select>
          ) : (
            <ProjectText className="px-2">{issue.releaseName ?? t('projects.releases.unreleased')}</ProjectText>
          )}
        </PropertyRow>
      )}

      {issue.type !== 'epic' && issue.type !== 'subtask' && (
        <PropertyRow label={t('projects.pointsLabel')}>
          <Select
            value={issue.points ? String(issue.points) : 'none'}
            disabled={!vm.canEdit}
            onValueChange={(value) => patchField({ points: value === 'none' ? null : (Number(value) as StoryPoints) })}
          >
            <SelectTrigger className={INLINE_TRIGGER} data-testid="project-detail-points">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t('projects.noPoints')}</SelectItem>
              {STORY_POINTS.map((point) => (
                <SelectItem key={point} value={String(point)}>
                  {t('projects.pointsShort', { count: point })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PropertyRow>
      )}

      <PropertyRow label={t('projects.detail.tags')}>
        <ProjectRow className="flex-wrap gap-1.5 px-2 py-1">
          <Badge variant="secondary" className={cn('font-normal', toneChip[issueTypeTone(issue.type)])}>
            {t(`projects.type.${issue.type}`)}
          </Badge>
          {issue.role && (
            <Badge variant="secondary" className={cn('font-normal', toneChip[roleTone(issue.role)])}>
              {t(`projects.discipline.${issue.role}`)}
            </Badge>
          )}
          {issue.size && (
            <Badge variant="outline" className="font-mono font-normal">
              {issue.size}
            </Badge>
          )}
        </ProjectRow>
      </PropertyRow>
    </ProjectPane>
  )

  const sidePanels = (
    <ProjectStack className="gap-4">
      {propertiesGrid}

      <ProjectStack className="gap-1.5">
        <ProjectText className="text-xs/4 text-muted-foreground">{t('projects.detail.dates')}</ProjectText>
        <ProjectPane className="grid grid-cols-2 gap-1.5">
          <Input
            id="project-detail-start-date"
            type="date"
            value={startDate}
            max={dueDate || undefined}
            disabled={!canEditContent}
            aria-label={t('projects.startDateLabel')}
            onChange={(event) => {
              setStartDateDraft(event.target.value)
              saveDates(event.target.value, dueDate)
            }}
            className={cn(INLINE_INPUT, 'h-7 border-border bg-background px-2 text-xs dark:bg-background')}
            data-testid="project-detail-start-date"
          />
          <Input
            id="project-detail-due-date"
            type="date"
            value={dueDate}
            min={startDate || undefined}
            disabled={!canEditContent}
            aria-label={t('projects.dueDateLabel')}
            onChange={(event) => {
              setDueDateDraft(event.target.value)
              saveDates(startDate, event.target.value)
            }}
            className={cn(INLINE_INPUT, 'h-7 border-border bg-background px-2 text-xs dark:bg-background')}
            data-testid="project-detail-due-date"
          />
        </ProjectPane>
        {dateOrderError && (
          <FieldError className="w-full" data-testid="project-detail-date-error">
            {t('projects.dateOrderError')}
          </FieldError>
        )}
      </ProjectStack>

      {ticket && (
        <>
          <Separator />
          <Collapsible defaultOpen>
            <CollapsibleTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                className="group h-7 w-full cursor-pointer justify-start gap-1.5 px-0 text-xs font-medium text-foreground hover:bg-transparent"
              >
                <ChevronRight className="size-3.5 text-muted-foreground transition-transform duration-150 group-data-[state=open]:rotate-90" />
                <FileCode2 className="size-3.5 text-muted-foreground" />
                {t('projects.ticketPlan.title')}
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent>
              <ProjectPane className="pt-2">
                <TicketPlanSection
                  key={`${ticket.issue.id}:${ticket.details.repo}:${ticket.details.codeFollow}:${ticket.details.codeTouch}`}
                  ticket={ticket}
                  vm={vm}
                />
              </ProjectPane>
            </CollapsibleContent>
          </Collapsible>
        </>
      )}

      <ProjectText className="text-xs/4 text-muted-foreground">
        {`${t('projects.detail.created', { date: new Date(issue.createdAt).toLocaleDateString(locale) })} · ${t('projects.detail.updated', { when: formatRelativeTime(issue.updatedAt, locale) })}`}
      </ProjectText>
    </ProjectStack>
  )

  const comments = vm.selectedCommentKind && (
    <IssueCommentsSection vm={vm} targetKind={vm.selectedCommentKind} targetId={issue.id} members={members} showTitle={false} />
  )

  const mainDetailContent = (
    <ProjectStack className="gap-6">
      {humanNotReadyWarning && (
        <Alert data-testid="project-human-not-ready-warning">
          <AlertTitle>{t('projects.humanNotReadyTitle')}</AlertTitle>
          <AlertDescription>{t('projects.humanNotReadyDescription')}</AlertDescription>
        </Alert>
      )}

      {isMobile && statusBlock}

      <ProjectStack className="gap-2.5">
        <IssueTitleInput
          value={issue.title}
          canEdit={canEditContent}
          onCommit={(nextTitle, clearDraft) =>
            vm.updateIssue.mutate({ ref: issue.id, patch: { title: nextTitle } }, { onSettled: clearDraft })
          }
        />
        {ticket?.details.goal && (
          <ProjectStack className="gap-1.5 border-l-2 border-primary/50 pl-3.5">
            <ProjectText className="text-sm/6 text-foreground/90">{ticket.details.goal}</ProjectText>
            {ticket.details.outOfScope && (
              <ProjectText className="text-xs/5 text-muted-foreground">
                {`${t('projects.outOfScopeLabel')}: ${ticket.details.outOfScope}`}
              </ProjectText>
            )}
          </ProjectStack>
        )}
      </ProjectStack>

      {(canEditContent || issue.description) && (
        <IssueTextareaField
          label={t('projects.descriptionLabel')}
          value={issue.description}
          placeholder={t('projects.descriptionPlaceholder')}
          rows={3}
          canEdit={canEditContent}
          testId="project-detail-description"
          onCommit={(next, clearDraft) => vm.updateIssue.mutate({ ref: issue.id, patch: { description: next } }, { onSettled: clearDraft })}
        />
      )}

      {issue.type === 'story' && (
        <IssueTextareaField
          label={t('projects.acceptanceCriteriaLabel')}
          value={issue.acceptanceCriteria}
          rows={3}
          canEdit={canEditContent}
          testId="project-detail-ac"
          onCommit={(next, clearDraft) =>
            vm.updateIssue.mutate({ ref: issue.id, patch: { acceptanceCriteria: next } }, { onSettled: clearDraft })
          }
        />
      )}

      {issue.type !== 'epic' && <DoneSection vm={vm} ticket={ticket} />}

      {issue.type !== 'epic' && issue.type !== 'subtask' && <SubtasksSection vm={vm} issue={issue} members={members} />}

      <ProjectStack className="gap-2.5">
        <ProjectRow className="justify-between gap-2">
          <ProjectRow className="gap-2">
            <ListChecks className="size-3.5 text-muted-foreground" />
            <ProjectText className="text-sm/5 font-medium text-foreground">{t('projects.checklistTitle')}</ProjectText>
          </ProjectRow>
          {checklistItems.length > 0 && (
            <ProjectRow className="gap-1.5">
              <ProgressRing value={checklistPercent} />
              <ProjectText className="font-mono text-xs/4 text-muted-foreground">{`${checklistDone}/${checklistItems.length}`}</ProjectText>
            </ProjectRow>
          )}
        </ProjectRow>
        {checklistItems.length === 0 && <FieldDescription className="text-sm">{t('projects.checklistEmpty')}</FieldDescription>}
        {checklistItems.map((item) => (
          <ProjectRow key={item.id} className="group/check gap-3 rounded-lg border border-border bg-card px-3 py-2">
            <Checkbox
              checked={item.done}
              disabled={!vm.canEdit}
              onCheckedChange={(checked) => vm.toggleChecklistItem.mutate({ ref: issue.id, itemId: item.id, done: checked === true })}
              data-testid={`project-checklist-toggle-${item.id}`}
            />
            <ProjectText
              className={cn('min-w-0 flex-1 text-sm/5', item.done ? 'text-muted-foreground line-through' : 'font-medium text-foreground')}
            >
              {item.title}
            </ProjectText>
            {vm.canEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="size-7 shrink-0 cursor-pointer text-muted-foreground opacity-0 group-hover/check:opacity-100 focus-visible:opacity-100"
                aria-label={t('common.remove')}
                onClick={() => vm.deleteChecklistItem.mutate({ ref: issue.id, itemId: item.id })}
                data-testid={`project-checklist-delete-${item.id}`}
              >
                <Trash2 className="size-3.5" />
              </Button>
            )}
          </ProjectRow>
        ))}
        {vm.canEdit && <ChecklistAddRow issueId={issue.id} vm={vm} />}
      </ProjectStack>

      {issue.type !== 'epic' && <RelatedSection vm={vm} issue={issue} parentEpic={parentEpic} />}

      <AttachmentsSection vm={vm} issueId={issue.id} canManage={vm.canManageAttachments} />

      <Separator />

      {(vm.updateIssue.error || vm.publishIssue.error) && (
        <FieldError>{(vm.updateIssue.error ?? vm.publishIssue.error)?.message}</FieldError>
      )}

      <ProjectStack className="gap-2" data-testid="project-detail-activity">
        <ProjectText className="text-sm/5 font-medium text-foreground">{t('projects.activity.title')}</ProjectText>
        <Tabs defaultValue="all" className="gap-4">
          <TabsList variant="line" className="w-full justify-start gap-4 border-b border-border px-0" data-testid="project-issue-feed-tabs">
            <TabsTrigger value="all" className="flex-none cursor-pointer px-0" data-testid="project-issue-tab-all">
              {t('projects.detail.activityAll')}
            </TabsTrigger>
            {vm.selectedCommentKind && (
              <TabsTrigger value="discussion" className="flex-none cursor-pointer gap-1.5 px-0" data-testid="project-issue-tab-discussion">
                {t('projects.comments.title')}
                <Badge variant="secondary" className={cn('h-4 px-1.5 text-xs font-normal', commentCount > 0 && toneChip.blue)}>
                  {commentCount}
                </Badge>
              </TabsTrigger>
            )}
            <TabsTrigger value="activity" className="flex-none cursor-pointer px-0" data-testid="project-issue-tab-activity">
              {t('projects.detail.history')}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="all">
            <ProjectStack className="gap-6">
              {comments}
              <IssueActivityView vm={vm} members={members} />
            </ProjectStack>
          </TabsContent>
          {vm.selectedCommentKind && <TabsContent value="discussion">{comments}</TabsContent>}
          <TabsContent value="activity">
            <IssueActivityView vm={vm} members={members} />
          </TabsContent>
        </Tabs>
      </ProjectStack>

      {isMobile && sidePanels}
    </ProjectStack>
  )

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) vm.setSelectedIssueId(null)
      }}
    >
      <DialogContent
        className="flex h-[min(92vh,880px)] w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border-border bg-background p-0 sm:max-w-5xl"
        // Opening the popup should not light up the first breadcrumb link; focus stays inside it for the keyboard.
        onOpenAutoFocus={(event) => event.preventDefault()}
        data-testid="project-issue-detail-sheet"
      >
        <ProjectRow className="min-h-13 flex-wrap justify-between gap-2 border-b border-border bg-card px-4 py-2.5 pr-12 sm:pl-6">
          <ProjectRow className="min-w-0 flex-wrap gap-1.5 text-sm text-muted-foreground">
            <ProjectText className="font-mono text-xs">{project?.key ?? ''}</ProjectText>
            {parentEpic && (
              <>
                <ProjectText className="text-xs">/</ProjectText>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 cursor-pointer px-1.5 font-mono text-xs text-muted-foreground"
                  onClick={openEpic}
                >
                  {parentEpic.featureCode ?? parentEpic.key}
                </Button>
              </>
            )}
            {parentTicket && (
              <>
                <ProjectText className="text-xs">/</ProjectText>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-6 cursor-pointer px-1.5 font-mono text-xs text-muted-foreground"
                  onClick={() => vm.setSelectedIssueId(parentTicket.id)}
                >
                  {parentTicket.ticketCode ?? parentTicket.key}
                </Button>
              </>
            )}
            <ProjectText className="text-xs">/</ProjectText>
            <IssueTypeIcon type={issue.type} />
            <ProjectText className="font-mono text-xs font-medium text-foreground">
              {issue.ticketCode ?? issue.featureCode ?? issue.key}
            </ProjectText>
            <Badge variant="secondary" className={`text-xs font-normal ${toneChip[issueTypeTone(issue.type)]}`}>
              {t(`projects.type.${issue.type}`)}
            </Badge>
            {!issue.publishedAt && (
              <Badge variant="outline" className="text-xs font-normal">
                {t('projects.draftBadge')}
              </Badge>
            )}
          </ProjectRow>
          <ProjectRow className="gap-2">
            {ticket && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 cursor-pointer gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={copyAgentBrief}
                data-testid="project-detail-copy-brief"
              >
                {briefCopied ? <Check className="size-3.5 text-success" /> : <Sparkles className="size-3.5" />}
                {briefCopied ? t('common.copied') : t('projects.copyAgentBrief')}
              </Button>
            )}
            <ProjectText className="text-xs text-muted-foreground">
              {vm.updateIssue.isPending ? t('common.saving') : t('projects.savedIndicator')}
            </ProjectText>
            {!issue.publishedAt && vm.isApprover && (
              <Button
                variant="outline"
                size="sm"
                className="h-7 cursor-pointer text-xs"
                disabled={vm.publishIssue.isPending}
                onClick={() => vm.publishIssue.mutate(issue.id)}
                data-testid="project-detail-publish"
              >
                {t('projects.publishAction')}
              </Button>
            )}
          </ProjectRow>
        </ProjectRow>
        <DialogTitle className="sr-only">{issue.title}</DialogTitle>
        <DialogDescription className="sr-only">{t('projects.issueDetailHint')}</DialogDescription>

        {isMobile ? (
          <ScrollArea className="min-h-0 flex-1" viewportClassName="h-full [&>div]:!block">
            <ProjectPane className="px-4 py-4">{mainDetailContent}</ProjectPane>
          </ScrollArea>
        ) : (
          <ProjectPane className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_300px] lg:grid-cols-[minmax(0,1fr)_320px]">
            <ScrollArea className="min-h-0 h-full" viewportClassName="h-full [&>div]:!block">
              <ProjectPane className="px-7 py-6">{mainDetailContent}</ProjectPane>
            </ScrollArea>
            <ScrollArea className="min-h-0 h-full border-l border-border bg-card/40" viewportClassName="h-full [&>div]:!block">
              <ProjectStack className="gap-4 p-5">
                {statusBlock}
                <Separator />
                {sidePanels}
              </ProjectStack>
            </ScrollArea>
          </ProjectPane>
        )}
      </DialogContent>
    </Dialog>
  )
}
