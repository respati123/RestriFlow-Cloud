import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup, FieldTitle } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Timeline, type TimelineColumn, type TimelineRowGroup, type TimelineTone } from '@/components/ui/timeline'
import { TICKET_ROLES, type MemberOption, type StatusCategory } from '../models/portal.model'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import { addDays, buildTimeline, SCALE_DAYS, todayString, type TimelineScale } from '../utils/timeline.utils'
import { ErrorView, LoadingView } from './state.view'

const MIN_COLUMN_WIDTH: Record<TimelineScale, number> = { week: 56, month: 18 }

const toneOf: Record<StatusCategory, TimelineTone> = { todo: 'todo', in_progress: 'progress', done: 'done' }

export function ProjectTimelineView({ vm, members }: { vm: ProjectsViewModel; members: MemberOption[] }) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'id' ? 'id-ID' : 'en-US'
  const scale = vm.timelineScale
  const days = SCALE_DAYS[scale]
  const today = todayString()
  const sprints = vm.timelineSprints.data ?? []

  const layout = useMemo(
    () =>
      buildTimeline({
        issues: vm.timelineIssues.data ?? [],
        sprints: vm.timelineSprints.data ?? [],
        rangeStart: vm.timelineRangeStart,
        days,
        today,
        filters: vm.timelineFilters,
      }),
    [vm.timelineIssues.data, vm.timelineSprints.data, vm.timelineRangeStart, days, today, vm.timelineFilters],
  )

  const formatDay = (date: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`))

  const columns: TimelineColumn[] = layout.days.map(day => ({
    key: day.date,
    label:
      scale === 'week'
        ? formatDay(day.date, { weekday: 'short', day: 'numeric' })
        : day.weekStart
          ? formatDay(day.date, { day: 'numeric', month: 'short' })
          : undefined,
    weekStart: day.weekStart,
    muted: day.weekend,
    today: day.today,
  }))

  const groups: TimelineRowGroup[] = layout.groups.map(group => ({
    id: group.epic?.id ?? 'no-epic',
    label: group.epic ? `${group.epic.featureCode ?? group.epic.key} · ${group.epic.title}` : t('projects.noEpic'),
    meta: String(group.bars.length),
    bars: group.bars.map(bar => {
      const code = bar.issue.ticketCode ?? bar.issue.key
      return {
        id: bar.issue.id,
        code,
        label: bar.issue.title,
        title: t(bar.fromSprint ? 'projects.timeline.barTitleSprint' : 'projects.timeline.barTitle', {
          code,
          title: bar.issue.title,
          start: formatDay(bar.start, { day: 'numeric', month: 'short' }),
          end: formatDay(bar.end, { day: 'numeric', month: 'short' }),
        }),
        offset: bar.offset,
        span: bar.span,
        tone: toneOf[bar.category],
        overdue: bar.overdue,
        tentative: bar.fromSprint,
        clippedStart: bar.clippedStart,
        clippedEnd: bar.clippedEnd,
      }
    }),
  }))

  const bands = layout.bands.map(band => ({
    id: band.sprint.id,
    label: band.sprint.name,
    offset: band.offset,
    span: band.span,
    active: band.sprint.status === 'active',
  }))

  const rangeLabel = `${formatDay(vm.timelineRangeStart, { day: 'numeric', month: 'short' })} – ${formatDay(addDays(vm.timelineRangeStart, days - 1), { day: 'numeric', month: 'short', year: 'numeric' })}`
  const filtered = Object.values(vm.timelineFilters).some(value => value !== 'all')
  const loading = vm.timelineIssues.isPending || vm.timelineSprints.isPending
  const error = vm.timelineIssues.error ?? vm.timelineSprints.error

  return (
    <FieldGroup className="gap-4" data-testid="project-timeline">
      <FieldGroup className="flex-row flex-wrap items-center gap-2">
        <Tabs value={scale} onValueChange={value => vm.setTimelineScale(value as TimelineScale)}>
          <TabsList data-testid="project-timeline-scale">
            <TabsTrigger value="week">{t('projects.timeline.scaleWeek')}</TabsTrigger>
            <TabsTrigger value="month">{t('projects.timeline.scaleMonth')}</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button variant="outline" className="cursor-pointer" onClick={() => vm.shiftTimeline(-1)} data-testid="project-timeline-previous">
          {t('projects.timeline.previous')}
        </Button>
        <Button variant="outline" className="cursor-pointer" onClick={() => vm.setTimelineAnchor(todayString())} data-testid="project-timeline-today">
          {t('projects.timeline.today')}
        </Button>
        <Button variant="outline" className="cursor-pointer" onClick={() => vm.shiftTimeline(1)} data-testid="project-timeline-next">
          {t('projects.timeline.next')}
        </Button>
        <FieldTitle className="text-sm font-normal text-muted-foreground" data-testid="project-timeline-range">{rangeLabel}</FieldTitle>
      </FieldGroup>

      <FieldGroup className="flex-row flex-wrap items-center gap-2">
        <Select value={vm.timelineFilters.epicId} onValueChange={value => vm.updateTimelineFilter('epicId', value)}>
          <SelectTrigger className="w-44" data-testid="project-timeline-epic-filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('projects.allEpics')}</SelectItem>
            {vm.epicList.map(epic => (
              <SelectItem key={epic.id} value={epic.id}>{`${epic.featureCode ?? epic.key} · ${epic.title}`}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={vm.timelineFilters.assigneeId} onValueChange={value => vm.updateTimelineFilter('assigneeId', value)}>
          <SelectTrigger className="w-44" data-testid="project-timeline-assignee-filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('projects.timeline.allAssignees')}</SelectItem>
            <SelectItem value="unassigned">{t('projects.unassigned')}</SelectItem>
            {members.map(member => (
              <SelectItem key={member.id} value={member.id}>{member.email}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={vm.timelineFilters.role} onValueChange={value => vm.updateTimelineFilter('role', value)}>
          <SelectTrigger className="w-32" data-testid="project-timeline-role-filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('projects.allRoles')}</SelectItem>
            {TICKET_ROLES.map(role => (
              <SelectItem key={role} value={role}>{t(`projects.discipline.${role}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {sprints.length > 0 && (
          <Select value={vm.timelineFilters.sprintId} onValueChange={value => vm.updateTimelineFilter('sprintId', value)}>
            <SelectTrigger className="w-40" data-testid="project-timeline-sprint-filter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('projects.timeline.allSprints')}</SelectItem>
              {sprints.map(sprint => (
                <SelectItem key={sprint.id} value={sprint.id}>{sprint.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {filtered && (
          <Button variant="ghost" className="cursor-pointer" onClick={vm.resetTimelineFilters} data-testid="project-timeline-reset">
            {t('projects.timeline.resetFilters')}
          </Button>
        )}
      </FieldGroup>

      {loading ? (
        <LoadingView />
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
            bands={bands}
            groups={groups}
            todayOffset={layout.todayOffset}
            minColumnWidth={MIN_COLUMN_WIDTH[scale]}
            labelWidth={220}
            bandsLabel={t('projects.timeline.sprints')}
            emptyLabel={t('projects.timeline.empty')}
            className="max-h-[calc(100vh-18rem)]"
            onSelectBar={vm.setSelectedIssueId}
          />

          <FieldGroup className="flex-row flex-wrap items-center gap-2" data-testid="project-timeline-legend">
            <Badge variant="outline">{t('projects.timeline.legendTodo')}</Badge>
            <Badge variant="outline" className="border-primary">{t('projects.timeline.legendInProgress')}</Badge>
            <Badge variant="outline" className="border-success">{t('projects.timeline.legendDone')}</Badge>
            <Badge variant="outline" className="border-destructive text-destructive">{t('projects.timeline.legendOverdue')}</Badge>
            <Badge variant="outline" className="border-dashed border-muted-foreground">{t('projects.timeline.legendSprintDates')}</Badge>
          </FieldGroup>

          {layout.unscheduled.length > 0 && (
            <Card className="rounded-lg shadow-none" data-testid="project-timeline-unscheduled">
              <CardHeader>
                <CardTitle>{t('projects.timeline.unscheduledTitle', { count: layout.unscheduled.length })}</CardTitle>
                <CardDescription>{t('projects.timeline.unscheduledDescription')}</CardDescription>
              </CardHeader>
              <CardContent>
                <FieldGroup className="flex-row flex-wrap gap-2">
                  {layout.unscheduled.map(issue => (
                    <Button
                      key={issue.id}
                      variant="outline"
                      size="sm"
                      className="max-w-full cursor-pointer justify-start"
                      onClick={() => vm.setSelectedIssueId(issue.id)}
                    >
                      <Badge variant="secondary" className="font-mono">{issue.ticketCode ?? issue.key}</Badge>
                      <FieldTitle className="truncate text-sm font-normal">{issue.title}</FieldTitle>
                    </Button>
                  ))}
                </FieldGroup>
              </CardContent>
            </Card>
          )}
        </>
      )}
    </FieldGroup>
  )
}
