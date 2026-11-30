import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Check, Copy, Settings } from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import {
  BurndownChart,
  CumulativeFlowChart,
  ThroughputChart,
  VelocityChart,
} from '@/components/ui/report-charts'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import type { ProjectReportTab, ReportItem, ReportPointChange } from '../models/portal.model'
import {
  buildFlowSummaryMarkdown,
  buildSprintSummaryMarkdown,
  buildVelocitySummaryMarkdown,
  completionRate,
} from '../utils/project-reports.utils'
import { EmptyView, ErrorView, ChartSkeleton } from './state.view'
import { SummaryCard } from './summary-card.view'

type BreakdownFilter = 'completed' | 'notCompleted' | 'added' | 'removed' | 'changed'

const FLOW_DAY_PRESETS = [7, 14, 30, 60, 90] as const
const VELOCITY_LIMITS = [6, 12, 24] as const

export function ProjectReportsView({ vm }: { vm: ProjectsViewModel }) {
  const { t } = useTranslation()
  const [breakdownSection, setBreakdownSection] = useState<BreakdownFilter>('completed')
  const [copiedSummary, setCopiedSummary] = useState(false)

  const projectMode = vm.activeProject?.mode ?? 'scrum'
  const isScrum = projectMode === 'scrum'

  const currentMarkdown = useMemo(() => {
    if (vm.reportTab === 'burndown' && vm.sprintReportQuery.data) {
      return buildSprintSummaryMarkdown(vm.sprintReportQuery.data, vm.burndownQuery.data ?? null)
    }
    if (vm.reportTab === 'velocity' && vm.velocityQuery.data) {
      return buildVelocitySummaryMarkdown(vm.velocityQuery.data, vm.velocityLimit)
    }
    if (vm.reportTab === 'flow' && vm.flowMetricsQuery.data) {
      return buildFlowSummaryMarkdown(vm.flowMetricsQuery.data)
    }
    return null
  }, [
    vm.reportTab,
    vm.sprintReportQuery.data,
    vm.burndownQuery.data,
    vm.velocityQuery.data,
    vm.velocityLimit,
    vm.flowMetricsQuery.data,
  ])

  const handleCopySummary = async () => {
    if (!currentMarkdown) return
    try {
      await navigator.clipboard.writeText(currentMarkdown)
      setCopiedSummary(true)
      window.setTimeout(() => setCopiedSummary(false), 1800)
    } catch {
      // Clipboard may be blocked in restricted browser contexts.
    }
  }

  return (
    <ProjectStack className="gap-4" data-testid="project-reports-view">
      <ProjectRow className="flex-wrap items-start justify-between gap-3">
        <ProjectStack className="gap-1">
          <ProjectRow className="gap-2">
            <ProjectText className="text-lg font-semibold">{t('projects.reports.title')}</ProjectText>
            <Badge variant="outline" className="font-normal">
              {t(`projects.mode.${projectMode}`)}
            </Badge>
          </ProjectRow>
          <ProjectText className="text-sm text-muted-foreground">{t('projects.reports.subtitle')}</ProjectText>
        </ProjectStack>

        <ProjectRow className="flex-wrap items-center gap-2">
          {vm.reportTab === 'burndown' && vm.reportSprints.length > 0 && (
            <Select value={vm.reportSprintId} onValueChange={vm.setReportSprintId}>
              <SelectTrigger className="h-8 w-64 max-w-full bg-card text-xs" data-testid="reports-sprint-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {vm.reportSprints.map(sprint => (
                  <SelectItem key={sprint.id} value={sprint.id}>
                    <ProjectRow className="gap-2">
                      <ProjectText className="truncate text-xs font-medium">{sprint.name}</ProjectText>
                      <Badge variant="outline" className="px-1.5 py-0 text-xs font-normal text-muted-foreground">
                        {t(`projects.sprintStatus.${sprint.status}`)}
                      </Badge>
                    </ProjectRow>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {vm.reportTab === 'velocity' && (
            <Select
              value={String(vm.velocityLimit)}
              onValueChange={val => vm.setVelocityLimit(Number(val) as 6 | 12 | 24)}
            >
              <SelectTrigger className="h-8 w-44 bg-card text-xs" data-testid="reports-velocity-limit">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {VELOCITY_LIMITS.map(limit => (
                  <SelectItem key={limit} value={String(limit)}>
                    {t('projects.reports.velocityLimit', { count: limit })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {vm.reportTab === 'flow' && (
            <ProjectRow className="rounded-md border border-border bg-card p-0.5" data-testid="reports-flow-days">
              {FLOW_DAY_PRESETS.map(days => {
                const active = vm.flowDays === days
                return (
                  <Button
                    key={days}
                    type="button"
                    size="xs"
                    variant={active ? 'secondary' : 'ghost'}
                    className={`cursor-pointer font-mono ${active ? 'bg-selected text-selected-foreground' : ''}`}
                    onClick={() => vm.setFlowDays(days)}
                    data-testid={`reports-flow-days-${days}`}
                  >
                    {t('projects.reports.daysPreset', { days })}
                  </Button>
                )
              })}
            </ProjectRow>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 cursor-pointer gap-1.5 text-xs"
            disabled={!currentMarkdown}
            onClick={() => void handleCopySummary()}
            data-testid="reports-copy-summary"
          >
            {copiedSummary ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5 text-muted-foreground" />}
            <ProjectText className="text-xs">
              {copiedSummary ? t('common.copied') : t('projects.reports.copySummary')}
            </ProjectText>
          </Button>
        </ProjectRow>
      </ProjectRow>

      {isScrum && (
        <Tabs value={vm.reportTab} onValueChange={v => vm.setReportTab(v as ProjectReportTab)}>
          <TabsList>
            <TabsTrigger value="burndown" className="cursor-pointer" data-testid="reports-tab-burndown">
              {t('projects.reports.tabs.burndown')}
            </TabsTrigger>
            <TabsTrigger value="velocity" className="cursor-pointer" data-testid="reports-tab-velocity">
              {t('projects.reports.tabs.velocity')}
            </TabsTrigger>
            <TabsTrigger value="flow" className="cursor-pointer" data-testid="reports-tab-flow">
              {t('projects.reports.tabs.flow')}
            </TabsTrigger>
          </TabsList>
        </Tabs>
      )}

      {vm.reportTab === 'burndown' && (
        <SprintBurndownSection
          vm={vm}
          section={breakdownSection}
          onChangeSection={setBreakdownSection}
        />
      )}

      {vm.reportTab === 'velocity' && <VelocitySection vm={vm} />}

      {vm.reportTab === 'flow' && <FlowMetricsSection vm={vm} />}
    </ProjectStack>
  )
}

function SprintBurndownSection({
  vm,
  section,
  onChangeSection,
}: {
  vm: ProjectsViewModel
  section: BreakdownFilter
  onChangeSection: (next: BreakdownFilter) => void
}) {
  const { t } = useTranslation()

  if (vm.reportSprints.length === 0) {
    return (
      <Card className="rounded-lg p-6 shadow-none" data-testid="reports-burndown-empty">
        <ProjectStack className="items-center gap-4">
          <EmptyView
            title={t('projects.reports.noSprintTitle')}
            description={t('projects.reports.noSprintDescription')}
          />
          <Button variant="outline" className="cursor-pointer" onClick={() => vm.setSubTab('backlog')}>
            {t('projects.reports.goToBacklog')}
          </Button>
        </ProjectStack>
      </Card>
    )
  }

  if (vm.burndownQuery.isPending || vm.sprintReportQuery.isPending) return <ChartSkeleton />
  if (vm.burndownQuery.error) {
    return <ErrorView error={vm.burndownQuery.error} retry={() => void vm.burndownQuery.refetch()} />
  }
  if (vm.sprintReportQuery.error) {
    return <ErrorView error={vm.sprintReportQuery.error} retry={() => void vm.sprintReportQuery.refetch()} />
  }

  const burndown = vm.burndownQuery.data
  const report = vm.sprintReportQuery.data
  if (!burndown || !report) return null

  const latestRemaining =
    [...burndown.days].reverse().find(day => day.remaining !== null)?.remaining ?? burndown.total
  const rate = completionRate(report.completedPoints, report.committedPoints)

  const sectionButtons: Array<{ id: BreakdownFilter; label: string }> = [
    { id: 'completed', label: t('projects.reports.sections.completed', { count: report.completed.length }) },
    { id: 'notCompleted', label: t('projects.reports.sections.notCompleted', { count: report.notCompleted.length }) },
    { id: 'added', label: t('projects.reports.sections.added', { count: report.addedAfterStart.length }) },
    { id: 'removed', label: t('projects.reports.sections.removed', { count: report.removedAfterStart.length }) },
    { id: 'changed', label: t('projects.reports.sections.changed', { count: report.pointsChanged.length }) },
  ]

  const rows: Array<ReportItem | ReportPointChange> =
    section === 'completed'
      ? report.completed
      : section === 'notCompleted'
        ? report.notCompleted
        : section === 'added'
          ? report.addedAfterStart
          : section === 'removed'
            ? report.removedAfterStart
            : report.pointsChanged

  return (
    <ProjectStack className="gap-4">
      {report.sprint.status === 'planned' && (
        <Alert data-testid="reports-planned-sprint-alert">
          <AlertTitle>{t('projects.reports.plannedBannerTitle')}</AlertTitle>
          <AlertDescription>{t('projects.reports.plannedBannerDescription')}</AlertDescription>
        </Alert>
      )}

      <ProjectPane className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label={t('projects.reports.committed')}
          value={t('projects.pointsShort', { count: report.committedPoints })}
          detail={`${report.sprint.startsOn} → ${report.sprint.endsOn}`}
        />
        <SummaryCard
          label={t('projects.reports.completed')}
          value={`${t('projects.pointsShort', { count: report.completedPoints })} (${rate}%)`}
          detail={t('projects.reports.completedSummary', { count: report.completed.length })}
        />
        <SummaryCard
          label={t('projects.reports.remaining')}
          value={t('projects.pointsShort', { count: latestRemaining })}
          detail={t('projects.reports.remainingLatestDetail')}
        />
        <SummaryCard
          label={t('projects.reports.scopeChangesTitle')}
          value={t('projects.reports.addedRemovedMeta', {
            added: report.addedAfterStart.length,
            removed: report.removedAfterStart.length,
          })}
          detail={t('projects.reports.scopeChangesDetail', { changed: report.pointsChanged.length })}
        />
      </ProjectPane>

      <Card className="rounded-lg shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('projects.reports.burndownTitle')}</CardTitle>
          <CardDescription>{t('projects.reports.burndownDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <BurndownChart
            days={burndown.days}
            idealLabel={t('projects.reports.ideal')}
            remainingLabel={t('projects.reports.remaining')}
            emptyLabel={t('projects.reports.burndownEmpty')}
            ariaLabel={t('projects.reports.burndownAria')}
          />
        </CardContent>
      </Card>

      <Card className="rounded-lg shadow-none">
        <CardHeader className="gap-3 pb-3">
          <ProjectRow className="flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">{t('projects.reports.breakdownTitle')}</CardTitle>
            <ProjectRow className="flex-wrap gap-1">
              {sectionButtons.map(btn => {
                const active = section === btn.id
                return (
                  <Button
                    key={btn.id}
                    type="button"
                    size="xs"
                    variant={active ? 'secondary' : 'ghost'}
                    className={`cursor-pointer ${active ? 'bg-selected text-selected-foreground font-medium' : ''}`}
                    onClick={() => onChangeSection(btn.id)}
                    data-testid={`reports-breakdown-filter-${btn.id}`}
                  >
                    {btn.label}
                  </Button>
                )
              })}
            </ProjectRow>
          </ProjectRow>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {rows.length === 0 ? (
            <ProjectPane className="px-6 pb-6">
              <ProjectText className="text-sm text-muted-foreground">
                {section === 'notCompleted' && report.completed.length > 0
                  ? t('projects.reports.allCompletedInSprint')
                  : t('projects.reports.breakdownEmpty')}
              </ProjectText>
            </ProjectPane>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('projects.tableKey')}</TableHead>
                  <TableHead>{t('projects.tableTitle')}</TableHead>
                  <TableHead>{t('projects.tableType')}</TableHead>
                  <TableHead>{t('projects.tableStatus')}</TableHead>
                  <TableHead className="text-right">
                    {section === 'changed' ? t('projects.reports.colChange') : t('projects.reports.colPoints')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((item, idx) => (
                  <TableRow
                    key={`${item.id}-${idx}`}
                    className="cursor-pointer hover:bg-accent/40"
                    onClick={() => vm.setSelectedIssueId(item.id)}
                    data-testid={`reports-breakdown-row-${item.id}`}
                  >
                    <TableCell className="font-mono text-xs text-muted-foreground">{item.key}</TableCell>
                    <TableCell className="font-medium">{item.title}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {t(`projects.type.${item.type}`, { defaultValue: item.type })}
                    </TableCell>
                    <TableCell>
                      {item.status ? (
                        <Badge variant="outline" className="font-normal">
                          {t(`projects.status.${item.status}`, { defaultValue: item.status })}
                        </Badge>
                      ) : (
                        '—'
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {section === 'changed' && 'before' in item
                        ? `${item.before ?? 0} → ${item.after ?? 0}`
                        : item.points ?? '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </ProjectStack>
  )
}

function VelocitySection({ vm }: { vm: ProjectsViewModel }) {
  const { t } = useTranslation()

  if (vm.velocityQuery.isPending) return <ChartSkeleton />
  if (vm.velocityQuery.error) {
    return <ErrorView error={vm.velocityQuery.error} retry={() => void vm.velocityQuery.refetch()} />
  }

  const data = vm.velocityQuery.data
  if (!data) return null

  if (data.sprints.length === 0) {
    return (
      <Card className="rounded-lg p-6 shadow-none" data-testid="reports-velocity-empty">
        <EmptyView
          title={t('projects.reports.noVelocityTitle')}
          description={t('projects.reports.noVelocityDescription')}
        />
      </Card>
    )
  }

  const latest = data.sprints[data.sprints.length - 1]
  const latestRate = completionRate(latest.completedPoints, latest.committedPoints)
  const totalAdded = data.sprints.reduce((sum, s) => sum + s.addedPoints, 0)

  return (
    <ProjectStack className="gap-4">
      <ProjectPane className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label={t('projects.reports.avgCompletedTitle')}
          value={t('projects.pointsShort', { count: data.averageCompleted })}
          detail={t('projects.reports.avgCompletedDetail', { count: data.sprints.length })}
        />
        <SummaryCard
          label={t('projects.reports.closedSprintsTitle')}
          value={data.sprints.length}
          detail={t('projects.reports.velocitySprintsDetail', { limit: vm.velocityLimit })}
        />
        <SummaryCard
          label={t('projects.reports.latestRateTitle')}
          value={`${latestRate}%`}
          detail={latest.name}
        />
        <SummaryCard
          label={t('projects.reports.totalAddedTitle')}
          value={t('projects.pointsShort', { count: totalAdded })}
          detail={t('projects.reports.totalAddedDetail')}
        />
      </ProjectPane>

      <Card className="rounded-lg shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('projects.reports.velocityTitle')}</CardTitle>
          <CardDescription>{t('projects.reports.velocityDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <VelocityChart
            sprints={data.sprints}
            averageCompleted={data.averageCompleted}
            committedLabel={t('projects.reports.committed')}
            completedLabel={t('projects.reports.completed')}
            addedLabel={t('projects.reports.added')}
            averageLabel={t('projects.reports.avgCompletedTitle')}
            emptyLabel={t('projects.reports.noVelocityTitle')}
            ariaLabel={t('projects.reports.velocityAria')}
          />
        </CardContent>
      </Card>

      <Card className="rounded-lg shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('projects.reports.closedSprintsTitle')}</CardTitle>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('projects.reports.colSprint')}</TableHead>
                <TableHead>{t('projects.reports.colDates')}</TableHead>
                <TableHead className="text-right">{t('projects.reports.colCommitted')}</TableHead>
                <TableHead className="text-right">{t('projects.reports.colAdded')}</TableHead>
                <TableHead className="text-right">{t('projects.reports.colCompleted')}</TableHead>
                <TableHead className="text-right">{t('projects.reports.colRate')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.sprints.map(sprint => {
                const rate = completionRate(sprint.completedPoints, sprint.committedPoints)
                return (
                  <TableRow
                    key={sprint.sprintId}
                    className="cursor-pointer hover:bg-accent/40"
                    onClick={() => {
                      vm.setReportSprintId(sprint.sprintId)
                      vm.setReportTab('burndown')
                    }}
                    data-testid={`reports-velocity-row-${sprint.sprintId}`}
                  >
                    <TableCell className="font-medium">{sprint.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {`${sprint.startsOn} → ${sprint.endsOn}`}
                    </TableCell>
                    <TableCell className="text-right font-mono text-xs">{sprint.committedPoints}</TableCell>
                    <TableCell className="text-right font-mono text-xs">{`+${sprint.addedPoints}`}</TableCell>
                    <TableCell className="text-right font-mono text-xs font-medium">{sprint.completedPoints}</TableCell>
                    <TableCell className="text-right font-mono text-xs">{`${rate}%`}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </ProjectStack>
  )
}

function FlowMetricsSection({ vm }: { vm: ProjectsViewModel }) {
  const { t } = useTranslation()

  if (vm.flowMetricsQuery.isPending) return <ChartSkeleton />
  if (vm.flowMetricsQuery.error) {
    return <ErrorView error={vm.flowMetricsQuery.error} retry={() => void vm.flowMetricsQuery.refetch()} />
  }

  const metrics = vm.flowMetricsQuery.data
  if (!metrics) return null

  const overCount = metrics.wip.byStatus.filter(item => item.over).length

  return (
    <ProjectStack className="gap-4">
      <ProjectPane className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="WIP"
          value={metrics.wip.total}
          detail={
            overCount > 0
              ? t('projects.reports.overWipWarning', { count: overCount })
              : t('projects.reports.allWithinWipLimit')
          }
        />
        <SummaryCard
          label={t('projects.reports.cycleTimeTitle')}
          value={t('projects.reports.daysUnit', { days: metrics.cycleTime.median })}
          detail={t('projects.reports.cycleTimeDetail', {
            avg: metrics.cycleTime.average,
            p85: metrics.cycleTime.p85,
            count: metrics.cycleTime.count,
          })}
        />
        <SummaryCard
          label={t('projects.reports.throughputTitle')}
          value={metrics.throughput.total}
          detail={t('projects.reports.throughputDetail', { days: metrics.days })}
        />
        <SummaryCard
          label={t('projects.reports.avgAgeTitle')}
          value={t('projects.reports.daysUnit', { days: metrics.workItemAge.average })}
          detail={t('projects.reports.avgAgeDetail')}
        />
      </ProjectPane>

      {metrics.wip.byStatus.length > 0 && (
        <Card className="rounded-lg shadow-none">
          <CardHeader className="pb-3">
            <ProjectRow className="flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">{t('projects.reports.wipTitle')}</CardTitle>
              {vm.isApprover && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 cursor-pointer gap-1.5 text-xs"
                  onClick={() => vm.setSubTab('settings')}
                  data-testid="reports-configure-wip"
                >
                  <Settings className="size-3.5 text-muted-foreground" />
                  <ProjectText className="text-xs">{t('projects.reports.configureWip')}</ProjectText>
                </Button>
              )}
            </ProjectRow>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {metrics.wip.byStatus.map(col => {
              const pct = col.limit ? Math.min(100, Math.round((col.count / col.limit) * 100)) : col.count > 0 ? 45 : 0
              return (
                <ProjectStack
                  key={col.status}
                  className={`gap-2 rounded-md border p-3 ${
                    col.over ? 'border-destructive/60 bg-destructive/5' : 'border-border bg-background'
                  }`}
                  data-testid={`reports-wip-status-${col.status}`}
                >
                  <ProjectRow className="justify-between gap-2">
                    <ProjectText className="text-xs font-medium">
                      {t(`projects.status.${col.status}`, { defaultValue: col.status })}
                    </ProjectText>
                    <ProjectRow className="gap-1">
                      {col.over && <AlertTriangle className="size-3.5 text-destructive" />}
                      <ProjectText className={`font-mono text-xs ${col.over ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}>
                        {col.limit !== null
                          ? t('projects.reports.wipLimitOf', { count: col.count, limit: col.limit })
                          : t('projects.reports.wipNoLimit', { count: col.count })}
                      </ProjectText>
                    </ProjectRow>
                  </ProjectRow>
                  <ProjectPane className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <ProjectPane
                      className={`h-full rounded-full ${col.over ? 'bg-destructive' : 'bg-primary'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </ProjectPane>
                </ProjectStack>
              )
            })}
          </CardContent>
        </Card>
      )}

      <ProjectPane className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="rounded-lg shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t('projects.reports.cfdTitle')}</CardTitle>
            <CardDescription>{t('projects.reports.cfdDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <CumulativeFlowChart
              points={metrics.cumulativeFlow}
              todoLabel={t('projects.reports.todo')}
              inProgressLabel={t('projects.reports.inProgress')}
              doneLabel={t('projects.reports.done')}
              emptyLabel={t('projects.reports.cfdEmpty')}
              ariaLabel={t('projects.reports.cfdAria')}
            />
          </CardContent>
        </Card>

        <Card className="rounded-lg shadow-none">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">{t('projects.reports.throughputTitle')}</CardTitle>
            <CardDescription>{t('projects.reports.throughputDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <ThroughputChart
              perDay={metrics.throughput.perDay}
              doneLabel={t('projects.reports.done')}
              emptyLabel={t('projects.reports.cfdEmpty')}
              ariaLabel={t('projects.reports.throughputAria')}
            />
          </CardContent>
        </Card>
      </ProjectPane>

      <Card className="rounded-lg shadow-none">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{t('projects.reports.oldestTitle')}</CardTitle>
          <CardDescription>{t('projects.reports.oldestDescription')}</CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          {metrics.workItemAge.oldest.length === 0 ? (
            <ProjectPane className="px-6 pb-6">
              <ProjectText className="text-sm text-muted-foreground">{t('projects.reports.oldestEmpty')}</ProjectText>
            </ProjectPane>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('projects.tableKey')}</TableHead>
                  <TableHead>{t('projects.tableTitle')}</TableHead>
                  <TableHead className="text-right">{t('projects.reports.colAgeDays')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metrics.workItemAge.oldest.map(item => (
                  <TableRow
                    key={item.id}
                    className="cursor-pointer hover:bg-accent/40"
                    onClick={() => vm.setSelectedIssueId(item.id)}
                    data-testid={`reports-oldest-row-${item.id}`}
                  >
                    <TableCell className="font-mono text-xs text-muted-foreground">{item.key}</TableCell>
                    <TableCell className="font-medium">{item.title}</TableCell>
                    <TableCell className="text-right font-mono text-xs">
                      {t('projects.reports.daysUnit', { days: item.ageDays })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </ProjectStack>
  )
}
