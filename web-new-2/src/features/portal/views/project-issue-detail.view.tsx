import { cn } from 'cn'
import {
  AlignLeft,
  CalendarDays,
  CircleDot,
  Download,
  Ellipsis,
  Flag,
  Gauge,
  Layers,
  ListChecks,
  Package,
  Paperclip,
  Plus,
  Tag,
  Trash2,
  UserRound,
  Zap,
} from 'lucide-react'
import { type ComponentType, type ReactNode, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { AttachmentTile } from '@/components/ui/attachment-tile'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { IssueTypeIcon, PriorityIcon, ProgressRing, StatusIcon } from '@/components/ui/issue-indicators'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { issueTypeTone, priorityTone, roleTone, statusTone, toneChip, toneText } from '@/components/ui/tone'
import { useIsMobile } from '@/hooks/use-mobile'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import type { Issue, IssuePriority, IssueStatus, MemberOption, StoryPoints, Ticket } from '../models/portal.model'
import { STORY_POINTS } from '../models/portal.model'
import { agentBrief } from '../utils/agent-brief.utils'
import { ReadinessBadge } from './epic-tickets.view'
import { IssueActivityView } from './issue-activity.view'
import { IssueCommentsSection } from './issue-comments.view'
import { statusesForType } from './project-dialogs.view'

const PRIORITIES: IssuePriority[] = ['urgent', 'high', 'medium', 'low']

// A select that reads as plain text until hovered, like the property rows of a document. Read-only viewers see the
// same text at full contrast, not a faded control.
const INLINE_TRIGGER =
  'h-8 w-full max-w-full min-w-0 justify-between gap-1.5 border-transparent bg-transparent px-2 text-sm/5 shadow-none hover:bg-accent focus-visible:border-ring disabled:cursor-default disabled:opacity-100 disabled:hover:bg-transparent dark:bg-transparent [&>svg:last-child]:opacity-0 hover:[&>svg:last-child]:opacity-60 disabled:[&>svg:last-child]:hidden'
const INLINE_INPUT =
  'h-8 w-full min-w-0 border-transparent bg-transparent px-2 text-sm/5 shadow-none hover:bg-accent focus-visible:border-ring disabled:cursor-default disabled:opacity-100 disabled:hover:bg-transparent dark:bg-transparent'

export function ProjectIssueDetailView({ vm, members }: { vm: ProjectsViewModel; members: MemberOption[] }) {
  const issue = vm.selectedIssue
  if (!issue) return null
  return <ProjectIssueDetailContent key={issue.id} vm={vm} members={members} issue={issue} />
}

function PropertyRow({ icon: Icon, label, children }: { icon: ComponentType<{ className?: string }>; label: string; children: ReactNode }) {
  return (
    <>
      <ProjectRow className="min-h-8 min-w-0 gap-2 text-xs/4 font-medium text-muted-foreground">
        <Icon className="size-3.5 shrink-0" />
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
  icon: Icon,
  label,
  value: serverValue,
  placeholder,
  rows,
  canEdit,
  testId,
  onCommit,
}: {
  icon: ComponentType<{ className?: string }>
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
      <ProjectRow className="gap-2 text-sm font-medium text-foreground">
        <Icon className="size-4" />
        <ProjectText>{label}</ProjectText>
      </ProjectRow>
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

function ReadinessOverrideDialogBody({ issueId, vm, onClose }: { issueId: string; vm: ProjectsViewModel; onClose: () => void }) {
  const { t } = useTranslation()
  const [overrideReason, setOverrideReason] = useState('')
  return (
    <DialogContent data-testid="project-override-readiness-dialog">
      <DialogHeader>
        <DialogTitle>{t('projects.overrideReadinessTitle')}</DialogTitle>
        <DialogDescription>{t('projects.overrideReadinessDescription')}</DialogDescription>
      </DialogHeader>
      <Field>
        <FieldLabel>{t('projects.reasonLabel')}</FieldLabel>
        <Textarea
          value={overrideReason}
          onChange={(event) => setOverrideReason(event.target.value)}
          rows={3}
          data-testid="project-override-reason-input"
        />
      </Field>
      {vm.setReadinessOverride.error && <FieldError>{vm.setReadinessOverride.error.message}</FieldError>}
      <DialogFooter>
        <Button variant="outline" className="cursor-pointer" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          className="cursor-pointer"
          disabled={!overrideReason.trim() || vm.setReadinessOverride.isPending}
          onClick={() => vm.setReadinessOverride.mutate({ ref: issueId, reason: overrideReason.trim() }, { onSuccess: onClose })}
          data-testid="project-override-submit"
        >
          {vm.setReadinessOverride.isPending ? t('common.saving') : t('projects.overrideReadinessAction')}
        </Button>
      </DialogFooter>
    </DialogContent>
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
    <ProjectStack className="gap-2 border-t border-border pt-2.5" data-testid="project-detail-ticket-plan">
      <ProjectText className="text-xs/4 font-medium text-muted-foreground">{t('projects.ticketPlan.title')}</ProjectText>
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

function AttachmentsSection({ canEdit }: { canEdit: boolean }) {
  const { t } = useTranslation()
  const pickerRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<Array<{ id: string; name: string; size: number }>>([])
  const addFiles = (list: FileList | null) => {
    if (!list) return
    const picked = Array.from(list).map((file) => ({
      id: `${file.name}-${file.size}-${file.lastModified}`,
      name: file.name,
      size: file.size,
    }))
    setFiles((current) => [...current, ...picked.filter((file) => !current.some((item) => item.id === file.id))])
  }
  return (
    <ProjectStack className="gap-2.5" data-testid="project-detail-attachments">
      <ProjectRow className="justify-between gap-2">
        <ProjectRow className="gap-2 text-sm/5 font-medium text-foreground">
          <Paperclip className="size-4 text-muted-foreground" />
          <ProjectText>{t('projects.detail.attachments', { count: files.length })}</ProjectText>
        </ProjectRow>
        <ProjectRow className="gap-1.5">
          {files.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 cursor-pointer gap-1.5 text-xs text-muted-foreground"
              disabled
              title={t('projects.detail.attachmentsSoon')}
            >
              <Download className="size-3.5" />
              {t('projects.detail.downloadAll')}
            </Button>
          )}
          {canEdit && (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 cursor-pointer gap-1 text-xs"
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
                onChange={(event) => {
                  addFiles(event.target.files)
                  event.target.value = ''
                }}
              />
            </>
          )}
        </ProjectRow>
      </ProjectRow>
      {files.length > 0 && (
        <>
          <ProjectRow className="flex-wrap gap-2">
            {files.map((file) => (
              <AttachmentTile
                key={file.id}
                name={file.name}
                size={file.size}
                meta={<ProjectText className={cn('text-xs', toneText.amber)}>{t('projects.detail.notUploaded')}</ProjectText>}
                onRemove={() => setFiles((current) => current.filter((item) => item.id !== file.id))}
                removeLabel={t('projects.detail.removeAttachment')}
              />
            ))}
          </ProjectRow>
          <FieldDescription className="text-xs/4">{t('projects.detail.attachmentsSoon')}</FieldDescription>
        </>
      )}
    </ProjectStack>
  )
}

function ProjectIssueDetailContent({ vm, members, issue }: { vm: ProjectsViewModel; members: MemberOption[]; issue: Issue }) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const ticket = vm.selectedTicket.data
  const project = vm.activeProject
  const parentEpic = issue.parentId ? (vm.epicList.find((epic) => epic.id === issue.parentId) ?? null) : null
  const currentSprintId = vm.sprints.find((s) => s.issues.some((item) => item.id === issue.id))?.id ?? issue.sprintId ?? null

  const [briefCopied, setBriefCopied] = useState(false)
  const [overrideOpen, setOverrideOpen] = useState(false)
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
  const canOverride = !!ticket && vm.isTechLead && !ticket.readiness.ready && !ticket.readiness.override
  const canClearOverride = !!ticket && vm.isTechLead && !!ticket.readiness.override
  const canApprove = !!ticket && vm.isTechLead && ticket.readiness.failing.some((miss) => miss.item === 11)
  const hasMenu = !!ticket || !!parentEpic

  const propertiesGrid = (
    <ProjectPane
      className={
        isMobile
          ? 'grid grid-cols-[6.75rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 rounded-lg border border-border bg-card p-3'
          : 'grid grid-cols-[6.25rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5'
      }
      data-testid="project-detail-properties"
    >
      {issue.type !== 'epic' && (
        <PropertyRow icon={CircleDot} label={t('projects.statusLabel')}>
          <Select value={issue.status ?? ''} disabled={!vm.canEdit} onValueChange={(value) => patchField({ status: value as IssueStatus })}>
            <SelectTrigger className={INLINE_TRIGGER} data-testid="project-detail-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusesForType(issue.type).map((status) => (
                <SelectItem key={status} value={status}>
                  <ProjectRow className="gap-2">
                    <StatusIcon status={status} />
                    <ProjectText className={cn('font-medium', toneText[statusTone(status)])}>{t(`projects.status.${status}`)}</ProjectText>
                  </ProjectRow>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PropertyRow>
      )}

      <PropertyRow icon={Flag} label={t('projects.priorityLabel')}>
        <Select value={issue.priority} disabled={!vm.canEdit} onValueChange={(value) => patchField({ priority: value as IssuePriority })}>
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

      <PropertyRow icon={UserRound} label={t('projects.assigneeLabel')}>
        <Select
          value={issue.assigneeId ?? 'unassigned'}
          disabled={!vm.canEdit}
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

      <PropertyRow icon={CalendarDays} label={t('projects.detail.dates')}>
        <ProjectStack className="w-full min-w-0 gap-1">
          <Input
            id="project-detail-start-date"
            type="date"
            value={startDate}
            max={dueDate || undefined}
            disabled={!vm.canEdit}
            aria-label={t('projects.startDateLabel')}
            onChange={(event) => {
              setStartDateDraft(event.target.value)
              saveDates(event.target.value, dueDate)
            }}
            className={INLINE_INPUT}
            data-testid="project-detail-start-date"
          />
          <Input
            id="project-detail-due-date"
            type="date"
            value={dueDate}
            min={startDate || undefined}
            disabled={!vm.canEdit}
            aria-label={t('projects.dueDateLabel')}
            onChange={(event) => {
              setDueDateDraft(event.target.value)
              saveDates(startDate, event.target.value)
            }}
            className={INLINE_INPUT}
            data-testid="project-detail-due-date"
          />
          {dateOrderError && (
            <FieldError className="w-full px-2" data-testid="project-detail-date-error">
              {t('projects.dateOrderError')}
            </FieldError>
          )}
        </ProjectStack>
      </PropertyRow>

      {project?.mode === 'scrum' && issue.type !== 'epic' && (
        <PropertyRow icon={Zap} label={t('projects.sprintLabel')}>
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
        <PropertyRow icon={Layers} label={t('projects.epicLabel')}>
          <Select
            value={issue.parentId ?? 'none'}
            disabled={!vm.canEdit}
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
        <PropertyRow icon={Package} label={t('projects.releases.fieldLabel')}>
          {vm.isApprover ? (
            <Select
              value={issue.releaseId ?? 'none'}
              disabled={vm.releaseList.find((rel) => rel.id === issue.releaseId)?.status === 'released'}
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
        <PropertyRow icon={Gauge} label={t('projects.pointsLabel')}>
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

      <PropertyRow icon={Tag} label={t('projects.detail.tags')}>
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

  const mainDetailContent = (
    <ProjectStack className="gap-5">
      {humanNotReadyWarning && (
        <Alert data-testid="project-human-not-ready-warning">
          <AlertTitle>{t('projects.humanNotReadyTitle')}</AlertTitle>
          <AlertDescription>{t('projects.humanNotReadyDescription')}</AlertDescription>
        </Alert>
      )}

      <IssueTitleInput
        value={issue.title}
        canEdit={vm.canEdit}
        onCommit={(nextTitle, clearDraft) =>
          vm.updateIssue.mutate({ ref: issue.id, patch: { title: nextTitle } }, { onSettled: clearDraft })
        }
      />

      {isMobile && propertiesGrid}

      <IssueTextareaField
        icon={AlignLeft}
        label={t('projects.descriptionLabel')}
        value={issue.description}
        placeholder={t('projects.descriptionPlaceholder')}
        rows={3}
        canEdit={vm.canEdit}
        testId="project-detail-description"
        onCommit={(next, clearDraft) => vm.updateIssue.mutate({ ref: issue.id, patch: { description: next } }, { onSettled: clearDraft })}
      />

      {issue.type === 'story' && (
        <IssueTextareaField
          icon={ListChecks}
          label={t('projects.acceptanceCriteriaLabel')}
          value={issue.acceptanceCriteria}
          rows={3}
          canEdit={vm.canEdit}
          testId="project-detail-ac"
          onCommit={(next, clearDraft) =>
            vm.updateIssue.mutate({ ref: issue.id, patch: { acceptanceCriteria: next } }, { onSettled: clearDraft })
          }
        />
      )}

      {ticket && (
        <ProjectStack className="gap-2.5 rounded-lg border border-border bg-card p-4" data-testid="project-detail-ticket-summary">
          <ProjectRow className="justify-between gap-2">
            <ProjectText className="text-sm/5 font-medium text-foreground">{t('projects.ticketContractTitle')}</ProjectText>
            <ProjectRow className="gap-1.5">
              {canApprove && (
                <Button
                  size="sm"
                  className="h-7 cursor-pointer text-xs"
                  disabled={vm.approveTicket.isPending}
                  onClick={() => vm.approveTicket.mutate(issue.id)}
                  data-testid="project-detail-ticket-approve"
                >
                  {t('projects.approveTicket')}
                </Button>
              )}
              <Button size="sm" variant="outline" className="h-7 cursor-pointer text-xs" onClick={copyAgentBrief}>
                {briefCopied ? t('common.copied') : t('projects.copyBriefShort')}
              </Button>
            </ProjectRow>
          </ProjectRow>
          {vm.approveTicket.error && <FieldError>{vm.approveTicket.error.message}</FieldError>}
          {ticket.readiness.override && (
            <FieldDescription className={cn('text-xs/4', toneText.amber)}>
              {t('projects.readiness.overrideReason', { reason: ticket.readiness.override.reason })}
            </FieldDescription>
          )}
          {ticket.readiness.failing.map((miss) => (
            <FieldDescription key={miss.item} className="text-xs/4 text-destructive">
              {`${miss.item}. ${miss.reason}`}
            </FieldDescription>
          ))}
          {ticket.details.goal && (
            <ProjectStack className="gap-0.5">
              <ProjectText className="text-xs/4 font-medium text-muted-foreground">{t('projects.goalLabel')}</ProjectText>
              <ProjectText className="text-sm/5 text-foreground/90">{ticket.details.goal}</ProjectText>
            </ProjectStack>
          )}
          {ticket.details.outOfScope && (
            <ProjectStack className="gap-0.5">
              <ProjectText className="text-xs/4 font-medium text-destructive">{t('projects.outOfScopeLabel')}</ProjectText>
              <ProjectText className="text-sm/5 text-foreground/90">{ticket.details.outOfScope}</ProjectText>
            </ProjectStack>
          )}
          <TicketPlanSection
            key={`${ticket.issue.id}:${ticket.details.repo}:${ticket.details.codeFollow}:${ticket.details.codeTouch}`}
            ticket={ticket}
            vm={vm}
          />
        </ProjectStack>
      )}

      <AttachmentsSection canEdit={vm.canEdit} />

      {(vm.updateIssue.error || vm.publishIssue.error) && (
        <FieldError>{(vm.updateIssue.error ?? vm.publishIssue.error)?.message}</FieldError>
      )}

      <Tabs defaultValue="checklist" className="gap-4">
        <TabsList variant="line" className="w-full justify-start gap-4 border-b border-border px-0" data-testid="project-issue-feed-tabs">
          <TabsTrigger value="checklist" className="flex-none cursor-pointer px-0" data-testid="project-issue-tab-checklist">
            {t('projects.checklistTitle')}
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
            {t('projects.activity.title')}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="checklist">
          <ProjectStack className="gap-2.5">
            <ProjectRow className="justify-between gap-2">
              <ProjectText className="text-sm/5 font-medium text-foreground">{t('projects.detail.checklistHeading')}</ProjectText>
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
                  className={cn(
                    'min-w-0 flex-1 text-sm/5',
                    item.done ? 'text-muted-foreground line-through' : 'font-medium text-foreground',
                  )}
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
        </TabsContent>

        {vm.selectedCommentKind && (
          <TabsContent value="discussion">
            <IssueCommentsSection vm={vm} targetKind={vm.selectedCommentKind} targetId={issue.id} members={members} showTitle={false} />
          </TabsContent>
        )}

        <TabsContent value="activity">
          <IssueActivityView vm={vm} members={members} />
        </TabsContent>
      </Tabs>
    </ProjectStack>
  )

  return (
    <>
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
          <ProjectRow className="min-h-13 flex-wrap justify-between gap-2 border-b border-border bg-card px-4 py-2.5 pr-12 sm:px-6">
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
              {ticket && <ReadinessBadge readiness={ticket.readiness} />}
            </ProjectRow>
            <ProjectRow className="gap-1.5">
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
              {hasMenu && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8 cursor-pointer text-muted-foreground"
                      aria-label={t('projects.comments.moreActions')}
                      data-testid="project-detail-menu"
                    >
                      <Ellipsis className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {ticket && (
                      <DropdownMenuItem onSelect={copyAgentBrief} data-testid="project-detail-copy-brief">
                        {briefCopied ? t('common.copied') : t('projects.copyAgentBrief')}
                      </DropdownMenuItem>
                    )}
                    {canOverride && (
                      <DropdownMenuItem
                        onSelect={() => {
                          vm.setReadinessOverride.reset()
                          setOverrideOpen(true)
                        }}
                        data-testid="project-detail-override-open"
                      >
                        {t('projects.overrideReadinessAction')}
                      </DropdownMenuItem>
                    )}
                    {canClearOverride && (
                      <DropdownMenuItem
                        variant="destructive"
                        disabled={vm.clearReadinessOverride.isPending}
                        onSelect={() => vm.clearReadinessOverride.mutate(issue.id)}
                        data-testid="project-detail-override-clear"
                      >
                        {t('projects.clearOverrideAction')}
                      </DropdownMenuItem>
                    )}
                    {parentEpic && <DropdownMenuItem onSelect={openEpic}>{t('projects.openEpicWorkspace')}</DropdownMenuItem>}
                  </DropdownMenuContent>
                </DropdownMenu>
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
                <ProjectPane className="px-6 py-5">{mainDetailContent}</ProjectPane>
              </ScrollArea>
              <ScrollArea className="min-h-0 h-full border-l border-border bg-card" viewportClassName="h-full [&>div]:!block">
                <ProjectPane className="p-4">{propertiesGrid}</ProjectPane>
              </ScrollArea>
            </ProjectPane>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={overrideOpen} onOpenChange={setOverrideOpen}>
        {overrideOpen && <ReadinessOverrideDialogBody issueId={issue.id} vm={vm} onClose={() => setOverrideOpen(false)} />}
      </Dialog>
    </>
  )
}
