import { Archive, ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { type RefObject, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ProgressBar } from '@/components/ui/issue-indicators'
import { IssueDropZone } from '@/components/ui/project-dnd'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { CreateIssueError, ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import { type Issue, type MemberOption, type SprintWithIssues, STORY_POINTS, type StoryPoints } from '../models/portal.model'
import { computeSprintProgress } from '../utils/project-issues.utils'
import { InlineIssueRow } from './project-issues.view'
import { EmptyView, ErrorView, RowsSkeleton } from './state.view'

export function ProjectBacklogView({
  vm,
  members,
  searchInputRef,
}: {
  vm: ProjectsViewModel
  members: MemberOption[]
  searchInputRef: RefObject<HTMLInputElement | null>
}) {
  const { t } = useTranslation()
  const [backlogQuickTitle, setBacklogQuickTitle] = useState('')
  const epicsById = useMemo(() => new Map(vm.epicList.map((epic) => [epic.id, epic])), [vm.epicList])

  const assignableSprints = vm.sprints.filter((sprint) => sprint.status !== 'closed')
  // Closed sprints are the archive: hidden until asked for, so the backlog starts with the work in progress.
  const [showArchived, setShowArchived] = useState(false)
  const archivedCount = vm.sprints.length - assignableSprints.length
  const visibleSprints = showArchived ? vm.sprints : assignableSprints
  const filteredBacklog = vm.backlogItems.filter(vm.matchesFilter)

  const handleDropToBacklog = (issueId: string) => {
    if (!vm.canEdit) return
    const issue = vm.allWorkIssues.find((item) => item.id === issueId)
    if (!issue) return
    void vm.moveIssueToSprint(issue, null)
  }

  const submitQuickBacklog = () => {
    const trimmed = backlogQuickTitle.trim()
    if (!trimmed) return
    vm.createIssue.mutate({ type: 'task', title: trimmed, priority: 'medium' }, { onSuccess: () => setBacklogQuickTitle('') })
  }

  return (
    <ProjectStack className="gap-5" data-testid="project-backlog-container">
      <ProjectRow className="flex-wrap justify-between gap-2">
        <ProjectRow className="flex-wrap gap-2">
          <Input
            ref={searchInputRef}
            value={vm.search}
            onChange={(event) => vm.setSearch(event.target.value)}
            placeholder={t('projects.searchPlaceholder')}
            className="h-8 w-full bg-card sm:w-52"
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

        <ProjectRow className="gap-2">
          {archivedCount > 0 && (
            <Button
              variant={showArchived ? 'secondary' : 'outline'}
              size="sm"
              className="h-8 cursor-pointer gap-1.5 text-xs"
              aria-pressed={showArchived}
              onClick={() => setShowArchived((value) => !value)}
              data-testid="project-backlog-archive-toggle"
            >
              <Archive className="size-3.5" />
              {t('projects.showArchivedSprints', { count: archivedCount })}
            </Button>
          )}
          {vm.canEdit && vm.isApprover && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 cursor-pointer bg-card text-xs"
              onClick={() => vm.setCreateSprintOpen(true)}
              data-testid="project-new-sprint-button"
            >
              {t('projects.newSprint')}
            </Button>
          )}
          {vm.canEdit && vm.rules.createTypes.includes('bug') && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 cursor-pointer bg-card text-xs"
              onClick={() => vm.openCreateIssue({ type: 'bug' })}
              data-testid="project-new-issue-button"
            >
              {t('projects.reportBug')}
            </Button>
          )}
        </ProjectRow>
      </ProjectRow>

      {vm.backlog.isPending ? (
        <RowsSkeleton rows={8} />
      ) : vm.backlog.error ? (
        <ErrorView error={vm.backlog.error} retry={() => void vm.backlog.refetch()} />
      ) : (
        <>
          {visibleSprints.map((sprint) => (
            <SprintContainer key={sprint.id} vm={vm} sprint={sprint} members={members} epicsById={epicsById} />
          ))}

          <IssueDropZone
            disabled={!vm.canEdit}
            onDropIssue={handleDropToBacklog}
            className="overflow-hidden rounded-lg border border-border bg-card"
            data-testid="project-backlog-card"
          >
            <ProjectRow className="justify-between gap-3 border-b border-border bg-muted/35 px-4 py-2">
              <ProjectRow className="gap-2">
                <ProjectText className="text-sm font-medium text-foreground">{t('projects.backlogLabel')}</ProjectText>
                <Badge variant="secondary" className="font-mono text-xs font-normal">
                  {filteredBacklog.length}
                </Badge>
              </ProjectRow>
              {vm.canEdit && (
                <ProjectText className="hidden text-xs text-muted-foreground sm:inline">{t('projects.dragToSprintHint')}</ProjectText>
              )}
            </ProjectRow>

            {filteredBacklog.length === 0 ? (
              <ProjectPane className="p-6">
                <EmptyView title={t('projects.emptyBacklogTitle')} description={t('projects.emptyBacklogDescription')} />
              </ProjectPane>
            ) : (
              <ProjectStack>
                {filteredBacklog.map((issue) => (
                  <InlineIssueRow
                    key={issue.id}
                    issue={issue}
                    vm={vm}
                    members={members}
                    epicsById={epicsById}
                    draggable
                    testId={`project-backlog-row-${issue.key}`}
                    trailing={
                      vm.isApprover && assignableSprints.length > 0 ? (
                        <ProjectPane onClick={(event) => event.stopPropagation()}>
                          <Select value="" onValueChange={(sprintId) => vm.addSprintItem.mutate({ sprintId, issueId: issue.id })}>
                            <SelectTrigger className="h-7 w-32 text-xs" data-testid={`project-assign-sprint-${issue.key}`}>
                              <SelectValue placeholder={t('projects.moveToSprint')} />
                            </SelectTrigger>
                            <SelectContent>
                              {assignableSprints.map((sprint) => (
                                <SelectItem key={sprint.id} value={sprint.id}>
                                  {sprint.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </ProjectPane>
                      ) : null
                    }
                  />
                ))}
              </ProjectStack>
            )}

            {vm.rules.createTypes.includes('task') && vm.canEdit && (
              <ProjectRow className="gap-2 border-t border-border/70 bg-muted/20 px-3 py-2">
                <Plus className="size-3.5 shrink-0 text-muted-foreground" />
                <Input
                  value={backlogQuickTitle}
                  onChange={(event) => setBacklogQuickTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      submitQuickBacklog()
                    }
                  }}
                  placeholder={t('projects.quickAddPlaceholder')}
                  className="h-7 flex-1 border-0 bg-transparent px-1 text-xs shadow-none focus-visible:ring-0"
                  data-testid="project-backlog-quick-add"
                />
                {backlogQuickTitle.trim() && (
                  <Button size="sm" className="h-7 cursor-pointer text-xs" disabled={vm.createIssue.isPending} onClick={submitQuickBacklog}>
                    {t('projects.addChecklistItem')}
                  </Button>
                )}
              </ProjectRow>
            )}
          </IssueDropZone>
        </>
      )}
    </ProjectStack>
  )
}

function SprintContainer({
  vm,
  sprint,
  members,
  epicsById,
}: {
  vm: ProjectsViewModel
  sprint: SprintWithIssues
  members: MemberOption[]
  epicsById: Map<string, Issue>
}) {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState(false)
  const [quickTitle, setQuickTitle] = useState('')
  // A sprint only takes estimated work, so the quick add asks for points before it can add.
  const [quickPoints, setQuickPoints] = useState<StoryPoints | null>(null)
  const [quickError, setQuickError] = useState<{ message: string; issueId: string | null } | null>(null)

  const issues = sprint.issues.filter(vm.matchesFilter)
  const progress = computeSprintProgress(sprint)

  const handleDropToSprint = (issueId: string) => {
    if (!vm.canEdit || sprint.status === 'closed') return
    const issue = vm.allWorkIssues.find((item) => item.id === issueId)
    if (!issue) return
    void vm.moveIssueToSprint(issue, sprint.id)
  }

  const submitQuickSprintIssue = () => {
    const trimmed = quickTitle.trim()
    if (!trimmed || quickPoints === null) return
    setQuickError(null)
    vm.createIssue.mutate(
      { type: 'task', title: trimmed, priority: 'medium', points: quickPoints, sprintId: sprint.id },
      {
        onSuccess: () => {
          setQuickTitle('')
          setQuickPoints(null)
        },
        onError: (error) => setQuickError({ message: error.message, issueId: (error as CreateIssueError).createdIssue?.id ?? null }),
      },
    )
  }

  return (
    <IssueDropZone
      disabled={!vm.canEdit || sprint.status === 'closed'}
      onDropIssue={handleDropToSprint}
      className="overflow-hidden rounded-lg border border-border bg-card"
      data-testid={`project-sprint-card-${sprint.id}`}
    >
      <ProjectRow className="flex-wrap justify-between gap-3 border-b border-border bg-muted/35 px-4 py-2">
        <ProjectRow className="min-w-0 flex-1 gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="size-6 shrink-0 cursor-pointer"
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </Button>
          <ProjectText className="truncate text-sm font-medium text-foreground">{sprint.name}</ProjectText>
          <Badge variant={sprint.status === 'active' ? 'default' : 'secondary'} className="text-xs font-normal">
            {t(`projects.sprintStatus.${sprint.status}`)}
          </Badge>
          <ProjectText className="hidden font-mono text-xs text-muted-foreground sm:inline">
            {sprint.startsOn} – {sprint.endsOn}
          </ProjectText>
        </ProjectRow>

        <ProjectRow className="shrink-0 gap-3">
          <ProjectStack className="w-32 gap-1">
            <ProjectRow className="justify-between gap-2">
              <ProjectText className="text-xs text-muted-foreground">{`${progress.done}/${progress.total}`}</ProjectText>
              <ProjectText className="font-mono text-xs text-muted-foreground">
                {t('projects.pointsShort', { count: progress.pointsTotal })}
              </ProjectText>
            </ProjectRow>
            <ProgressBar value={progress.percent} tone={progress.percent === 100 ? 'success' : 'primary'} />
          </ProjectStack>

          {vm.isApprover && sprint.status === 'planned' && !vm.activeSprint && (
            <Button
              size="sm"
              className="h-7 cursor-pointer text-xs"
              disabled={vm.startSprint.isPending || sprint.issues.length === 0}
              onClick={() => vm.startSprint.mutate(sprint.id)}
              data-testid={`project-start-sprint-${sprint.id}`}
            >
              {t('projects.startSprintAction')}
            </Button>
          )}
          {vm.isApprover && sprint.status === 'active' && (
            <Button
              variant="outline"
              size="sm"
              className="h-7 cursor-pointer bg-card text-xs"
              onClick={() => vm.setClosingSprintId(sprint.id)}
              data-testid={`project-close-sprint-${sprint.id}`}
            >
              {t('projects.closeSprintAction')}
            </Button>
          )}
        </ProjectRow>
      </ProjectRow>

      {!collapsed && (
        <>
          {issues.length === 0 ? (
            <ProjectPane className="px-4 py-5 text-center">
              <ProjectText className="text-xs text-muted-foreground">{t('projects.emptySprint')}</ProjectText>
            </ProjectPane>
          ) : (
            <ProjectStack>
              {issues.map((issue) => (
                <InlineIssueRow
                  key={issue.id}
                  issue={issue}
                  vm={vm}
                  members={members}
                  epicsById={epicsById}
                  draggable={sprint.status !== 'closed'}
                  testId={`project-sprint-row-${issue.key}`}
                  trailing={
                    vm.isApprover && sprint.status !== 'closed' ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 cursor-pointer text-xs text-muted-foreground"
                        onClick={(event) => {
                          event.stopPropagation()
                          vm.removeSprintItem.mutate({ sprintId: sprint.id, issueRef: issue.id })
                        }}
                        data-testid={`project-remove-sprint-${issue.key}`}
                      >
                        {t('common.remove')}
                      </Button>
                    ) : null
                  }
                />
              ))}
            </ProjectStack>
          )}

          {vm.rules.createTypes.includes('task') && vm.canEdit && sprint.status !== 'closed' && (
            <ProjectRow className="gap-2 border-t border-border/70 bg-muted/20 px-3 py-2">
              <Plus className="size-3.5 shrink-0 text-muted-foreground" />
              <Input
                value={quickTitle}
                onChange={(event) => setQuickTitle(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    submitQuickSprintIssue()
                  }
                }}
                placeholder={t('projects.quickAddSprintPlaceholder', { sprint: sprint.name })}
                className="h-7 flex-1 border-0 bg-transparent px-1 text-xs shadow-none focus-visible:ring-0"
              />
              {quickTitle.trim() && (
                <>
                  <Select
                    value={quickPoints === null ? undefined : String(quickPoints)}
                    onValueChange={(value) => setQuickPoints(Number(value) as StoryPoints)}
                  >
                    <SelectTrigger
                      className="h-7 w-28 bg-card text-xs"
                      aria-label={t('projects.pointsLabel')}
                      data-testid={`sprint-quick-points-${sprint.id}`}
                    >
                      <SelectValue placeholder={t('projects.quickAddPointsPlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {STORY_POINTS.map((point) => (
                        <SelectItem key={point} value={String(point)}>
                          {t('projects.pointsShort', { count: point })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    className="h-7 cursor-pointer text-xs"
                    disabled={vm.createIssue.isPending || quickPoints === null}
                    onClick={submitQuickSprintIssue}
                    data-testid={`sprint-quick-add-${sprint.id}`}
                  >
                    {t('projects.addChecklistItem')}
                  </Button>
                </>
              )}
            </ProjectRow>
          )}
          {quickError && (
            <ProjectRow
              className="flex-wrap gap-2 border-t border-border/70 bg-muted/20 px-3 py-2"
              role="alert"
              data-testid={`sprint-quick-error-${sprint.id}`}
            >
              <ProjectText className="min-w-0 flex-1 text-xs text-destructive">
                {quickError.issueId
                  ? t('projects.quickAddNotInSprint', { sprint: sprint.name, reason: quickError.message })
                  : quickError.message}
              </ProjectText>
              {quickError.issueId && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 cursor-pointer text-xs"
                  onClick={() => vm.setSelectedIssueId(quickError.issueId)}
                >
                  {t('projects.quickAddOpenIssue')}
                </Button>
              )}
            </ProjectRow>
          )}
        </>
      )}
    </IssueDropZone>
  )
}
