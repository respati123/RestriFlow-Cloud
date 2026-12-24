import { ChevronDown, ChevronRight, Kanban, List, Plus } from 'lucide-react'
import { type ReactNode, type RefObject, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { IssueTypeIcon, PriorityIcon, StatusIcon } from '@/components/ui/issue-indicators'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { DraggableIssueSurface, IssueDropZone } from '@/components/ui/project-dnd'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { roleTone, statusTone, toneChip } from '@/components/ui/tone'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import {
  type Issue,
  type IssuePriority,
  type IssueStatus,
  type MemberOption,
  type Readiness,
  TICKET_ROLES,
  type TicketRole,
} from '../models/portal.model'
import {
  BOARD_COLUMN_ORDER,
  type BoardColumnKey,
  boardColumnFor,
  groupProjectIssues,
  type IssueDisplayMode,
  type IssueGroup,
  type IssueGroupBy,
  type IssueQuickPreset,
  nextBoardStatusForDrop,
} from '../utils/project-issues.utils'
import { ReadinessBadge } from './epic-tickets.view'
import { BoardSkeleton, EmptyView, ErrorView, RowsSkeleton } from './state.view'

const PRIORITIES: IssuePriority[] = ['urgent', 'high', 'medium', 'low']

function shortHandle(email: string | null | undefined, fallback: string): string {
  if (!email) return fallback
  const at = email.indexOf('@')
  return at > 0 ? email.slice(0, at) : email
}

function isOverdue(issue: Issue): boolean {
  if (!issue.dueDate || boardColumnFor(issue.status) === 'done') return false
  const today = new Date().toISOString().slice(0, 10)
  return issue.dueDate < today
}

function groupDisplayLabel(group: IssueGroup, t: (key: string) => string): string {
  if (group.kind === 'status') return t(`projects.columns.${group.label}`)
  if (group.kind === 'priority') return t(`projects.priority.${group.label}`)
  if (group.kind === 'epic' && group.label === 'no_epic') return t('projects.noEpic')
  if (group.kind === 'assignee' && group.label === 'unassigned') return t('projects.unassigned')
  if (group.kind === 'none') return t('projects.tabs.issues')
  return group.label
}

export function InlineIssueRow({
  issue,
  vm,
  members,
  epicsById,
  readiness,
  draggable = false,
  trailing,
  testId,
}: {
  issue: Issue
  vm: ProjectsViewModel
  members: MemberOption[]
  epicsById: Map<string, Issue>
  readiness?: Readiness
  draggable?: boolean
  trailing?: ReactNode
  testId?: string
}) {
  const { t } = useTranslation()
  const [statusOpen, setStatusOpen] = useState(false)
  const [priorityOpen, setPriorityOpen] = useState(false)
  const [assigneeOpen, setAssigneeOpen] = useState(false)

  const epic = issue.parentId ? epicsById.get(issue.parentId) : undefined
  const overdue = isOverdue(issue)
  const statusOptions = vm.rules.statusOptions(issue)
  const canMove = vm.canEdit && statusOptions.length > 1

  return (
    <DraggableIssueSurface
      issueId={issue.id}
      disabled={!draggable || !vm.canEdit}
      onClick={() => vm.setSelectedIssueId(issue.id)}
      data-testid={testId ?? `project-issue-row-${issue.key}`}
      className="group flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-3 border-b border-border/70 px-3 py-2 transition-colors duration-150 last:border-b-0 hover:bg-accent/50"
    >
      <ProjectRow className="min-w-0 flex-1 gap-2">
        <Popover open={priorityOpen} onOpenChange={setPriorityOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={!vm.canEdit || !vm.rules.canEditContent(issue)}
              className="size-6 shrink-0 cursor-pointer"
              title={t(`projects.priority.${issue.priority}`)}
              onClick={(event) => event.stopPropagation()}
            >
              <PriorityIcon priority={issue.priority} />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-40 p-1" onClick={(event) => event.stopPropagation()}>
            <ProjectStack className="gap-0.5">
              {PRIORITIES.map((priority) => (
                <Button
                  key={priority}
                  variant="ghost"
                  size="sm"
                  className={`w-full cursor-pointer justify-start gap-2 font-normal ${
                    issue.priority === priority ? 'bg-selected text-selected-foreground font-medium' : ''
                  }`}
                  onClick={() => {
                    vm.updateIssue.mutate({ ref: issue.id, patch: { priority } })
                    setPriorityOpen(false)
                  }}
                >
                  <PriorityIcon priority={priority} />
                  <ProjectText className="text-xs">{t(`projects.priority.${priority}`)}</ProjectText>
                </Button>
              ))}
            </ProjectStack>
          </PopoverContent>
        </Popover>

        <ProjectText className="w-24 shrink-0 truncate font-mono text-xs text-muted-foreground">
          {issue.ticketCode ?? issue.key}
        </ProjectText>

        {statusOptions.length > 0 ? (
          <Popover open={statusOpen} onOpenChange={setStatusOpen}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={!canMove}
                className="size-6 shrink-0 cursor-pointer"
                title={issue.status ? t(`projects.status.${issue.status}`) : ''}
                onClick={(event) => event.stopPropagation()}
              >
                <StatusIcon status={issue.status} />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-44 p-1" onClick={(event) => event.stopPropagation()}>
              <ProjectStack className="gap-0.5">
                {statusOptions.map((status) => (
                  <Button
                    key={status}
                    variant="ghost"
                    size="sm"
                    className={`w-full cursor-pointer justify-start gap-2 font-normal ${
                      issue.status === status ? 'bg-selected text-selected-foreground font-medium' : ''
                    }`}
                    onClick={() => {
                      vm.updateIssue.mutate({ ref: issue.id, patch: { status } })
                      setStatusOpen(false)
                    }}
                  >
                    <StatusIcon status={status} />
                    <ProjectText className="text-xs">{t(`projects.status.${status}`)}</ProjectText>
                  </Button>
                ))}
              </ProjectStack>
            </PopoverContent>
          </Popover>
        ) : (
          <StatusIcon status={issue.status} />
        )}

        <IssueTypeIcon type={issue.type} />

        <ProjectText className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{issue.title}</ProjectText>
      </ProjectRow>

      <ProjectRow className="shrink-0 flex-wrap gap-2">
        {epic && (
          <Badge variant="outline" className={`hidden font-mono text-xs font-normal sm:inline-flex ${toneChip.violet}`}>
            {epic.featureCode ?? epic.key}
          </Badge>
        )}

        {issue.releaseName && (
          <ProjectText className="hidden font-mono text-xs text-muted-foreground md:inline">{issue.releaseName}</ProjectText>
        )}

        {issue.role && (
          <Badge variant="secondary" className={`text-xs font-normal ${toneChip[roleTone(issue.role)]}`}>
            {t(`projects.discipline.${issue.role}`)}
          </Badge>
        )}

        {readiness ? (
          <ReadinessBadge readiness={readiness} />
        ) : issue.points !== null ? (
          <ProjectText className="font-mono text-xs tabular-nums text-muted-foreground">
            {t('projects.pointsShort', { count: issue.points })}
          </ProjectText>
        ) : null}

        {issue.dueDate && (
          <ProjectText className={`font-mono text-xs ${overdue ? 'text-destructive' : 'text-muted-foreground'}`}>
            {issue.dueDate.slice(5)}
          </ProjectText>
        )}

        <Popover open={assigneeOpen} onOpenChange={setAssigneeOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={!vm.canEdit || !vm.rules.canAssign(issue.type)}
              className="h-7 cursor-pointer px-2 text-xs font-normal text-muted-foreground"
              onClick={(event) => event.stopPropagation()}
            >
              {shortHandle(issue.assigneeEmail, t('projects.unassigned'))}
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-56 p-1" onClick={(event) => event.stopPropagation()}>
            <ProjectStack className="gap-0.5">
              <Button
                variant="ghost"
                size="sm"
                className={`w-full cursor-pointer justify-start text-xs font-normal ${
                  issue.assigneeId === null ? 'bg-selected text-selected-foreground font-medium' : ''
                }`}
                onClick={() => {
                  vm.updateIssue.mutate({ ref: issue.id, patch: { assigneeId: null } })
                  setAssigneeOpen(false)
                }}
              >
                {t('projects.unassigned')}
              </Button>
              {members.map((member) => (
                <Button
                  key={member.id}
                  variant="ghost"
                  size="sm"
                  className={`w-full cursor-pointer justify-start truncate text-xs font-normal ${
                    issue.assigneeId === member.id ? 'bg-selected text-selected-foreground font-medium' : ''
                  }`}
                  onClick={() => {
                    vm.updateIssue.mutate({ ref: issue.id, patch: { assigneeId: member.id } })
                    setAssigneeOpen(false)
                  }}
                >
                  {member.email}
                </Button>
              ))}
            </ProjectStack>
          </PopoverContent>
        </Popover>

        {trailing}
      </ProjectRow>
    </DraggableIssueSurface>
  )
}

export function IssueKanbanBoard({
  issues,
  vm,
  epicsById,
  readinessByIssueId,
  limitByStatus,
  sprintIdForNew,
  testIdPrefix = 'project-board',
}: {
  issues: ReadonlyArray<Issue>
  vm: ProjectsViewModel
  epicsById: Map<string, Issue>
  readinessByIssueId?: Map<string, Readiness>
  limitByStatus?: Map<string, number>
  sprintIdForNew?: string | null
  testIdPrefix?: string
}) {
  const { t } = useTranslation()
  const issuesById = useMemo(() => new Map(issues.map((item) => [item.id, item])), [issues])

  const handleDropToColumn = (column: BoardColumnKey, droppedIssueId: string) => {
    if (!vm.canEdit) return
    const dropped = issuesById.get(droppedIssueId) ?? vm.allWorkIssues.find((item) => item.id === droppedIssueId)
    if (!dropped) return
    if (boardColumnFor(dropped.status) === column) return
    const targetStatus: IssueStatus = nextBoardStatusForDrop(dropped.type, column)
    if (!vm.rules.statusOptions(dropped).includes(targetStatus)) return
    vm.updateIssue.mutate({ ref: dropped.id, patch: { status: targetStatus } })
  }

  return (
    <ProjectPane className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-4" data-testid={`${testIdPrefix}-grid`}>
      {BOARD_COLUMN_ORDER.map((column) => {
        const items = issues.filter((issue) => boardColumnFor(issue.status) === column)
        const wipLimit = limitByStatus?.get(column) ?? null
        const overLimit = wipLimit !== null && items.length > wipLimit

        return (
          <IssueDropZone
            key={column}
            disabled={!vm.canEdit}
            onDropIssue={(issueId) => handleDropToColumn(column, issueId)}
            className="flex min-h-[260px] flex-col gap-2 rounded-lg border border-border bg-muted/25 p-2"
            data-testid={`${testIdPrefix}-col-${column}`}
          >
            <ProjectRow className="justify-between gap-2 px-1 py-0.5">
              <ProjectRow className="min-w-0 gap-2">
                <StatusIcon status={column} />
                <ProjectText className="truncate text-sm font-medium text-foreground">{t(`projects.columns.${column}`)}</ProjectText>
              </ProjectRow>
              <ProjectRow className="shrink-0 gap-1">
                <Badge
                  variant={overLimit ? 'outline' : 'secondary'}
                  className={
                    overLimit ? 'border-warning/30 bg-warning/10 text-warning' : `font-mono text-xs ${toneChip[statusTone(column)]}`
                  }
                  data-testid={`${testIdPrefix}-count-${column}`}
                >
                  {wipLimit !== null ? `${items.length} / ${wipLimit}` : items.length}
                </Badge>
                {vm.canEdit && vm.rules.createTypes.includes('task') && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-6 cursor-pointer text-muted-foreground"
                    title={t('projects.newIssue')}
                    onClick={() =>
                      vm.openCreateIssue({
                        type: 'task',
                        status: column,
                        sprintId: sprintIdForNew ?? undefined,
                      })
                    }
                  >
                    <Plus className="size-3.5" />
                  </Button>
                )}
              </ProjectRow>
            </ProjectRow>

            {items.length === 0 ? (
              <ProjectPane className="flex flex-1 items-center justify-center rounded-md border border-dashed border-border/70 p-4">
                <ProjectText className="text-xs text-muted-foreground">{t('projects.emptyColumn')}</ProjectText>
              </ProjectPane>
            ) : (
              <ProjectStack className="gap-2">
                {items.map((issue) => {
                  const epic = issue.parentId ? epicsById.get(issue.parentId) : undefined
                  const readiness = readinessByIssueId?.get(issue.id)
                  const statusOptions = vm.rules.statusOptions(issue)
                  const canMove = vm.canEdit && statusOptions.length > 1

                  return (
                    <DraggableIssueSurface
                      key={issue.id}
                      issueId={issue.id}
                      disabled={!canMove}
                      onClick={() => vm.setSelectedIssueId(issue.id)}
                      data-testid={`${testIdPrefix}-card-${issue.key}`}
                      className="cursor-pointer rounded-lg border border-border bg-card p-3 transition-colors duration-150 hover:bg-accent/50"
                    >
                      <ProjectStack className="gap-2">
                        <ProjectRow className="justify-between gap-2">
                          <ProjectRow className="min-w-0 gap-1.5">
                            <IssueTypeIcon type={issue.type} />
                            <ProjectText className="truncate font-mono text-xs text-muted-foreground">
                              {issue.ticketCode ?? issue.key}
                            </ProjectText>
                          </ProjectRow>
                          <PriorityIcon priority={issue.priority} />
                        </ProjectRow>

                        <ProjectText className="line-clamp-2 text-sm/5 font-medium text-foreground">{issue.title}</ProjectText>

                        <ProjectRow className="flex-wrap justify-between gap-1.5 pt-0.5">
                          <ProjectRow className="flex-wrap gap-1">
                            {epic && (
                              <Badge variant="outline" className={`font-mono text-xs font-normal ${toneChip.violet}`}>
                                {epic.featureCode ?? epic.key}
                              </Badge>
                            )}
                            {issue.role && (
                              <Badge variant="secondary" className={`text-xs font-normal ${toneChip[roleTone(issue.role)]}`}>
                                {t(`projects.discipline.${issue.role}`)}
                              </Badge>
                            )}
                            {readiness ? (
                              <ReadinessBadge readiness={readiness} />
                            ) : issue.points !== null ? (
                              <ProjectText className="font-mono text-xs tabular-nums text-muted-foreground">
                                {t('projects.pointsShort', { count: issue.points })}
                              </ProjectText>
                            ) : null}
                          </ProjectRow>

                          <ProjectRow className="gap-1">
                            <ProjectText className="text-xs text-muted-foreground">
                              {shortHandle(issue.assigneeEmail, t('projects.unassigned'))}
                            </ProjectText>
                            {canMove && (
                              <Popover>
                                <PopoverTrigger asChild>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    className="size-6 cursor-pointer"
                                    onClick={(event) => event.stopPropagation()}
                                    data-testid={`${testIdPrefix}-status-${issue.key}`}
                                  >
                                    <StatusIcon status={issue.status} />
                                  </Button>
                                </PopoverTrigger>
                                <PopoverContent align="end" className="w-40 p-1" onClick={(event) => event.stopPropagation()}>
                                  <ProjectStack className="gap-0.5">
                                    {statusOptions.map((status) => (
                                      <Button
                                        key={status}
                                        variant="ghost"
                                        size="sm"
                                        className={`w-full cursor-pointer justify-start gap-2 text-xs font-normal ${
                                          issue.status === status ? 'bg-selected text-selected-foreground font-medium' : ''
                                        }`}
                                        onClick={() => vm.updateIssue.mutate({ ref: issue.id, patch: { status } })}
                                      >
                                        <StatusIcon status={status} />
                                        <ProjectText className="text-xs">{t(`projects.status.${status}`)}</ProjectText>
                                      </Button>
                                    ))}
                                  </ProjectStack>
                                </PopoverContent>
                              </Popover>
                            )}
                          </ProjectRow>
                        </ProjectRow>
                      </ProjectStack>
                    </DraggableIssueSurface>
                  )
                })}
              </ProjectStack>
            )}
          </IssueDropZone>
        )
      })}
    </ProjectPane>
  )
}

export function DisplayModeToggle({ mode, onChange }: { mode: IssueDisplayMode; onChange: (next: IssueDisplayMode) => void }) {
  const { t } = useTranslation()
  return (
    <ProjectRow className="rounded-md border border-border bg-card p-0.5">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={`h-7 cursor-pointer gap-1 px-2 text-xs ${
          mode === 'list' ? 'bg-selected text-selected-foreground font-medium' : 'text-muted-foreground'
        }`}
        onClick={() => onChange('list')}
        data-testid="project-view-list-button"
      >
        <List className="size-3.5" />
        <ProjectText className="text-xs">{t('projects.viewMode.list')}</ProjectText>
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className={`h-7 cursor-pointer gap-1 px-2 text-xs ${
          mode === 'board' ? 'bg-selected text-selected-foreground font-medium' : 'text-muted-foreground'
        }`}
        onClick={() => onChange('board')}
        data-testid="project-view-board-button"
      >
        <Kanban className="size-3.5" />
        <ProjectText className="text-xs">{t('projects.viewMode.board')}</ProjectText>
      </Button>
    </ProjectRow>
  )
}

export function ProjectIssuesView({
  vm,
  members,
  searchInputRef,
}: {
  vm: ProjectsViewModel
  members: MemberOption[]
  searchInputRef: RefObject<HTMLInputElement | null>
}) {
  const { t } = useTranslation()
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({})

  const epicsById = useMemo(() => new Map(vm.epicList.map((epic) => [epic.id, epic])), [vm.epicList])
  const limitByStatus = useMemo(() => new Map((vm.wipLimits.data ?? []).map((item) => [item.status, item.limit])), [vm.wipLimits.data])
  const readinessByIssueId = useMemo(
    () => new Map((vm.boardEpicTickets.data?.tickets ?? []).map((ticket) => [ticket.issue.id, ticket.readiness])),
    [vm.boardEpicTickets.data?.tickets],
  )

  const groups = useMemo(
    () => groupProjectIssues(vm.filteredWorkIssues, vm.groupBy, vm.epicList, members),
    [vm.filteredWorkIssues, vm.groupBy, vm.epicList, members],
  )

  // Presets and filters render at once; only the list waits for the first issues to arrive.
  const issuesLoading = vm.allIssues.isPending && vm.backlog.isPending

  const presets: Array<{ key: IssueQuickPreset; label: string }> = [
    { key: 'all', label: t('projects.preset.all') },
    { key: 'mine', label: t('projects.preset.mine') },
    { key: 'active', label: t('projects.preset.active') },
    { key: 'unassigned', label: t('projects.preset.unassigned') },
    { key: 'high_priority', label: t('projects.preset.high_priority') },
  ]

  const toggleGroup = (key: string) => setCollapsedGroups((current) => ({ ...current, [key]: !current[key] }))

  return (
    <ProjectStack className="gap-4" data-testid="project-issues-view">
      <ProjectStack className="gap-3">
        <ProjectRow className="flex-wrap justify-between gap-3">
          <ProjectRow className="flex-wrap gap-1.5">
            {presets.map((preset) => {
              const active = vm.issuePreset === preset.key
              return (
                <Button
                  key={preset.key}
                  type="button"
                  variant={active ? 'secondary' : 'outline'}
                  size="sm"
                  className={`h-7 cursor-pointer text-xs ${
                    active ? 'border-primary/30 bg-selected text-selected-foreground font-medium' : 'bg-card'
                  }`}
                  onClick={() => vm.setIssuePreset(preset.key)}
                  data-testid={`project-preset-${preset.key}`}
                >
                  {preset.label}
                </Button>
              )
            })}
          </ProjectRow>

          <ProjectRow className="flex-wrap gap-2">
            {vm.viewMode === 'list' && (
              <Select value={vm.groupBy} onValueChange={(value) => vm.setGroupBy(value as IssueGroupBy)}>
                <SelectTrigger className="h-8 w-40 bg-card text-xs" data-testid="project-group-by">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="status">{t('projects.groupBy.status')}</SelectItem>
                  <SelectItem value="epic">{t('projects.groupBy.epic')}</SelectItem>
                  <SelectItem value="priority">{t('projects.groupBy.priority')}</SelectItem>
                  <SelectItem value="assignee">{t('projects.groupBy.assignee')}</SelectItem>
                  <SelectItem value="none">{t('projects.groupBy.none')}</SelectItem>
                </SelectContent>
              </Select>
            )}
            <DisplayModeToggle mode={vm.viewMode} onChange={vm.setViewMode} />
            {vm.canEdit && vm.rules.createTypes.includes('bug') && (
              <Button
                size="sm"
                variant="outline"
                className="h-8 cursor-pointer bg-card text-xs"
                onClick={() => vm.openCreateIssue({ type: 'bug' })}
                data-testid="project-new-issue-button"
              >
                {t('projects.reportBug')}
              </Button>
            )}
          </ProjectRow>
        </ProjectRow>

        <ProjectRow className="flex-wrap gap-2">
          <Input
            ref={searchInputRef}
            value={vm.search}
            onChange={(event) => vm.setSearch(event.target.value)}
            placeholder={t('projects.searchPlaceholder')}
            className="h-8 w-full bg-card sm:w-56"
            data-testid="project-search-input"
          />
          <Select value={vm.typeFilter} onValueChange={(value) => vm.setTypeFilter(value as typeof vm.typeFilter)}>
            <SelectTrigger className="h-8 w-32 bg-card text-xs" data-testid="project-type-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('projects.allTypes')}</SelectItem>
              <SelectItem value="task">{t('projects.type.task')}</SelectItem>
              <SelectItem value="bug">{t('projects.type.bug')}</SelectItem>
              <SelectItem value="story">{t('projects.type.story')}</SelectItem>
            </SelectContent>
          </Select>
          <Select value={vm.priorityFilter} onValueChange={(value) => vm.setPriorityFilter(value as typeof vm.priorityFilter)}>
            <SelectTrigger className="h-8 w-32 bg-card text-xs" data-testid="project-priority-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('projects.allPriorities')}</SelectItem>
              {PRIORITIES.map((priority) => (
                <SelectItem key={priority} value={priority}>
                  {t(`projects.priority.${priority}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={vm.roleFilter} onValueChange={(value) => vm.setRoleFilter(value as 'all' | TicketRole)}>
            <SelectTrigger className="h-8 w-32 bg-card text-xs" data-testid="project-role-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('projects.allRoles')}</SelectItem>
              {TICKET_ROLES.map((role) => (
                <SelectItem key={role} value={role}>
                  {t(`projects.discipline.${role}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={vm.epicFilter} onValueChange={vm.setEpicFilter}>
            <SelectTrigger className="h-8 w-44 bg-card text-xs" data-testid="project-epic-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('projects.allEpics')}</SelectItem>
              {vm.epicList.map((epic) => (
                <SelectItem key={epic.id} value={epic.id}>
                  {`${epic.featureCode ?? epic.key} · ${epic.title}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </ProjectRow>
      </ProjectStack>

      {issuesLoading ? (
        vm.viewMode === 'board' ? (
          <BoardSkeleton />
        ) : (
          <RowsSkeleton rows={8} />
        )
      ) : vm.allIssues.error ? (
        <ErrorView error={vm.allIssues.error} retry={() => void vm.allIssues.refetch()} />
      ) : vm.filteredWorkIssues.length === 0 ? (
        <ProjectPane className="rounded-lg border border-border bg-card p-6">
          <EmptyView title={t('projects.emptyColumn')} description={t('projects.emptyBacklogDescription')} />
        </ProjectPane>
      ) : vm.viewMode === 'board' ? (
        <IssueKanbanBoard
          issues={vm.filteredWorkIssues}
          vm={vm}
          epicsById={epicsById}
          readinessByIssueId={readinessByIssueId}
          limitByStatus={limitByStatus}
          testIdPrefix="project-issues-board"
        />
      ) : (
        <ProjectStack className="overflow-hidden rounded-lg border border-border bg-card">
          {groups.map((group, groupIdx) => {
            const collapsed = Boolean(collapsedGroups[group.key])
            return (
              <ProjectStack key={group.key} data-testid={`project-issue-group-${group.key}`}>
                {groupIdx > 0 && <Separator />}
                <ProjectRow className="justify-between gap-2 bg-muted/35 px-3 py-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 cursor-pointer gap-2 px-1.5 font-medium text-foreground"
                    onClick={() => toggleGroup(group.key)}
                  >
                    {collapsed ? (
                      <ChevronRight className="size-3.5 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="size-3.5 text-muted-foreground" />
                    )}
                    {group.kind === 'status' && group.boardColumn && <StatusIcon status={group.boardColumn} />}
                    {group.kind === 'priority' && group.priority && <PriorityIcon priority={group.priority} />}
                    <ProjectText className="text-xs font-medium">{groupDisplayLabel(group, t)}</ProjectText>
                    <Badge variant="secondary" className="font-mono text-xs font-normal">
                      {group.issues.length}
                    </Badge>
                  </Button>

                  {vm.canEdit && vm.rules.createTypes.includes('task') && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      className="size-6 cursor-pointer text-muted-foreground"
                      onClick={() =>
                        vm.openCreateIssue({
                          type: 'task',
                          status: group.boardColumn,
                          parentId: group.epic?.id ?? null,
                        })
                      }
                    >
                      <Plus className="size-3.5" />
                    </Button>
                  )}
                </ProjectRow>

                {!collapsed &&
                  group.issues.map((issue) => (
                    <InlineIssueRow
                      key={issue.id}
                      issue={issue}
                      vm={vm}
                      members={members}
                      epicsById={epicsById}
                      readiness={readinessByIssueId.get(issue.id)}
                    />
                  ))}
              </ProjectStack>
            )
          })}
        </ProjectStack>
      )}
    </ProjectStack>
  )
}
