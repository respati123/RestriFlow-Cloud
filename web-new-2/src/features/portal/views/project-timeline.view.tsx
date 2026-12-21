import { cn } from 'cn'
import { CalendarClock, ChevronLeft, ChevronRight, Ellipsis, ListFilter } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Field, FieldLabel } from '@/components/ui/field'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Timeline, type TimelineColumn, type TimelineColumnGroup, type TimelineRowGroup } from '@/components/ui/timeline'
import { statusTone, toneChip } from '@/components/ui/tone'
import { useIsMobile } from '@/hooks/use-mobile'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import { type Issue, type MemberOption, TICKET_ROLES } from '../models/portal.model'
import {
  addDays,
  buildTimeline,
  SCALE_DAYS,
  type TimelineGroup,
  type TimelineGroupBy,
  type TimelineScale,
  todayString,
} from '../utils/timeline.utils'
import { ChartSkeleton, ErrorView } from './state.view'

const MIN_COLUMN_WIDTH: Record<TimelineScale, number> = { week: 64, month: 30 }
const LEGEND_STATUSES = ['todo', 'in_progress', 'in_review', 'done'] as const

export function ProjectTimelineView({ vm, members }: { vm: ProjectsViewModel; members: MemberOption[] }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'id' ? 'id-ID' : 'en-US'
  const scale = vm.timelineScale
  const days = SCALE_DAYS[scale]
  const today = todayString()
  const sprints = vm.timelineSprints.data ?? []
  const [groupBy, setGroupBy] = useState<TimelineGroupBy>('epic')
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())
  // On a phone the label column gives most of the width back to the dates.
  const isMobile = useIsMobile()

  const layout = useMemo(
    () =>
      buildTimeline({
        issues: vm.timelineIssues.data ?? [],
        sprints: vm.timelineSprints.data ?? [],
        rangeStart: vm.timelineRangeStart,
        days,
        today,
        filters: vm.timelineFilters,
        groupBy,
      }),
    [vm.timelineIssues.data, vm.timelineSprints.data, vm.timelineRangeStart, days, today, vm.timelineFilters, groupBy],
  )

  const issuesById = useMemo(() => new Map((vm.timelineIssues.data ?? []).map((issue) => [issue.id, issue])), [vm.timelineIssues.data])
  const format = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

  const columns: TimelineColumn[] = layout.days.map((day) => ({
    key: day.date,
    day: format(day.date, { day: 'numeric' }),
    // The month scale names weeks in a row above, so each day prints its number only.
    weekday: scale === 'week' ? format(day.date, { weekday: 'short' }) : '',
    weekStart: day.weekStart,
    weekend: day.weekend,
    today: day.today,
  }))

  const columnGroups: TimelineColumnGroup[] | undefined =
    scale === 'month'
      ? layout.days.reduce<TimelineColumnGroup[]>((weeks, day, index) => {
          if (index === 0 || day.weekStart) {
            weeks.push({ key: day.date, label: '', span: 0 })
          }
          const week = weeks[weeks.length - 1]
          week.span += 1
          week.label = `${format(week.key, { day: 'numeric', month: 'short' })} – ${format(day.date, { day: 'numeric', month: 'short' })}`
          return weeks
        }, [])
      : undefined

  const rangeEnd = addDays(vm.timelineRangeStart, days - 1)
  const startMonth = format(vm.timelineRangeStart, { month: 'long', year: 'numeric' })
  const endMonth = format(rangeEnd, { month: 'long', year: 'numeric' })
  const monthTitle =
    startMonth === endMonth
      ? startMonth
      : `${format(vm.timelineRangeStart, { month: 'short' })} – ${format(rangeEnd, { month: 'short', year: 'numeric' })}`

  const groups: TimelineRowGroup[] = layout.groups.map((group) => {
    const assignee = group.assigneeId ? members.find((member) => member.id === group.assigneeId) : undefined
    const label = <GroupLabel key={group.id} group={group} assignee={assignee} groupBy={groupBy} />
    return {
      id: group.id,
      label,
      meta: String(group.bars.length),
      bars: group.bars.map((bar) => {
        const code = bar.issue.ticketCode ?? bar.issue.key
        const status = t(`projects.status.${bar.issue.status ?? 'todo'}`)
        const summary = t(bar.fromSprint ? 'projects.timeline.barTitleSprint' : 'projects.timeline.barTitle', {
          code,
          title: bar.issue.title,
          start: format(bar.start, { day: 'numeric', month: 'short' }),
          end: format(bar.end, { day: 'numeric', month: 'short' }),
        })
        return {
          id: bar.issue.id,
          code,
          label: bar.issue.title,
          title: `${summary} · ${status}`,
          accessibleLabel: `${summary} · ${status}${bar.overdue ? ` · ${t('projects.timeline.legendOverdue')}` : ''}`,
          offset: bar.offset,
          span: bar.span,
          tone: statusTone(bar.issue.status),
          overdue: bar.overdue,
          tentative: bar.fromSprint,
          leading: bar.fromSprint ? <CalendarClock className="size-3.5 shrink-0 text-muted-foreground" aria-hidden /> : undefined,
          clippedStart: bar.clippedStart,
          clippedEnd: bar.clippedEnd,
          trailing:
            bar.issue.assigneeEmail && groupBy === 'epic' ? (
              <Avatar name={bar.issue.assigneeEmail} size="sm" className="size-6" />
            ) : undefined,
        }
      }),
    }
  })

  const bands = layout.bands.map((band) => ({
    id: band.sprint.id,
    label: band.sprint.name,
    offset: band.offset,
    span: band.span,
    active: band.sprint.status === 'active',
  }))

  const toggleGroup = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const rowMenu = (issueId: string) => {
    const issue: Issue | undefined = issuesById.get(issueId)
    if (!issue) return null
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            className="size-7 shrink-0 cursor-pointer text-muted-foreground opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
            aria-label={t('projects.comments.moreActions')}
          >
            <Ellipsis className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => vm.setSelectedIssueId(issue.id)}>{t('projects.timeline.openDetails')}</DropdownMenuItem>
          {vm.canEdit && vm.rules.canAssign(issue.type) && vm.currentUserId && issue.assigneeId !== vm.currentUserId && (
            <DropdownMenuItem onSelect={() => vm.updateIssue.mutate({ ref: issue.id, patch: { assigneeId: vm.currentUserId } })}>
              {t('projects.timeline.assignToMe')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => void navigator.clipboard?.writeText(issue.ticketCode ?? issue.key)}>
            {t('projects.timeline.copyKey', { key: issue.ticketCode ?? issue.key })}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    )
  }

  const activeFilters = Object.values(vm.timelineFilters).filter((value) => value !== 'all').length
  const loading = vm.timelineIssues.isPending || vm.timelineSprints.isPending
  const error = vm.timelineIssues.error ?? vm.timelineSprints.error

  return (
    <ProjectStack className="gap-3" data-testid="project-timeline">
      <ProjectRow className="flex-wrap justify-between gap-2">
        <Tabs value={groupBy} onValueChange={(value) => setGroupBy(value as TimelineGroupBy)}>
          <TabsList data-testid="project-timeline-group-by">
            <TabsTrigger value="epic" className="cursor-pointer">
              {t('projects.timeline.byTasks')}
            </TabsTrigger>
            <TabsTrigger value="assignee" className="cursor-pointer">
              {t('projects.timeline.byPeople')}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <ProjectRow className="gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-8 cursor-pointer"
            onClick={() => vm.shiftTimeline(-1)}
            aria-label={t('projects.timeline.previous')}
            data-testid="project-timeline-previous"
          >
            <ChevronLeft className="size-4" />
          </Button>
          <ProjectText
            className="min-w-40 text-center text-base font-medium text-foreground first-letter:uppercase"
            data-testid="project-timeline-range"
          >
            {monthTitle}
          </ProjectText>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 cursor-pointer"
            onClick={() => vm.shiftTimeline(1)}
            aria-label={t('projects.timeline.next')}
            data-testid="project-timeline-next"
          >
            <ChevronRight className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="ml-1 cursor-pointer"
            onClick={() => vm.setTimelineAnchor(todayString())}
            data-testid="project-timeline-today"
          >
            {t('projects.timeline.today')}
          </Button>
        </ProjectRow>

        <ProjectRow className="gap-2">
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" size="sm" className="cursor-pointer gap-1.5" data-testid="project-timeline-filters">
                <ListFilter className="size-4" />
                {t('projects.timeline.filters')}
                {activeFilters > 0 && (
                  <Badge variant="secondary" className={cn('h-4 px-1.5 font-normal', toneChip.blue)}>
                    {activeFilters}
                  </Badge>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72">
              <ProjectStack className="gap-3">
                <Field>
                  <FieldLabel className="text-xs">{t('projects.epicLabel')}</FieldLabel>
                  <Select value={vm.timelineFilters.epicId} onValueChange={(value) => vm.updateTimelineFilter('epicId', value)}>
                    <SelectTrigger className="w-full" data-testid="project-timeline-epic-filter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t('projects.allEpics')}</SelectItem>
                      {vm.epicList.map((epic) => (
                        <SelectItem key={epic.id} value={epic.id}>{`${epic.featureCode ?? epic.key} · ${epic.title}`}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel className="text-xs">{t('projects.assigneeLabel')}</FieldLabel>
                  <Select value={vm.timelineFilters.assigneeId} onValueChange={(value) => vm.updateTimelineFilter('assigneeId', value)}>
                    <SelectTrigger className="w-full" data-testid="project-timeline-assignee-filter">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{t('projects.timeline.allAssignees')}</SelectItem>
                      <SelectItem value="unassigned">{t('projects.unassigned')}</SelectItem>
                      {members.map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.email}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
                <Field>
                  <FieldLabel className="text-xs">{t('projects.roleLabel')}</FieldLabel>
                  <Select value={vm.timelineFilters.role} onValueChange={(value) => vm.updateTimelineFilter('role', value)}>
                    <SelectTrigger className="w-full" data-testid="project-timeline-role-filter">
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
                </Field>
                {sprints.length > 0 && (
                  <Field>
                    <FieldLabel className="text-xs">{t('projects.sprintLabel')}</FieldLabel>
                    <Select value={vm.timelineFilters.sprintId} onValueChange={(value) => vm.updateTimelineFilter('sprintId', value)}>
                      <SelectTrigger className="w-full" data-testid="project-timeline-sprint-filter">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t('projects.timeline.allSprints')}</SelectItem>
                        {sprints.map((sprint) => (
                          <SelectItem key={sprint.id} value={sprint.id}>
                            {sprint.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
                {activeFilters > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-fit cursor-pointer"
                    onClick={vm.resetTimelineFilters}
                    data-testid="project-timeline-reset"
                  >
                    {t('projects.timeline.resetFilters')}
                  </Button>
                )}
              </ProjectStack>
            </PopoverContent>
          </Popover>
          <Tabs value={scale} onValueChange={(value) => vm.setTimelineScale(value as TimelineScale)}>
            <TabsList data-testid="project-timeline-scale">
              <TabsTrigger value="week" className="cursor-pointer">
                {t('projects.timeline.scaleWeek')}
              </TabsTrigger>
              <TabsTrigger value="month" className="cursor-pointer">
                {t('projects.timeline.scaleMonth')}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </ProjectRow>
      </ProjectRow>

      {loading ? (
        <ChartSkeleton />
      ) : error ? (
        <ErrorView
          error={error}
          retry={() => {
            void vm.timelineIssues.refetch()
            void vm.timelineSprints.refetch()
          }}
        />
      ) : (
        <>
          <Timeline
            columns={columns}
            columnGroups={columnGroups}
            labelWidth={isMobile ? 150 : 280}
            bands={bands}
            groups={groups}
            todayOffset={layout.todayOffset}
            minColumnWidth={MIN_COLUMN_WIDTH[scale]}
            bandsLabel={t('projects.timeline.sprints')}
            emptyLabel={t('projects.timeline.empty')}
            overdueLabel={t('projects.timeline.legendOverdue')}
            collapsed={collapsed}
            onToggleGroup={toggleGroup}
            rowMenu={rowMenu}
            className="max-h-[calc(100vh-15rem)]"
            onSelectBar={vm.setSelectedIssueId}
          />

          <ProjectRow className="flex-wrap gap-2" data-testid="project-timeline-legend">
            {LEGEND_STATUSES.map((status) => (
              <Badge key={status} variant="secondary" className={cn('font-normal', toneChip[statusTone(status)])}>
                {t(`projects.status.${status}`)}
              </Badge>
            ))}
            <Badge variant="outline" className="gap-1 font-normal">
              <CalendarClock className="size-3.5 text-muted-foreground" aria-hidden />
              {t('projects.timeline.legendSprintDates')}
            </Badge>
            <ProjectRow className="gap-1.5 text-xs text-muted-foreground">
              <Badge className="size-4 justify-center rounded-full bg-destructive p-0 text-destructive-foreground">!</Badge>
              {t('projects.timeline.legendOverdue')}
            </ProjectRow>
          </ProjectRow>

          {layout.unscheduled.length > 0 && (
            <Card className="gap-0 rounded-lg py-0 shadow-none" data-testid="project-timeline-unscheduled">
              <CardHeader className="border-b px-4 py-3 [.border-b]:pb-3">
                <CardTitle className="text-sm/5 font-medium">
                  {t('projects.timeline.unscheduledTitle', { count: layout.unscheduled.length })}
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                {layout.unscheduled.map((issue) => (
                  <Button
                    key={issue.id}
                    type="button"
                    variant="ghost"
                    className="h-auto w-full cursor-pointer justify-start gap-3 rounded-none border-b border-border/60 px-4 py-2.5 text-left font-normal whitespace-normal last:border-b-0 hover:bg-accent"
                    onClick={() => vm.setSelectedIssueId(issue.id)}
                  >
                    <ProjectText className="shrink-0 truncate font-mono sm:w-28 text-xs/4 text-muted-foreground">
                      {issue.ticketCode ?? issue.key}
                    </ProjectText>
                    <ProjectText className="min-w-0 flex-1 truncate text-sm/5 text-foreground">{issue.title}</ProjectText>
                    <Badge variant="secondary" className={cn('shrink-0 font-normal', toneChip[statusTone(issue.status)])}>
                      {t(`projects.status.${issue.status ?? 'todo'}`)}
                    </Badge>
                    {issue.assigneeEmail && <Avatar name={issue.assigneeEmail} size="sm" className="size-6 shrink-0" />}
                  </Button>
                ))}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </ProjectStack>
  )
}

// The label of a row group: the epic it belongs to, or the assignee, or nothing set.
function GroupLabel({ group, assignee, groupBy }: { group: TimelineGroup; assignee: MemberOption | undefined; groupBy: TimelineGroupBy }) {
  const { t } = useTranslation()
  if (group.epic) {
    return (
      <>
        <Badge variant="secondary" className={cn('shrink-0 font-mono font-normal', toneChip.violet)}>
          {group.epic.featureCode ?? group.epic.key}
        </Badge>
        <ProjectText className="truncate">{group.epic.title}</ProjectText>
      </>
    )
  }
  if (group.assigneeId) {
    return (
      <>
        <Avatar name={assignee?.email ?? group.bars[0]?.issue.assigneeEmail ?? '?'} size="sm" className="size-6" />
        <ProjectText className="truncate">{assignee?.email ?? group.bars[0]?.issue.assigneeEmail ?? group.assigneeId}</ProjectText>
      </>
    )
  }
  return (
    <ProjectText className="truncate text-muted-foreground">
      {groupBy === 'assignee' ? t('projects.unassigned') : t('projects.noEpic')}
    </ProjectText>
  )
}
