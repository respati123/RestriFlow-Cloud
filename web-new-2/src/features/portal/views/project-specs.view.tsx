import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ArrowLeft, ChevronRight, Layers, Plus, Waypoints } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { toneChip } from '@/components/ui/tone'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProgressBar } from '@/components/ui/issue-indicators'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import type { EpicTicket, MemberOption } from '../models/portal.model'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import {
  gateStateForDocument,
  summarizeEpicGates,
  type GateVisualState,
} from '../utils/epic-workflow.utils'
import { computeEpicProgress } from '../utils/project-issues.utils'
import type { EpicDetailTab } from '../utils/project-url.utils'
import { EpicContextRail } from './epic-context-rail.view'
import { EpicCriteriaView } from './epic-criteria.view'
import { EpicDocumentsView } from './epic-documents.view'
import { EpicTicketsView } from './epic-tickets.view'
import { TicketContractDialog } from './ticket-contract-dialog.view'
import { EmptyView, ErrorView, RowsSkeleton } from './state.view'

function gatePillClass(state: GateVisualState): string {
  if (state === 'approved') return 'border-success/25 bg-success/10 text-success'
  if (state === 'draft') return 'border-warning/25 bg-warning/10 text-warning'
  if (state === 'stale') return 'border-destructive/25 bg-destructive/10 text-destructive'
  return 'border-border bg-secondary text-muted-foreground'
}

