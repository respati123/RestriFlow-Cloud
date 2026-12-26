import { AlertCircle, Check, Circle, CircleDot, ExternalLink, Lock, MessageSquare, Waypoints } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProgressBar } from '@/components/ui/issue-indicators'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import {
  type AcceptanceCriterion,
  type DesignMappingEntry,
  EPIC_DOCUMENT_OWNER,
  type EpicDocumentKind,
  type Issue,
  type MemberOption,
} from '../models/portal.model'
import {
  computeEpicNextStep,
  type GateVisualState,
  gateStateForDocument,
  testCaseCoverage,
  uiGateState,
} from '../utils/epic-workflow.utils'
import { computeEpicProgress } from '../utils/project-issues.utils'
import type { EpicDetailTab, EpicRailTab } from '../utils/project-url.utils'
import { docBadgeClass } from './epic-documents.view'
import { IssueCommentsSection } from './issue-comments.view'

function StageGateIcon({ state }: { state: GateVisualState }) {
  if (state === 'approved') return <Check className="size-3.5 shrink-0 text-success" />
  if (state === 'stale') return <AlertCircle className="size-3.5 shrink-0 text-destructive" />
  if (state === 'draft') return <CircleDot className="size-3.5 shrink-0 text-warning" />
  if (state === 'blocked') return <Lock className="size-3.5 shrink-0 text-muted-foreground" />
  return <Circle className="size-3.5 shrink-0 text-muted-foreground" />
}

function coverageDotClass(covered: boolean): string {
  return covered ? 'border-success/25 bg-success/10 text-success' : 'border-border bg-secondary text-muted-foreground'
}

