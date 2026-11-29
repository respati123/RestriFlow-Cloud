import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExternalLink } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { issueTypeTone, toneChip } from '@/components/ui/tone'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { IssueTypeIcon, PriorityIcon, ProgressBar, StatusIcon } from '@/components/ui/issue-indicators'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import { STORY_POINTS } from '../models/portal.model'
import type {
  Issue,
  IssuePriority,
  IssueStatus,
  MemberOption,
  StoryPoints,
} from '../models/portal.model'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import { agentBrief } from '../utils/agent-brief.utils'
import { ReadinessBadge } from './epic-tickets.view'
import { IssueActivityView } from './issue-activity.view'
import { IssueCommentsSection } from './issue-comments.view'
import { statusesForType } from './project-dialogs.view'

const PRIORITIES: IssuePriority[] = ['urgent', 'high', 'medium', 'low']

export function ProjectIssueDetailView({
  vm,
  members,
}: {
  vm: ProjectsViewModel
  members: MemberOption[]
}) {
  const issue = vm.selectedIssue
  if (!issue) return null
  return (
    <ProjectIssueDetailContent
      key={issue.id}
      vm={vm}
      members={members}
      issue={issue}
    />
  )
}

function IssueTitleInput({
  issueId,
  value: serverTitle,
  canEdit,
  onCommit,
}: {
  issueId: string
  value: string
  canEdit: boolean
  onCommit: (nextTitle: string, clearDraft: () => void) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const title = draft ?? serverTitle
  const submit = () => {
    const trimmed = title.trim()
    if (!trimmed) {
      setDraft(null)
      return
    }
    if (trimmed !== serverTitle) {
      onCommit(trimmed, () => setDraft(null))
    } else {
      setDraft(null)
    }
  }
  return (
    <Input
      key={issueId}
      value={title}
      onChange={event => setDraft(event.target.value)}
      onBlur={submit}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault()
          submit()
        }
      }}
      disabled={!canEdit}
      className="h-auto border-0 px-0 text-lg font-medium shadow-none focus-visible:ring-0"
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
    <Field>
      <FieldLabel className="text-xs text-muted-foreground">{label}</FieldLabel>
      <Textarea
        value={value}
        onChange={event => setDraft(event.target.value)}
        onBlur={() => {
          if (value !== serverValue) {
            onCommit(value, () => setDraft(null))
          } else {
            setDraft(null)
          }
        }}
        placeholder={placeholder}
        disabled={!canEdit}
        rows={rows}
        data-testid={testId}
      />
    </Field>
  )
}

function IssueChecklistAddBar({
  issueId,
  vm,
}: {
  issueId: string
  vm: ProjectsViewModel
}) {
  const { t } = useTranslation()
  const [checklistDraft, setChecklistDraft] = useState('')
  const submit = () => {
    const trimmed = checklistDraft.trim()
    if (!trimmed) return
    vm.addChecklistItem.mutate(
      { ref: issueId, title: trimmed },
      { onSuccess: () => setChecklistDraft('') },
    )
  }
  return (
    <ProjectRow className="gap-2 pt-1">
      <Input
        value={checklistDraft}
        onChange={event => setChecklistDraft(event.target.value)}
        onKeyDown={event => {
          if (event.key === 'Enter' && checklistDraft.trim()) {
            event.preventDefault()
            submit()
          }
        }}
        placeholder={t('projects.checklistPlaceholder')}
        className="h-8 text-xs"
        data-testid="project-checklist-input"
      />
      <Button
        variant="outline"
        size="sm"
        className="cursor-pointer"
        disabled={!checklistDraft.trim() || vm.addChecklistItem.isPending}
        onClick={submit}
        data-testid="project-checklist-add"
      >
        {t('projects.addChecklistItem')}
      </Button>
    </ProjectRow>
  )
}