export function ProjectSpecsView({
  vm,
  members,
}: {
  vm: ProjectsViewModel
  members: MemberOption[]
}) {
  const { t } = useTranslation()
  const [overviewFilter, setOverviewFilter] = useState<'all' | 'needs_action' | 'ready'>('all')
  const [epicSearch, setEpicSearch] = useState('')
  const [editingTicket, setEditingTicket] = useState<EpicTicket | null>(null)

  const selectedEpic = vm.epicList.find(epic => epic.id === vm.selectedEpicId) ?? vm.epicList[0] ?? null
  const docsData = vm.epicWorkspace.documents.data
  const criteriaList = vm.epicWorkspace.criteria.data?.criteria ?? []
  const activeCriteriaCount = criteriaList.filter(item => item.status === 'active').length
  const ticketsList = vm.epicWorkspace.tickets.data?.tickets ?? []

  const epicRows = useMemo(() => {
    const needle = epicSearch.trim().toLowerCase()
    return vm.epicList
      .map(epic => {
        const docs = vm.epicDocumentsByEpicId.get(epic.id)
        const gates = summarizeEpicGates({
          documents: docs,
          workIssues: vm.allWorkIssues,
          epicId: epic.id,
        })
        const progress = computeEpicProgress(epic.id, vm.allWorkIssues)
        return { epic, docs, gates, progress }
      })
      .filter(({ epic, gates }) => {
        if (overviewFilter === 'needs_action' && gates.bucket !== 'needs_action') return false
        if (overviewFilter === 'ready' && gates.bucket !== 'ready') return false
        if (!needle) return true
        return (
          epic.title.toLowerCase().includes(needle) ||
          epic.key.toLowerCase().includes(needle) ||
          (epic.featureCode?.toLowerCase().includes(needle) ?? false)
        )
      })
  }, [vm.epicList, vm.epicDocumentsByEpicId, vm.allWorkIssues, overviewFilter, epicSearch])

  // Until the epics arrive the overview renders with skeleton rows, never the "no epics" empty state.
  const epicsWaiting = vm.epics.isPending || !!vm.epics.error

  if (!epicsWaiting && !selectedEpic) {
    return (
      <Card className="rounded-lg p-6 shadow-none" data-testid="project-specs-empty">
        <FieldGroup className="items-center gap-4">
          <EmptyView title={t('projects.noEpicsTitle')} description={t('projects.noEpicsDescription')} />
          {vm.isApprover && (
            <Button
              className="cursor-pointer"
              onClick={() => vm.openCreateIssue('epic')}
              data-testid="project-specs-new-epic-empty"
            >
              {t('projects.newEpic')}
            </Button>
          )}
        </FieldGroup>
      </Card>
    )
  }

  if (vm.epicViewMode === 'list' || epicsWaiting || !selectedEpic) {
    const filterButtons: Array<{ key: 'all' | 'needs_action' | 'ready'; label: string }> = [
      { key: 'all', label: t('projects.epicsFilter.all') },
      { key: 'needs_action', label: t('projects.epicsFilter.needsAction') },
      { key: 'ready', label: t('projects.epicsFilter.ready') },
    ]

    return (
      <ProjectStack className="gap-4" data-testid="project-epics-overview">
        <ProjectRow className="flex-wrap justify-between gap-3">
          <ProjectStack className="gap-0.5">
            <ProjectRow className="gap-2">
              <ProjectText className="text-base font-medium text-foreground">{t('projects.tabs.specs')}</ProjectText>
              <Badge variant="secondary" className="font-mono text-xs font-normal">
                {vm.epicList.length}
              </Badge>
            </ProjectRow>
            <ProjectText className="text-xs text-muted-foreground">
              {t('projects.epicsOverviewSubtitle')}
            </ProjectText>
          </ProjectStack>

          {vm.isApprover && (
            <Button
              size="sm"
              className="cursor-pointer gap-1.5"
              onClick={() => vm.openCreateIssue('epic')}
              data-testid="project-specs-new-epic"
            >
              <Plus className="size-3.5" />
              <ProjectText className="text-xs text-primary-foreground">{t('projects.newEpic')}</ProjectText>
            </Button>
          )}
        </ProjectRow>

        <ProjectRow className="flex-wrap justify-between gap-2">
          <ProjectRow className="flex-wrap gap-1.5">
            {filterButtons.map(btn => {
              const active = overviewFilter === btn.key
              return (
                <Button
                  key={btn.key}
                  type="button"
                  variant={active ? 'secondary' : 'outline'}
                  size="sm"
                  className={`h-7 cursor-pointer text-xs ${
                    active ? 'border-primary/30 bg-selected text-selected-foreground font-medium' : 'bg-card'
                  }`}
                  onClick={() => setOverviewFilter(btn.key)}
                  data-testid={`epics-filter-${btn.key}`}
                >
                  {btn.label}
                </Button>
              )
            })}
          </ProjectRow>

          <Input
            value={epicSearch}
            onChange={event => setEpicSearch(event.target.value)}
            placeholder={t('projects.searchPlaceholder')}
            className="h-8 w-full bg-card sm:w-56"
            data-testid="epics-search-input"
          />
        </ProjectRow>

        {vm.epics.isPending ? (
          <RowsSkeleton rows={5} />
        ) : vm.epics.error ? (
          <ErrorView error={vm.epics.error} retry={() => void vm.epics.refetch()} />
        ) : epicRows.length === 0 ? (
          <ProjectPane className="rounded-lg border border-border bg-card p-6">
            <EmptyView title={t('projects.noEpicsTitle')} description={t('projects.noEpicsDescription')} />
          </ProjectPane>
        ) : (
          <ProjectStack className="overflow-hidden rounded-lg border border-border bg-card">
            <ProjectPane className="hidden border-b border-border bg-muted/35 px-4 py-2 lg:grid lg:grid-cols-[minmax(0,1fr)_280px_140px_132px] lg:gap-4">
              <ProjectText className="text-xs font-medium text-muted-foreground">{t('projects.epicLabel')}</ProjectText>
              <ProjectText className="text-xs font-medium text-muted-foreground">{t('projects.epicRail.gatesHeading')}</ProjectText>
              <ProjectText className="text-xs font-medium text-muted-foreground">{t('projects.epicRail.deliveryProgress')}</ProjectText>
              <ProjectText className="text-right text-xs font-medium text-muted-foreground">{t('projects.actionsLabel')}</ProjectText>
            </ProjectPane>

            {epicRows.map(({ epic, gates, progress }, index) => (
              <ProjectPane key={epic.id}>
                {index > 0 && <Separator />}
                <ProjectPane
                  onClick={() => vm.openEpicWorkspace(epic.id)}
                  data-testid={`project-epic-item-${epic.featureCode ?? epic.key}`}
                  className="grid cursor-pointer grid-cols-1 items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-accent/50 lg:grid-cols-[minmax(0,1fr)_280px_140px_132px] lg:gap-4"
                >
                  <ProjectStack className="min-w-0 gap-0.5">
                    <ProjectRow className="flex-wrap gap-2">
                      <Layers className="size-4 shrink-0 text-primary" />
                      <Badge variant="outline" className={`font-mono text-xs font-normal ${toneChip.violet}`}>
                        {epic.featureCode ?? epic.key}
                      </Badge>
                      <ProjectText className="truncate text-sm font-medium text-foreground">
                        {epic.title}
                      </ProjectText>
                    </ProjectRow>
                    <ProjectText className="line-clamp-1 pl-6 text-xs text-muted-foreground">
                      {epic.description || t('projects.noDescription')}
                    </ProjectText>
                  </ProjectStack>

                  <ProjectRow className="flex-wrap gap-1.5">
                    <Badge variant="outline" className={`px-2 py-0 text-xs font-normal ${gatePillClass(gates.spec)}`}>
                      {t('projects.epicTabs.spec')}
                    </Badge>
                    <Badge variant="outline" className={`px-2 py-0 text-xs font-normal ${gatePillClass(gates.design)}`}>
                      {t('projects.epicTabs.design')}
                    </Badge>
                    <Badge variant="outline" className={`px-2 py-0 text-xs font-normal ${gatePillClass(gates.contract)}`}>
                      {t('projects.epicTabs.contract')}
                    </Badge>
                    <Badge variant="outline" className={`px-2 py-0 text-xs font-normal ${gatePillClass(gates.ticketsReady ? 'approved' : 'empty')}`}>
                      {t('projects.readiness.ready')}
                    </Badge>
                  </ProjectRow>

                  <ProjectStack className="gap-1">
                    <ProjectRow className="justify-between gap-2">
                      <ProjectText className="text-xs text-muted-foreground">
                        {t('projects.epicProgress', { done: progress.done, total: progress.total })}
                      </ProjectText>
                      <ProjectText className="font-mono text-xs text-muted-foreground">
                        {`${progress.percent}%`}
                      </ProjectText>
                    </ProjectRow>
                    <ProgressBar value={progress.percent} tone={progress.percent === 100 && progress.total > 0 ? 'success' : 'primary'} />
                  </ProjectStack>

                  <ProjectRow className="justify-end gap-1" onClick={event => event.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="size-7 cursor-pointer text-muted-foreground"
                      title={t('projects.tabs.productFlow')}
                      onClick={() => vm.openProductFlow({ epicId: epic.id })}
                    >
                      <Waypoints className="size-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 cursor-pointer gap-1 px-2 text-xs"
                      onClick={() => vm.openEpicWorkspace(epic.id)}
                    >
                      <ProjectText className="text-xs">{t('projects.openEpicAction')}</ProjectText>
                      <ChevronRight className="size-3.5" />
                    </Button>
                  </ProjectRow>
                </ProjectPane>
              </ProjectPane>
            ))}
          </ProjectStack>
        )}
      </ProjectStack>
    )
  }

  const detailTabs: Array<{
    key: EpicDetailTab
    label: string
    gate?: GateVisualState
    count?: number
  }> = [
    { key: 'spec', label: t('projects.epicTabs.spec'), gate: gateStateForDocument('spec', docsData) },
    { key: 'criteria', label: t('projects.epicTabs.criteria'), count: activeCriteriaCount },
    { key: 'design', label: t('projects.epicTabs.design'), gate: gateStateForDocument('design', docsData) },
    { key: 'contract', label: t('projects.epicTabs.contract'), gate: gateStateForDocument('contract', docsData) },
    { key: 'tickets', label: t('projects.epicTabs.tickets'), count: ticketsList.length },
  ]

  return (
    <ProjectStack className="gap-4" data-testid="project-specs-view">
      <ProjectRow className="flex-wrap justify-between gap-3">
        <ProjectRow className="min-w-0 flex-wrap gap-2">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 cursor-pointer gap-1.5 px-2 text-xs text-muted-foreground"
            onClick={() => vm.setEpicViewMode('list')}
            data-testid="epic-back-to-list"
          >
            <ArrowLeft className="size-3.5" />
            <ProjectText className="text-xs">{t('projects.allEpicsBack')}</ProjectText>
          </Button>
          <Separator orientation="vertical" className="h-4" />
          <Select value={selectedEpic.id} onValueChange={vm.setSelectedEpicId}>
            <SelectTrigger className="h-8 w-72 max-w-full bg-card" data-testid="epic-switcher">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {vm.epicList.map(epic => (
                <SelectItem key={epic.id} value={epic.id}>
                  {`${epic.featureCode ?? epic.key} · ${epic.title}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </ProjectRow>

        <ProjectRow className="shrink-0 flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            className="h-8 cursor-pointer bg-card text-xs"
            onClick={() => vm.openProductFlow({ epicId: selectedEpic.id })}
            data-testid="epic-open-product-flow"
          >
            {t('projects.tabs.productFlow')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 cursor-pointer bg-card text-xs"
            onClick={() => vm.setSelectedIssueId(selectedEpic.id)}
            data-testid="epic-open-details"
          >
            {t('projects.epicDetailsAction')}
          </Button>
        </ProjectRow>
      </ProjectRow>

      <ProjectStack className="gap-1">
        <ProjectRow className="flex-wrap gap-2">
          <Badge variant="outline" className={`font-mono text-xs font-normal ${toneChip.violet}`}>
            {selectedEpic.featureCode ?? selectedEpic.key}
          </Badge>
          <ProjectText className="text-lg font-medium text-foreground">
            {selectedEpic.title}
          </ProjectText>
        </ProjectRow>
        {selectedEpic.description && (
          <ProjectText className="text-xs text-muted-foreground">
            {selectedEpic.description}
          </ProjectText>
        )}
      </ProjectStack>

      <ProjectPane className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <ProjectStack className="min-w-0 gap-4">
          <ScrollArea viewportClassName="w-full pb-1">
            <ProjectRow className="w-max gap-1 rounded-lg border border-border bg-card p-1" data-testid="epic-detail-tabs">
              {detailTabs.map(tab => {
                const active = vm.epicDetailTab === tab.key
                return (
                  <Button
                    key={tab.key}
                    type="button"
                    variant="ghost"
                    size="sm"
                    className={`h-7 cursor-pointer gap-1.5 whitespace-nowrap px-3 text-xs ${
                      active ? 'bg-selected text-selected-foreground font-medium' : 'text-muted-foreground font-normal'
                    }`}
                    onClick={() => vm.setEpicDetailTab(tab.key)}
                    data-testid={`epic-tab-${tab.key}`}
                  >
                    <ProjectText className="text-xs">{tab.label}</ProjectText>
                    {tab.gate && (
                      <Badge variant="outline" className={`px-1.5 py-0 text-xs font-normal ${gatePillClass(tab.gate)}`}>
                        {t(`projects.docStatus.${tab.gate}`)}
                      </Badge>
                    )}
                    {typeof tab.count === 'number' && (
                      <Badge variant="secondary" className="px-1.5 py-0 font-mono text-xs font-normal">
                        {tab.count}
                      </Badge>
                    )}
                  </Button>
                )
              })}
            </ProjectRow>
          </ScrollArea>

          {vm.epicDetailTab === 'spec' && (
            <EpicDocumentsView
              vm={vm.epicWorkspace}
              activeKind="spec"
              isPm={vm.isPm}
              isTechLead={vm.isTechLead}
            />
          )}

          {vm.epicDetailTab === 'criteria' && (
            <EpicCriteriaView
              vm={vm.epicWorkspace}
              isPm={vm.isPm}
              isTechLead={vm.isTechLead}
            />
          )}

          {vm.epicDetailTab === 'design' && (
            <EpicDocumentsView
              vm={vm.epicWorkspace}
              activeKind="design"
              isPm={vm.isPm}
              isTechLead={vm.isTechLead}
            />
          )}

          {vm.epicDetailTab === 'contract' && (
            <EpicDocumentsView
              vm={vm.epicWorkspace}
              activeKind="contract"
              isPm={vm.isPm}
              isTechLead={vm.isTechLead}
            />
          )}

          {vm.epicDetailTab === 'tickets' && (
            <EpicTicketsView
              vm={vm.epicWorkspace}
              epic={selectedEpic}
              workspaceId={vm.workspaceId}
              members={members}
              isTechLead={vm.isTechLead}
              onSelectIssue={vm.setSelectedIssueId}
              onEditTicket={ticket => setEditingTicket(ticket)}
            />
          )}
        </ProjectStack>

        <EpicContextRail
          vm={vm}
          epic={selectedEpic}
          members={members}
          onSelectTab={vm.setEpicDetailTab}
        />
      </ProjectPane>

      <TicketContractDialog
        open={!!editingTicket}
        onOpenChange={open => { if (!open) setEditingTicket(null) }}
        ticket={editingTicket}
        allTickets={ticketsList}
        epicCriteria={criteriaList}
        vm={vm.epicWorkspace}
      />
    </ProjectStack>
  )
}