export function EpicContextRail({
  vm,
  epic,
  members,
  onSelectTab,
}: {
  vm: ProjectsViewModel
  epic: Issue
  members: MemberOption[]
  onSelectTab: (tab: EpicDetailTab) => void
}) {
  const { t } = useTranslation()
  const ep = vm.epicWorkspace
  const docsData = ep.documents.data
  const docs = docsData?.documents ?? []
  const criteria = ep.criteria.data?.criteria ?? []
  const activeCriteria = criteria.filter((item) => item.status === 'active')
  const tickets = ep.tickets.data?.tickets ?? []
  const commentsCount = ep.comments.data?.length ?? 0

  const [mapNumber, setMapNumber] = useState<number | null>(null)
  const [mapRepo, setMapRepo] = useState('backend')
  const [mapComponent, setMapComponent] = useState('')
  const [mapLevel, setMapLevel] = useState('integration')
  const [mapEntries, setMapEntries] = useState<DesignMappingEntry[]>([])

  const nextStep = computeEpicNextStep({
    documents: docsData,
    criteria,
    tickets,
    uiDesigns: ep.uiDesigns.data,
    isPm: vm.isPm,
    isTechLead: vm.isTechLead,
    isBackend: vm.rules.canAuthorDocument('contract'),
    isUiUx: vm.isUiUx,
    isQa: vm.isQa,
  })

  const ownerBadgeLabel = nextStep.owner === 'team' ? t('nav.team') : t(`projects.docOwner.${nextStep.owner}`)
  const uiGate = uiGateState(ep.uiDesigns.data)
  const cases = testCaseCoverage(criteria)

  const progress = computeEpicProgress(epic.id, vm.allWorkIssues)
  const startableCount = tickets.filter((item) => item.readiness.startable).length

  const railTabs: Array<{ key: EpicRailTab; label: string; count?: number }> = [
    { key: 'pipeline', label: t('projects.epicRail.pipeline') },
    { key: 'criteria', label: t('projects.epicRail.criteria'), count: activeCriteria.length },
    { key: 'discussion', label: t('projects.epicRail.discussion'), count: commentsCount },
  ]

  const docStages: Array<{ kind: EpicDocumentKind; number: number; title: string }> = [
    { kind: 'spec', number: 1, title: t('projects.epicTabs.spec') },
    { kind: 'design', number: 3, title: t('projects.epicTabs.design') },
    { kind: 'contract', number: 4, title: t('projects.epicTabs.contract') },
  ]

  const openMapDialog = (ac: AcceptanceCriterion) => {
    setMapNumber(ac.number)
    setMapEntries(ac.designMapping)
    setMapComponent('')
    ep.mapCriterion.reset()
  }

  return (
    <>
      <ProjectStack
        className="w-full shrink-0 overflow-hidden rounded-lg border border-border bg-card xl:sticky xl:top-4 xl:w-[320px]"
        data-testid="epic-context-rail"
      >
        <ProjectRow className="grid grid-cols-3 border-b border-border bg-muted/35 p-1">
          {railTabs.map((tab) => {
            const active = vm.epicRailTab === tab.key
            return (
              <Button
                key={tab.key}
                type="button"
                variant="ghost"
                size="sm"
                className={`h-7 cursor-pointer gap-1 px-2 text-xs ${
                  active ? 'bg-card text-foreground font-medium shadow-none' : 'text-muted-foreground font-normal'
                }`}
                onClick={() => vm.setEpicRailTab(tab.key)}
                data-testid={`epic-rail-tab-${tab.key}`}
              >
                <ProjectText className="truncate text-xs">{tab.label}</ProjectText>
                {typeof tab.count === 'number' && (
                  <ProjectText className="font-mono text-xs text-muted-foreground">{tab.count}</ProjectText>
                )}
              </Button>
            )
          })}
        </ProjectRow>

        {vm.epicRailTab === 'pipeline' && (
          <ProjectStack className="gap-4 p-4">
            <ProjectStack className="gap-2 rounded-md border border-primary/20 bg-selected/50 p-3" data-testid="epic-next-step-banner">
              <ProjectRow className="justify-between gap-2">
                <ProjectText className="text-xs font-medium text-selected-foreground">{t('projects.nextStep.label')}</ProjectText>
                <Badge variant="outline" className="text-xs font-normal">
                  {ownerBadgeLabel}
                </Badge>
              </ProjectRow>
              <ProjectText className="text-xs/4 text-foreground">
                {t(`projects.nextStep.${nextStep.kind}`, { count: nextStep.count ?? 0 })}
              </ProjectText>
              {nextStep.stage === 'board' ? (
                <Button
                  size="sm"
                  className="h-7 w-full cursor-pointer text-xs"
                  onClick={() => vm.openEpicOnBoard(epic.id)}
                  data-testid="epic-next-step-board"
                >
                  {t('projects.nextStep.openOnBoard')}
                </Button>
              ) : vm.epicDetailTab !== nextStep.stage ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 w-full cursor-pointer bg-card text-xs"
                  onClick={() => onSelectTab(nextStep.stage as EpicDetailTab)}
                  data-testid="epic-next-step-go"
                >
                  {t('projects.nextStep.goToStep')}
                </Button>
              ) : null}
            </ProjectStack>

            <ProjectStack className="gap-1.5" data-testid="epic-pipeline-strip">
              <ProjectText className="text-xs font-medium text-muted-foreground">{t('projects.epicRail.gatesHeading')}</ProjectText>

              {docStages.map((step) => {
                const doc = docs.find((item) => item.kind === step.kind)
                const blocked = docsData?.blocked[step.kind] ?? null
                const gate = gateStateForDocument(step.kind, docsData)
                const selected = vm.epicDetailTab === step.kind
                const canAuthor = vm.rules.canAuthorDocument(step.kind)
                const statusLabel = t(`projects.docStatus.${gate}`)

                const row = (
                  <ProjectStack
                    key={step.kind}
                    className={`rounded-md border p-2 transition-colors duration-150 ${
                      selected ? 'border-primary/40 bg-selected/60' : 'border-border/70 hover:bg-accent/40'
                    }`}
                    data-testid={`epic-pipeline-step-${step.kind}`}
                  >
                    <ProjectRow className="cursor-pointer justify-between gap-2" onClick={() => onSelectTab(step.kind)}>
                      <ProjectRow className="min-w-0 gap-2">
                        <StageGateIcon state={gate} />
                        <ProjectText className="truncate text-xs font-medium text-foreground">
                          {`${step.number}. ${step.title}`}
                        </ProjectText>
                      </ProjectRow>
                      <Badge
                        variant="outline"
                        className={`shrink-0 text-xs font-normal ${docBadgeClass(doc?.status ?? (blocked ? 'blocked' : 'empty'), Boolean(doc?.stale))}`}
                      >
                        {statusLabel}
                      </Badge>
                    </ProjectRow>

                    <ProjectRow className="mt-1 justify-between gap-2 pl-5">
                      <ProjectText className="text-xs text-muted-foreground">
                        {t(`projects.docOwner.${EPIC_DOCUMENT_OWNER[step.kind]}`)}
                        {doc ? ` · v${doc.version}` : blocked ? ` · ${t('projects.waitingUpstream')}` : ''}
                      </ProjectText>
                      {doc && doc.status === 'draft' && !blocked && canAuthor && !(step.kind === 'spec' && ep.unsavedSpec) && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 cursor-pointer bg-card px-2 text-xs"
                          disabled={ep.approveDocument.isPending}
                          onClick={() => ep.approveDocument.mutate(doc.id)}
                          data-testid={`epic-rail-approve-${step.kind}`}
                        >
                          {t(step.kind === 'design' ? 'projects.approveDocument' : 'projects.publishAction')}
                        </Button>
                      )}
                    </ProjectRow>
                  </ProjectStack>
                )
                if (step.kind !== 'spec') return row
                return [
                  row,
                  <ProjectStack
                    key="ui"
                    className={`rounded-md border p-2 transition-colors duration-150 ${
                      vm.epicDetailTab === 'ui' ? 'border-primary/40 bg-selected/60' : 'border-border/70 hover:bg-accent/40'
                    }`}
                    data-testid="epic-pipeline-step-ui"
                  >
                    <ProjectRow className="cursor-pointer justify-between gap-2" onClick={() => onSelectTab('ui')}>
                      <ProjectRow className="min-w-0 gap-2">
                        <StageGateIcon state={uiGate} />
                        <ProjectText className="truncate text-xs font-medium text-foreground">{`2. ${t('projects.epicTabs.ui')}`}</ProjectText>
                      </ProjectRow>
                      <Badge
                        variant="outline"
                        className={`shrink-0 text-xs font-normal ${docBadgeClass(uiGate === 'empty' ? 'blocked' : uiGate, uiGate === 'stale')}`}
                      >
                        {t(`projects.docStatus.${uiGate}`)}
                      </Badge>
                    </ProjectRow>
                    <ProjectRow className="mt-1 justify-between gap-2 pl-5">
                      <ProjectText className="text-xs text-muted-foreground">{t('projects.pipeline.uiOwner')}</ProjectText>
                      {vm.isPm && (uiGate === 'draft' || uiGate === 'stale') && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-6 cursor-pointer bg-card px-2 text-xs"
                          disabled={ep.approveUiDesign.isPending}
                          onClick={() => ep.approveUiDesign.mutate()}
                          data-testid="epic-rail-approve-ui"
                        >
                          {t('projects.approveDocument')}
                        </Button>
                      )}
                    </ProjectRow>
                  </ProjectStack>,
                ]
              })}

              <ProjectStack
                className={`cursor-pointer rounded-md border p-2 transition-colors duration-150 ${
                  vm.epicDetailTab === 'criteria' ? 'border-primary/40 bg-selected/60' : 'border-border/70 hover:bg-accent/40'
                }`}
                onClick={() => onSelectTab('criteria')}
                data-testid="epic-pipeline-step-test-cases"
              >
                <ProjectRow className="justify-between gap-2">
                  <ProjectRow className="min-w-0 gap-2">
                    <StageGateIcon state={cases.done ? 'approved' : cases.covered > 0 ? 'draft' : 'empty'} />
                    <ProjectText className="truncate text-xs font-medium text-foreground">{`5. ${t('projects.pipeline.testCasesStep')}`}</ProjectText>
                  </ProjectRow>
                  <Badge variant="outline" className="shrink-0 font-mono text-xs font-normal">
                    {t('projects.pipeline.testCasesCount', { covered: cases.covered, total: cases.total })}
                  </Badge>
                </ProjectRow>
                <ProjectText className="mt-1 pl-5 text-xs text-muted-foreground">
                  {cases.total > 0 && !cases.negative ? t('projects.pipeline.testCasesNoNegative') : t('projects.docOwner.qa')}
                </ProjectText>
              </ProjectStack>

              <ProjectStack
                className={`cursor-pointer rounded-md border p-2 transition-colors duration-150 ${
                  vm.epicDetailTab === 'tickets' ? 'border-primary/40 bg-selected/60' : 'border-border/70 hover:bg-accent/40'
                }`}
                onClick={() => onSelectTab('tickets')}
                data-testid="epic-pipeline-step-tickets"
              >
                <ProjectRow className="justify-between gap-2">
                  <ProjectRow className="min-w-0 gap-2">
                    <StageGateIcon
                      state={tickets.length > 0 && startableCount === tickets.length ? 'approved' : tickets.length > 0 ? 'draft' : 'empty'}
                    />
                    <ProjectText className="truncate text-xs font-medium text-foreground">
                      {`6. ${t('projects.pipeline.ticketsStep')}`}
                    </ProjectText>
                  </ProjectRow>
                  <Badge variant="outline" className="shrink-0 font-mono text-xs font-normal">
                    {tickets.length > 0
                      ? t('projects.pipeline.ticketsReadyCount', { ready: startableCount, total: tickets.length })
                      : t('projects.pipeline.ticketsNone')}
                  </Badge>
                </ProjectRow>
                <ProjectText className="mt-1 pl-5 text-xs text-muted-foreground">{t('projects.pipeline.teamOwner')}</ProjectText>
              </ProjectStack>
            </ProjectStack>

            <Separator />

            <ProjectStack className="gap-2">
              <ProjectRow className="justify-between gap-2">
                <ProjectText className="text-xs font-medium text-muted-foreground">{t('projects.epicRail.deliveryProgress')}</ProjectText>
                <ProjectText className="font-mono text-xs text-muted-foreground">
                  {`${progress.done}/${progress.total} (${progress.percent}%)`}
                </ProjectText>
              </ProjectRow>
              <ProgressBar value={progress.percent} tone={progress.percent === 100 && progress.total > 0 ? 'success' : 'primary'} />

              <ProjectRow className="grid grid-cols-2 gap-2 pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 cursor-pointer gap-1 text-xs"
                  onClick={() => vm.openEpicOnBoard(epic.id)}
                >
                  <ExternalLink className="size-3" />
                  <ProjectText className="text-xs">{t('projects.tabs.board')}</ProjectText>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 cursor-pointer gap-1 text-xs"
                  onClick={() => vm.openProductFlow({ epicId: epic.id })}
                >
                  <Waypoints className="size-3" />
                  <ProjectText className="text-xs">{t('projects.tabs.productFlow')}</ProjectText>
                </Button>
              </ProjectRow>
            </ProjectStack>
          </ProjectStack>
        )}

        {vm.epicRailTab === 'criteria' && (
          <ProjectStack className="gap-2 p-3">
            <ProjectRow className="justify-between gap-2 px-1">
              <ProjectText className="text-xs text-muted-foreground">
                {t('projects.criteriaTitle', { count: activeCriteria.length })}
              </ProjectText>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 cursor-pointer px-1.5 text-xs text-primary"
                onClick={() => onSelectTab('criteria')}
              >
                {t('projects.epicRail.manageCriteria')}
              </Button>
            </ProjectRow>

            {activeCriteria.length === 0 ? (
              <ProjectPane className="p-4 text-center">
                <ProjectText className="text-xs text-muted-foreground">{t('projects.noCriteriaTitle')}</ProjectText>
              </ProjectPane>
            ) : (
              <ScrollArea viewportClassName="max-h-[58vh] pr-1">
                <ProjectStack className="gap-2">
                  {activeCriteria.map((ac) => (
                    <ProjectStack
                      key={ac.id}
                      className="gap-1.5 rounded-md border border-border/70 p-2"
                      data-testid={`epic-rail-ac-${ac.code}`}
                    >
                      <ProjectRow className="justify-between gap-2">
                        <Badge variant="outline" className="font-mono text-xs font-normal">
                          {ac.code}
                        </Badge>
                        <ProjectRow className="gap-1">
                          <Badge variant="outline" className={`px-1.5 py-0 text-xs ${coverageDotClass(Boolean(ac.coverage?.inDesign))}`}>
                            {t('projects.coverage.design')}
                          </Badge>
                          <Badge variant="outline" className={`px-1.5 py-0 text-xs ${coverageDotClass(Boolean(ac.coverage?.inTask))}`}>
                            {t('projects.coverage.ticket')}
                          </Badge>
                          <Badge variant="outline" className={`px-1.5 py-0 text-xs ${coverageDotClass(Boolean(ac.coverage?.hasTestCase))}`}>
                            {t('projects.coverage.test')}
                          </Badge>
                        </ProjectRow>
                      </ProjectRow>

                      <ProjectText className="text-xs/4 font-medium text-foreground">{ac.title}</ProjectText>
                      <ProjectText className="line-clamp-2 text-xs text-muted-foreground">{`${ac.when} → ${ac.then[0] ?? ''}`}</ProjectText>

                      {vm.isTechLead && (
                        <ProjectRow className="justify-end pt-0.5">
                          <Button variant="outline" size="sm" className="h-6 cursor-pointer px-2 text-xs" onClick={() => openMapDialog(ac)}>
                            {t('projects.mapDesignAction')}
                          </Button>
                        </ProjectRow>
                      )}
                    </ProjectStack>
                  ))}
                </ProjectStack>
              </ScrollArea>
            )}
          </ProjectStack>
        )}

        {vm.epicRailTab === 'discussion' && (
          <ScrollArea viewportClassName="max-h-[65vh]">
            <ProjectPane className="p-4">
              {commentsCount === 0 && (
                <ProjectRow className="mb-2 gap-1.5 text-muted-foreground">
                  <MessageSquare className="size-3.5" />
                  <ProjectText className="text-xs text-muted-foreground">{t('projects.epicRail.discussionHint')}</ProjectText>
                </ProjectRow>
              )}
              <IssueCommentsSection
                vm={vm}
                targetKind="epic"
                targetId={epic.id}
                members={members}
                commentsQuery={vm.epicWorkspace.comments}
              />
            </ProjectPane>
          </ScrollArea>
        )}
      </ProjectStack>

      <Dialog
        open={mapNumber !== null}
        onOpenChange={(open) => {
          if (!open) setMapNumber(null)
        }}
      >
        <DialogContent data-testid="epic-rail-map-dialog">
          <DialogHeader>
            <DialogTitle>{t('projects.mapDesignTitle', { number: mapNumber ?? 0 })}</DialogTitle>
            <DialogDescription>{t('projects.mapDesignDescription')}</DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-3">
            {mapEntries.map((entry, idx) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: breadcrumb or step list in fixed order
              <Field key={`${entry.repo}-${idx}`} orientation="horizontal" className="items-center justify-between gap-2">
                <FieldDescription className="font-mono text-xs text-foreground">
                  {`${entry.repo} · ${entry.component} (${entry.testLevel})`}
                </FieldDescription>
                <Button
                  variant="ghost"
                  size="sm"
                  className="cursor-pointer"
                  onClick={() => setMapEntries(mapEntries.filter((_, i) => i !== idx))}
                >
                  {t('common.remove')}
                </Button>
              </Field>
            ))}
            <FieldGroup className="grid grid-cols-3 gap-2">
              <Select value={mapRepo} onValueChange={setMapRepo}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['backend', 'web', 'mobile', 'qa', 'ui_ux'].map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input value={mapComponent} onChange={(event) => setMapComponent(event.target.value)} placeholder="Component / file" />
              <Select value={mapLevel} onValueChange={setMapLevel}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {['unit', 'integration', 'e2e', 'manual'].map((item) => (
                    <SelectItem key={item} value={item}>
                      {item}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FieldGroup>
            <Button
              variant="outline"
              size="sm"
              className="w-fit cursor-pointer"
              disabled={!mapComponent.trim()}
              onClick={() => {
                if (!mapComponent.trim()) return
                setMapEntries([...mapEntries, { repo: mapRepo, component: mapComponent.trim(), testLevel: mapLevel }])
                setMapComponent('')
              }}
            >
              {t('projects.addMappingEntry')}
            </Button>
            {ep.mapCriterion.error && <FieldError>{ep.mapCriterion.error.message}</FieldError>}
          </FieldGroup>
          <DialogFooter>
            <Button variant="outline" className="cursor-pointer" onClick={() => setMapNumber(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              className="cursor-pointer"
              disabled={ep.mapCriterion.isPending}
              onClick={() => {
                if (mapNumber !== null) {
                  ep.mapCriterion.mutate({ number: mapNumber, entries: mapEntries }, { onSuccess: () => setMapNumber(null) })
                }
              }}
            >
              {t('projects.saveChanges')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