function ReadinessOverrideDialogBody({
  issueId,
  vm,
  onClose,
}: {
  issueId: string
  vm: ProjectsViewModel
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [overrideReason, setOverrideReason] = useState('')
  return (
    <DialogContent data-testid="project-override-readiness-dialog">
      <DialogHeader>
        <DialogTitle>{t('projects.overrideReadinessTitle')}</DialogTitle>
        <DialogDescription>{t('projects.overrideReadinessDescription')}</DialogDescription>
      </DialogHeader>
      <FieldGroup className="gap-3">
        <Field>
          <FieldLabel>{t('projects.reasonLabel')}</FieldLabel>
          <Textarea
            value={overrideReason}
            onChange={event => setOverrideReason(event.target.value)}
            rows={3}
            data-testid="project-override-reason-input"
          />
        </Field>
        {vm.setReadinessOverride.error && <FieldError>{vm.setReadinessOverride.error.message}</FieldError>}
      </FieldGroup>
      <DialogFooter>
        <Button variant="outline" className="cursor-pointer" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button
          className="cursor-pointer"
          disabled={!overrideReason.trim() || vm.setReadinessOverride.isPending}
          onClick={() => {
            if (!overrideReason.trim()) return
            vm.setReadinessOverride.mutate(
              { ref: issueId, reason: overrideReason.trim() },
              { onSuccess: onClose },
            )
          }}
          data-testid="project-override-submit"
        >
          {vm.setReadinessOverride.isPending ? t('common.saving') : t('projects.overrideReadinessAction')}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

function ProjectIssueDetailContent({
  vm,
  members,
  issue,
}: {
  vm: ProjectsViewModel
  members: MemberOption[]
  issue: Issue
}) {
  const { t } = useTranslation()
  const ticket = vm.selectedTicket.data
  const project = vm.activeProject
  const parentEpic = issue.parentId ? vm.epicList.find(epic => epic.id === issue.parentId) ?? null : null
  const currentSprintId = vm.sprints.find(s => s.issues.some(item => item.id === issue.id))?.id ?? issue.sprintId ?? null

  const [briefCopied, setBriefCopied] = useState(false)
  const [overrideOpen, setOverrideOpen] = useState(false)
  const [humanNotReadyWarning, setHumanNotReadyWarning] = useState(false)
  const [startDateDraft, setStartDateDraft] = useState<string | null>(null)
  const [dueDateDraft, setDueDateDraft] = useState<string | null>(null)
  const [dateOrderError, setDateOrderError] = useState(false)

  const startDate = startDateDraft ?? (issue.startDate ?? '')
  const dueDate = dueDateDraft ?? (issue.dueDate ?? '')

  const patchField = (patch: Parameters<typeof vm.updateIssue.mutate>[0]['patch']) => {
    if (patch.status === 'in_progress' && ticket && !ticket.readiness.startable) {
      setHumanNotReadyWarning(true)
    }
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

  const checklistItems = vm.checklist.data ?? []
  const checklistDone = checklistItems.filter(item => item.done).length
  const checklistPercent = checklistItems.length > 0 ? Math.round((checklistDone / checklistItems.length) * 100) : 0

  return (
    <>
      <Dialog open={!!issue} onOpenChange={open => { if (!open) vm.setSelectedIssueId(null) }}>
        <DialogContent
          size="wide"
          className="max-h-[90vh]"
          data-testid="project-issue-detail-sheet"
        >
          {issue && (
            <ProjectStack className="min-h-0 flex-1">
              <DialogHeader className="border-b border-border px-6 py-3.5 pr-12 text-left">
                <ProjectRow className="flex-wrap justify-between gap-2">
                  <ProjectRow className="flex-wrap gap-2">
                    <ProjectText className="font-mono text-xs text-muted-foreground">
                      {project?.key ?? ''}
                    </ProjectText>
                    {parentEpic && (
                      <>
                        <ProjectText className="text-xs text-muted-foreground">/</ProjectText>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-6 cursor-pointer px-1.5 font-mono text-xs text-muted-foreground"
                          onClick={() => {
                            vm.setSelectedIssueId(null)
                            vm.openEpicWorkspace(parentEpic.id)
                          }}
                        >
                          {parentEpic.featureCode ?? parentEpic.key}
                        </Button>
                      </>
                    )}
                    <ProjectText className="text-xs text-muted-foreground">/</ProjectText>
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

                  <ProjectRow className="gap-2">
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
              </DialogHeader>

              <ProjectPane className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px]">
                <ScrollArea viewportClassName="max-h-[calc(90vh-4.5rem)]">
                  <ProjectStack className="gap-5 p-6">
                    {humanNotReadyWarning && (
                      <Alert data-testid="project-human-not-ready-warning">
                        <AlertTitle>{t('projects.humanNotReadyTitle')}</AlertTitle>
                        <AlertDescription>{t('projects.humanNotReadyDescription')}</AlertDescription>
                      </Alert>
                    )}

                    <IssueTitleInput
                      issueId={issue.id}
                      value={issue.title}
                      canEdit={vm.canEdit}
                      onCommit={(nextTitle, clearDraft) =>
                        vm.updateIssue.mutate(
                          { ref: issue.id, patch: { title: nextTitle } },
                          { onSettled: clearDraft },
                        )
                      }
                    />

                    <IssueTextareaField
                      label={t('projects.descriptionLabel')}
                      value={issue.description}
                      placeholder={t('projects.descriptionPlaceholder')}
                      rows={4}
                      canEdit={vm.canEdit}
                      testId="project-detail-description"
                      onCommit={(nextDescription, clearDraft) =>
                        vm.updateIssue.mutate(
                          { ref: issue.id, patch: { description: nextDescription } },
                          { onSettled: clearDraft },
                        )
                      }
                    />

                    {issue.type === 'story' && (
                      <IssueTextareaField
                        label={t('projects.acceptanceCriteriaLabel')}
                        value={issue.acceptanceCriteria}
                        rows={3}
                        canEdit={vm.canEdit}
                        testId="project-detail-ac"
                        onCommit={(nextAc, clearDraft) =>
                          vm.updateIssue.mutate(
                            { ref: issue.id, patch: { acceptanceCriteria: nextAc } },
                            { onSettled: clearDraft },
                          )
                        }
                      />
                    )}

                    {ticket && (
                      <ProjectStack
                        className="gap-3 rounded-lg border border-border bg-muted/30 p-3.5"
                        data-testid="project-detail-ticket-summary"
                      >
                        <ProjectRow className="flex-wrap justify-between gap-2">
                          <FieldTitle className="text-sm">{t('projects.ticketContractTitle')}</FieldTitle>
                          <ProjectRow className="flex-wrap gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 cursor-pointer text-xs"
                              onClick={copyAgentBrief}
                              data-testid="project-detail-copy-brief"
                            >
                              {briefCopied ? t('common.copied') : t('projects.copyAgentBrief')}
                            </Button>
                            {vm.isTechLead && !ticket.readiness.ready && !ticket.readiness.override && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 cursor-pointer text-xs"
                                onClick={() => { vm.setReadinessOverride.reset(); setOverrideOpen(true) }}
                                data-testid="project-detail-override-open"
                              >
                                {t('projects.overrideReadinessAction')}
                              </Button>
                            )}
                            {vm.isTechLead && ticket.readiness.override && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 cursor-pointer text-xs text-destructive"
                                disabled={vm.clearReadinessOverride.isPending}
                                onClick={() => vm.clearReadinessOverride.mutate(issue.id)}
                                data-testid="project-detail-override-clear"
                              >
                                {t('projects.clearOverrideAction')}
                              </Button>
                            )}
                          </ProjectRow>
                        </ProjectRow>

                        {ticket.readiness.override && (
                          <FieldDescription className="text-xs text-warning">
                            {t('projects.readiness.overrideReason', { reason: ticket.readiness.override.reason })}
                          </FieldDescription>
                        )}

                        {ticket.readiness.failing.length > 0 && (
                          <ProjectStack className="gap-1">
                            {ticket.readiness.failing.map(miss => (
                              <FieldDescription key={miss.item} className="text-xs text-destructive">
                                {`${miss.item}. ${miss.reason}`}
                              </FieldDescription>
                            ))}
                          </ProjectStack>
                        )}

                        {ticket.details.goal && (
                          <ProjectStack className="gap-0.5">
                            <FieldTitle className="text-xs text-muted-foreground">{t('projects.goalLabel')}</FieldTitle>
                            <FieldDescription className="text-xs text-foreground">{ticket.details.goal}</FieldDescription>
                          </ProjectStack>
                        )}
                        {ticket.details.outOfScope && (
                          <ProjectStack className="gap-0.5">
                            <FieldTitle className="text-xs text-destructive">{t('projects.outOfScopeLabel')}</FieldTitle>
                            <FieldDescription className="text-xs text-foreground">{ticket.details.outOfScope}</FieldDescription>
                          </ProjectStack>
                        )}
                      </ProjectStack>
                    )}

                    <Separator />

                    <ProjectStack className="gap-2.5">
                      <ProjectRow className="justify-between gap-2">
                        <FieldTitle className="text-sm">{t('projects.checklistTitle')}</FieldTitle>
                        {checklistItems.length > 0 && (
                          <ProjectRow className="w-28 gap-2">
                            <ProjectText className="font-mono text-xs text-muted-foreground">
                              {`${checklistDone}/${checklistItems.length}`}
                            </ProjectText>
                            <ProgressBar value={checklistPercent} tone={checklistPercent === 100 ? 'success' : 'primary'} />
                          </ProjectRow>
                        )}
                      </ProjectRow>

                      {checklistItems.length === 0 ? (
                        <FieldDescription className="text-xs">{t('projects.checklistEmpty')}</FieldDescription>
                      ) : (
                        <ProjectStack className="gap-2">
                          {checklistItems.map(item => (
                            <ProjectRow key={item.id} className="gap-2">
                              <Checkbox
                                checked={item.done}
                                disabled={!vm.canEdit}
                                onCheckedChange={checked =>
                                  vm.toggleChecklistItem.mutate({ ref: issue.id, itemId: item.id, done: checked === true })
                                }
                                data-testid={`project-checklist-toggle-${item.id}`}
                              />
                              <ProjectText
                                className={`min-w-0 flex-1 text-sm ${
                                  item.done ? 'text-muted-foreground line-through' : 'text-foreground'
                                }`}
                              >
                                {item.title}
                              </ProjectText>
                              {vm.canEdit && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 shrink-0 cursor-pointer text-xs text-muted-foreground"
                                  onClick={() => vm.deleteChecklistItem.mutate({ ref: issue.id, itemId: item.id })}
                                  data-testid={`project-checklist-delete-${item.id}`}
                                >
                                  {t('common.remove')}
                                </Button>
                              )}
                            </ProjectRow>
                          ))}
                        </ProjectStack>
                      )}

                      {vm.canEdit && <IssueChecklistAddBar issueId={issue.id} vm={vm} />}
                    </ProjectStack>

                    {(vm.updateIssue.error || vm.publishIssue.error) && (
                      <FieldError>{(vm.updateIssue.error ?? vm.publishIssue.error)?.message}</FieldError>
                    )}

                    {vm.selectedCommentKind && (
                      <>
                        <Separator />
                        <Tabs defaultValue="discussion" className="gap-4">
                          <TabsList className="w-fit" data-testid="project-issue-feed-tabs">
                            <TabsTrigger value="discussion" className="cursor-pointer gap-1.5" data-testid="project-issue-tab-discussion">
                              {t('projects.comments.title')}
                              <Badge variant="secondary" className="h-4 px-1.5 text-xs font-normal">
                                {vm.selectedIssueComments.data?.length ?? 0}
                              </Badge>
                            </TabsTrigger>
                            <TabsTrigger value="activity" className="cursor-pointer" data-testid="project-issue-tab-activity">
                              {t('projects.activity.title')}
                            </TabsTrigger>
                          </TabsList>
                          <TabsContent value="discussion">
                            <IssueCommentsSection
                              vm={vm}
                              targetKind={vm.selectedCommentKind}
                              targetId={issue.id}
                              members={members}
                              showTitle={false}
                            />
                          </TabsContent>
                          <TabsContent value="activity">
                            <IssueActivityView vm={vm} members={members} />
                          </TabsContent>
                        </Tabs>
                      </>
                    )}
                  </ProjectStack>
                </ScrollArea>

                <ScrollArea viewportClassName="max-h-[calc(90vh-4.5rem)]" className="border-t border-border bg-muted/20 lg:border-t-0 lg:border-l">
                  <ProjectStack className="gap-4 p-5">
                    <ProjectText className="text-xs font-medium text-muted-foreground">
                      {t('projects.propertiesTitle')}
                    </ProjectText>

                    {issue.type !== 'epic' && (
                      <Field>
                        <FieldLabel className="text-xs">{t('projects.statusLabel')}</FieldLabel>
                        <Select
                          value={issue.status ?? ''}
                          disabled={!vm.canEdit}
                          onValueChange={value => patchField({ status: value as IssueStatus })}
                        >
                          <SelectTrigger className="h-8 bg-card text-xs" data-testid="project-detail-status">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {statusesForType(issue.type).map(status => (
                              <SelectItem key={status} value={status}>
                                <ProjectRow className="gap-2">
                                  <StatusIcon status={status} />
                                  <ProjectText className="text-xs">{t(`projects.status.${status}`)}</ProjectText>
                                </ProjectRow>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    )}

                    <Field>
                      <FieldLabel className="text-xs">{t('projects.priorityLabel')}</FieldLabel>
                      <Select
                        value={issue.priority}
                        disabled={!vm.canEdit}
                        onValueChange={value => patchField({ priority: value as IssuePriority })}
                      >
                        <SelectTrigger className="h-8 bg-card text-xs" data-testid="project-detail-priority">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PRIORITIES.map(priority => (
                            <SelectItem key={priority} value={priority}>
                              <ProjectRow className="gap-2">
                                <PriorityIcon priority={priority} />
                                <ProjectText className="text-xs">{t(`projects.priority.${priority}`)}</ProjectText>
                              </ProjectRow>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>

                    <Field>
                      <FieldLabel className="text-xs">{t('projects.assigneeLabel')}</FieldLabel>
                      <Select
                        value={issue.assigneeId ?? 'unassigned'}
                        disabled={!vm.canEdit}
                        onValueChange={value => patchField({ assigneeId: value === 'unassigned' ? null : value })}
                      >
                        <SelectTrigger className="h-8 bg-card text-xs" data-testid="project-detail-assignee">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unassigned">{t('projects.unassigned')}</SelectItem>
                          {members.map(member => (
                            <SelectItem key={member.id} value={member.id}>{member.email}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </Field>

                    {project?.mode === 'scrum' && issue.type !== 'epic' && (
                      <Field>
                        <FieldLabel className="text-xs">{t('projects.sprintLabel')}</FieldLabel>
                        <Select
                          value={currentSprintId ?? 'backlog'}
                          disabled={!vm.isApprover}
                          onValueChange={value =>
                            void vm.moveIssueToSprint(issue, value === 'backlog' ? null : value)
                          }
                        >
                          <SelectTrigger className="h-8 bg-card text-xs" data-testid="project-detail-sprint">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="backlog">{t('projects.noSprint')}</SelectItem>
                            {vm.sprints
                              .filter(s => s.status !== 'closed')
                              .map(sprint => (
                                <SelectItem key={sprint.id} value={sprint.id}>{sprint.name}</SelectItem>
                              ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    )}

                    {issue.type !== 'epic' && (
                      <Field>
                        <ProjectRow className="justify-between gap-2">
                          <FieldLabel className="text-xs">{t('projects.epicLabel')}</FieldLabel>
                          {parentEpic && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-6 cursor-pointer gap-1 px-1.5 text-xs text-primary"
                              onClick={() => {
                                vm.setSelectedIssueId(null)
                                vm.openEpicWorkspace(parentEpic.id)
                              }}
                            >
                              <ProjectText className="text-xs">{t('projects.openEpicWorkspace')}</ProjectText>
                              <ExternalLink className="size-3" />
                            </Button>
                          )}
                        </ProjectRow>
                        <Select
                          value={issue.parentId ?? 'none'}
                          disabled={!vm.canEdit}
                          onValueChange={value => patchField({ parentId: value === 'none' ? null : value })}
                        >
                          <SelectTrigger className="h-8 bg-card text-xs" data-testid="project-detail-epic">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">{t('projects.noEpic')}</SelectItem>
                            {vm.epicList.map(epic => (
                              <SelectItem key={epic.id} value={epic.id}>
                                {`${epic.featureCode ?? epic.key} · ${epic.title}`}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    )}

                    {(issue.type === 'story' || issue.type === 'task' || issue.type === 'bug') && (
                      <Field>
                        <FieldLabel className="text-xs">{t('projects.releases.fieldLabel')}</FieldLabel>
                        {vm.isApprover ? (
                          <Select
                            value={issue.releaseId ?? 'none'}
                            disabled={vm.releaseList.find(rel => rel.id === issue.releaseId)?.status === 'released'}
                            onValueChange={value => patchField({ releaseId: value === 'none' ? null : value })}
                          >
                            <SelectTrigger className="h-8 bg-card text-xs" data-testid="project-detail-release">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">{t('projects.releases.unreleased')}</SelectItem>
                              {vm.releaseList
                                .filter(rel => rel.status === 'planned' || rel.id === issue.releaseId)
                                .map(rel => (
                                  <SelectItem key={rel.id} value={rel.id}>
                                    {`${rel.name} (${t(`projects.releases.status.${rel.status}`)})`}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        ) : (
                          <ProjectText className="text-xs text-muted-foreground">
                            {issue.releaseName ?? t('projects.releases.unreleased')}
                          </ProjectText>
                        )}
                      </Field>
                    )}

                    {issue.type !== 'epic' && issue.type !== 'subtask' && (
                      <Field>
                        <FieldLabel className="text-xs">{t('projects.pointsLabel')}</FieldLabel>
                        <Select
                          value={issue.points ? String(issue.points) : 'none'}
                          disabled={!vm.canEdit}
                          onValueChange={value => patchField({ points: value === 'none' ? null : (Number(value) as StoryPoints) })}
                        >
                          <SelectTrigger className="h-8 bg-card text-xs" data-testid="project-detail-points">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">{t('projects.noPoints')}</SelectItem>
                            {STORY_POINTS.map(point => (
                              <SelectItem key={point} value={String(point)}>{point}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>
                    )}

                    <Separator />

                    <Field>
                      <FieldLabel htmlFor="project-detail-start-date" className="text-xs">
                        {t('projects.startDateLabel')}
                      </FieldLabel>
                      <Input
                        id="project-detail-start-date"
                        type="date"
                        value={startDate}
                        max={dueDate || undefined}
                        disabled={!vm.canEdit}
                        onChange={event => {
                          setStartDateDraft(event.target.value)
                          saveDates(event.target.value, dueDate)
                        }}
                        className="h-8 bg-card text-xs"
                        data-testid="project-detail-start-date"
                      />
                    </Field>

                    <Field>
                      <FieldLabel htmlFor="project-detail-due-date" className="text-xs">
                        {t('projects.dueDateLabel')}
                      </FieldLabel>
                      <Input
                        id="project-detail-due-date"
                        type="date"
                        value={dueDate}
                        min={startDate || undefined}
                        disabled={!vm.canEdit}
                        onChange={event => {
                          setDueDateDraft(event.target.value)
                          saveDates(startDate, event.target.value)
                        }}
                        className="h-8 bg-card text-xs"
                        data-testid="project-detail-due-date"
                      />
                    </Field>

                    {dateOrderError && (
                      <FieldError data-testid="project-detail-date-error">{t('projects.dateOrderError')}</FieldError>
                    )}
                  </ProjectStack>
                </ScrollArea>
              </ProjectPane>
            </ProjectStack>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={overrideOpen} onOpenChange={setOverrideOpen}>
        {overrideOpen && (
          <ReadinessOverrideDialogBody
            issueId={issue.id}
            vm={vm}
            onClose={() => setOverrideOpen(false)}
          />
        )}
      </Dialog>
    </>
  )
}
