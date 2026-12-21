import { type RefObject, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ProgressBar } from '@/components/ui/issue-indicators'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import { type MemberOption, type Project, TICKET_ROLES, type TicketRole } from '../models/portal.model'
import { computeSprintProgress } from '../utils/project-issues.utils'
import { DisplayModeToggle, InlineIssueRow, IssueKanbanBoard } from './project-issues.view'
import { BoardSkeleton, ErrorView, RowsSkeleton } from './state.view'

export function ProjectBoardView({
  vm,
  project,
  members,
  searchInputRef,
}: {
  vm: ProjectsViewModel
  project: Project
  members: MemberOption[]
  searchInputRef: RefObject<HTMLInputElement | null>
}) {
  const { t } = useTranslation()

  const epicsById = useMemo(() => new Map(vm.epicList.map((epic) => [epic.id, epic])), [vm.epicList])
  const limitByStatus = useMemo(() => new Map((vm.wipLimits.data ?? []).map((item) => [item.status, item.limit])), [vm.wipLimits.data])
  const readinessByIssueId = useMemo(
    () => new Map((vm.boardEpicTickets.data?.tickets ?? []).map((ticket) => [ticket.issue.id, ticket.readiness])),
    [vm.boardEpicTickets.data?.tickets],
  )

  // The toolbar renders at once; only the columns wait for the board's query.
  const boardQuery = project.mode === 'scrum' ? vm.backlog : vm.allIssues

  if (project.mode === 'scrum' && vm.backlog.isSuccess && !vm.activeSprint) {
    return (
      <Card className="rounded-lg shadow-none" data-testid="project-no-active-sprint">
        <CardHeader>
          <CardTitle>{t('projects.noActiveSprintTitle')}</CardTitle>
          <CardDescription>{t('projects.noActiveSprintDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="outline"
            className="cursor-pointer"
            onClick={() => vm.setSubTab('backlog')}
            data-testid="project-go-backlog-button"
          >
            {t('projects.goToBacklog')}
          </Button>
        </CardContent>
      </Card>
    )
  }

  const rawIssues = project.mode === 'scrum' ? (vm.activeSprint?.issues ?? []) : vm.allWorkIssues
  const visibleIssues = rawIssues.filter(vm.matchesFilter)
  const sprintProgress = vm.activeSprint ? computeSprintProgress(vm.activeSprint) : null

  return (
    <ProjectStack className="gap-4" data-testid="project-board-container">
      {project.mode === 'scrum' && vm.activeSprint && sprintProgress && (
        <ProjectPane className="rounded-lg border border-border bg-card px-4 py-3" data-testid="project-active-sprint-header">
          <ProjectRow className="flex-wrap justify-between gap-3">
            <ProjectStack className="min-w-0 flex-1 gap-1">
              <ProjectRow className="flex-wrap gap-2">
                <ProjectText className="text-base font-medium text-foreground">{vm.activeSprint.name}</ProjectText>
                <Badge variant="default" className="text-xs font-normal">
                  {t('projects.sprintStatus.active')}
                </Badge>
                <ProjectText className="font-mono text-xs text-muted-foreground">
                  {vm.activeSprint.startsOn} – {vm.activeSprint.endsOn}
                </ProjectText>
              </ProjectRow>
              {vm.activeSprint.goal && <ProjectText className="text-xs text-muted-foreground">{vm.activeSprint.goal}</ProjectText>}
            </ProjectStack>

            <ProjectRow className="shrink-0 flex-wrap gap-3">
              <ProjectStack className="w-40 gap-1">
                <ProjectRow className="justify-between gap-2">
                  <ProjectText className="text-xs text-muted-foreground">
                    {t('projects.epicProgress', { done: sprintProgress.done, total: sprintProgress.total })}
                  </ProjectText>
                  <ProjectText className="font-mono text-xs text-muted-foreground">
                    {t('projects.pointsShort', { count: sprintProgress.pointsTotal })}
                  </ProjectText>
                </ProjectRow>
                <ProgressBar value={sprintProgress.percent} tone={sprintProgress.percent === 100 ? 'success' : 'primary'} />
              </ProjectStack>

              {vm.isApprover && (
                <Button
                  variant="outline"
                  size="sm"
                  className="cursor-pointer"
                  onClick={() => vm.setClosingSprintId(vm.activeSprint?.id ?? null)}
                  data-testid="project-close-sprint-button"
                >
                  {t('projects.closeSprintAction')}
                </Button>
              )}
            </ProjectRow>
          </ProjectRow>
        </ProjectPane>
      )}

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

        <ProjectRow className="gap-2">
          <DisplayModeToggle mode={vm.boardViewMode} onChange={vm.setBoardViewMode} />
          {vm.canEdit && vm.rules.createTypes.includes('bug') && (
            <Button
              size="sm"
              variant="outline"
              className="h-8 cursor-pointer bg-card text-xs"
              onClick={() => vm.openCreateIssue({ type: 'bug', sprintId: vm.activeSprint?.id })}
              data-testid="project-new-issue-button"
            >
              {t('projects.reportBug')}
            </Button>
          )}
        </ProjectRow>
      </ProjectRow>

      {boardQuery.isPending ? (
        vm.boardViewMode === 'board' ? (
          <BoardSkeleton />
        ) : (
          <RowsSkeleton />
        )
      ) : boardQuery.error ? (
        <ErrorView error={boardQuery.error} retry={() => void boardQuery.refetch()} />
      ) : vm.boardViewMode === 'board' ? (
        <IssueKanbanBoard
          issues={visibleIssues}
          vm={vm}
          epicsById={epicsById}
          readinessByIssueId={readinessByIssueId}
          limitByStatus={limitByStatus}
          sprintIdForNew={vm.activeSprint?.id}
          testIdPrefix="project-board"
        />
      ) : (
        <ProjectStack className="overflow-hidden rounded-lg border border-border bg-card">
          {visibleIssues.length === 0 ? (
            <ProjectPane className="p-6">
              <ProjectText className="text-sm text-muted-foreground">{t('projects.emptyColumn')}</ProjectText>
            </ProjectPane>
          ) : (
            visibleIssues.map((issue) => (
              <InlineIssueRow
                key={issue.id}
                issue={issue}
                vm={vm}
                members={members}
                epicsById={epicsById}
                readiness={readinessByIssueId.get(issue.id)}
              />
            ))
          )}
        </ProjectStack>
      )}
    </ProjectStack>
  )
}
