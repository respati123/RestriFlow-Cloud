import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldContent, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import type { EpicWorkspaceViewModel } from '../hooks/use-epic-workspace.viewmodel'
import type { AcceptanceCriterion, DesignMappingEntry } from '../models/portal.model'
import { EmptyView, ErrorView, RowsSkeleton } from './state.view'

function coveragePillClass(covered: boolean): string {
  return covered ? 'border-success/25 bg-success/10 text-success' : 'border-border bg-secondary text-muted-foreground'
}

export function EpicCriteriaView({ vm, isPm, isTechLead }: { vm: EpicWorkspaceViewModel; isPm: boolean; isTechLead: boolean }) {
  const { t } = useTranslation()
  const [formOpen, setFormOpen] = useState(false)
  const [editingNumber, setEditingNumber] = useState<number | null>(null)
  const [flow, setFlow] = useState('')
  const [title, setTitle] = useState('')
  const [given, setGiven] = useState('')
  const [when, setWhen] = useState('')
  const [thenText, setThenText] = useState('')

  const [strikeNumber, setStrikeNumber] = useState<number | null>(null)
  const [strikeReason, setStrikeReason] = useState('')

  const [mapNumber, setMapNumber] = useState<number | null>(null)
  const [mapRepo, setMapRepo] = useState('backend')
  const [mapComponent, setMapComponent] = useState('')
  const [mapLevel, setMapLevel] = useState('integration')
  const [mapEntries, setMapEntries] = useState<DesignMappingEntry[]>([])

  const list = vm.criteria.data?.criteria ?? []

  const openAdd = () => {
    setEditingNumber(null)
    setFlow('')
    setTitle('')
    setGiven('')
    setWhen('')
    setThenText('')
    vm.addCriterion.reset()
    vm.updateCriterion.reset()
    setFormOpen(true)
  }

  const openEdit = (ac: AcceptanceCriterion) => {
    setEditingNumber(ac.number)
    setFlow(ac.flow)
    setTitle(ac.title)
    setGiven(ac.given)
    setWhen(ac.when)
    setThenText(ac.then.join('\n'))
    vm.updateCriterion.reset()
    setFormOpen(true)
  }

  const submitForm = () => {
    const then = thenText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
    if (!title.trim() || !given.trim() || !when.trim() || !then.length) return
    const payload = { flow: flow.trim() || undefined, title: title.trim(), given: given.trim(), when: when.trim(), then }
    if (editingNumber !== null) {
      vm.updateCriterion.mutate({ number: editingNumber, payload }, { onSuccess: () => setFormOpen(false) })
    } else {
      vm.addCriterion.mutate(payload, { onSuccess: () => setFormOpen(false) })
    }
  }

  const openMap = (ac: AcceptanceCriterion) => {
    setMapNumber(ac.number)
    setMapEntries(ac.designMapping)
    setMapComponent('')
    vm.mapCriterion.reset()
  }

  return (
    <FieldContent className="gap-4" data-testid="epic-criteria-view">
      <Card className="rounded-lg shadow-none">
        <CardHeader>
          <CardTitle className="text-base">{t('projects.criteriaTitle', { count: list.length })}</CardTitle>
          <CardDescription className="text-xs">{t('projects.criteriaSubtitle')}</CardDescription>
          {isPm && (
            <CardAction>
              <Button size="sm" className="cursor-pointer" onClick={openAdd} data-testid="epic-ac-add-button">
                {t('projects.addCriterion')}
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent>
          {vm.criteria.isPending ? (
            <RowsSkeleton rows={4} />
          ) : vm.criteria.error ? (
            <ErrorView error={vm.criteria.error} retry={() => void vm.criteria.refetch()} />
          ) : list.length === 0 ? (
            <EmptyView title={t('projects.noCriteriaTitle')} description={t('projects.noCriteriaDescription')} />
          ) : (
            <FieldContent className="gap-5">
              {list.map((ac, index) => {
                const struck = ac.status === 'struck'
                return (
                  <Fragment key={ac.id}>
                    {index > 0 && <Separator />}
                    <FieldContent
                      className={`grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_340px] ${struck ? 'opacity-60' : ''}`}
                      data-testid={`epic-ac-row-${ac.code}`}
                    >
                      <FieldContent className="min-w-0 gap-2">
                        <FieldTitle className="w-full flex-wrap items-center gap-2">
                          <Badge variant="outline" className="font-mono text-xs">
                            {ac.code}
                          </Badge>
                          <CardTitle className={`min-w-0 text-sm/5 ${struck ? 'line-through' : ''}`}>{ac.title}</CardTitle>
                          {ac.flow && <FieldDescription className="text-xs">{`· ${ac.flow}`}</FieldDescription>}
                        </FieldTitle>

                        {struck && ac.struckReason && (
                          <FieldDescription className="text-xs text-destructive">{ac.struckReason}</FieldDescription>
                        )}

                        <FieldContent className="min-w-0 gap-2 rounded-md bg-muted/40 px-3.5 py-2">
                          <FieldContent className="grid grid-cols-[48px_minmax(0,1fr)] items-baseline gap-2">
                            <FieldDescription className="text-xs font-medium">Given</FieldDescription>
                            <CardTitle className="min-w-0 break-words text-xs/4 font-normal">{ac.given}</CardTitle>
                          </FieldContent>
                          <FieldContent className="grid grid-cols-[48px_minmax(0,1fr)] items-baseline gap-2">
                            <FieldDescription className="text-xs font-medium">When</FieldDescription>
                            <CardTitle className="min-w-0 break-words text-xs/4 font-normal">{ac.when}</CardTitle>
                          </FieldContent>
                          <FieldContent className="grid grid-cols-[48px_minmax(0,1fr)] items-baseline gap-2">
                            <FieldDescription className="text-xs font-medium">Then</FieldDescription>
                            <FieldContent className="min-w-0 gap-1">
                              {ac.then.map((outcome, outcomeIdx) => (
                                // biome-ignore lint/suspicious/noArrayIndexKey: criteria from one ordered list; the number repeats across sources
                                <CardTitle key={outcomeIdx} className="min-w-0 break-words text-xs/4 font-normal">
                                  {ac.then.length > 1 ? `• ${outcome}` : outcome}
                                </CardTitle>
                              ))}
                            </FieldContent>
                          </FieldContent>
                        </FieldContent>
                      </FieldContent>

                      <FieldContent className="min-w-0 justify-between gap-3 border-t border-border/60 pt-3 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-5">
                        <FieldContent className="min-w-0 gap-3">
                          <FieldContent className="flex-row flex-wrap items-center justify-between gap-2">
                            <FieldTitle className="flex-wrap gap-1.5">
                              <Badge variant="outline" className={coveragePillClass(Boolean(ac.coverage?.inDesign))}>
                                {t('projects.coverage.design')}
                              </Badge>
                              <Badge variant="outline" className={coveragePillClass(Boolean(ac.coverage?.inTask))}>
                                {t('projects.coverage.ticket')}
                              </Badge>
                              <Badge variant="outline" className={coveragePillClass(Boolean(ac.coverage?.hasTestCase))}>
                                {t('projects.coverage.test')}
                              </Badge>
                            </FieldTitle>
                          </FieldContent>

                          <FieldContent className="min-w-0 gap-1.5">
                            <FieldDescription className="text-xs font-medium">{t('projects.acMapping')}</FieldDescription>
                            {ac.designMapping.length > 0 ? (
                              <FieldContent className="min-w-0 gap-1">
                                {ac.designMapping.map((entry, idx) => (
                                  <FieldDescription
                                    // biome-ignore lint/suspicious/noArrayIndexKey: criteria from one ordered list; the number repeats across sources
                                    key={`${entry.repo}-${idx}`}
                                    className="min-w-0 break-words font-mono text-xs/4"
                                  >
                                    {`${entry.repo} · ${entry.component} (${entry.testLevel})`}
                                  </FieldDescription>
                                ))}
                              </FieldContent>
                            ) : (
                              <FieldDescription className="text-xs">—</FieldDescription>
                            )}
                          </FieldContent>

                          {ac.testCases.length > 0 && (
                            <FieldContent className="min-w-0 gap-1" data-testid={`ac-test-cases-${ac.number}`}>
                              <FieldDescription className="text-xs font-medium">{t('projects.testCasesLabel')}</FieldDescription>
                              {ac.testCases.map((testCase) => (
                                <FieldTitle key={testCase.id} className="min-w-0 gap-1.5 text-xs font-normal">
                                  <Badge
                                    variant="outline"
                                    className={
                                      testCase.kind === 'negative'
                                        ? 'border-destructive/25 bg-destructive/10 text-destructive'
                                        : testCase.kind === 'positive'
                                          ? 'border-success/25 bg-success/10 text-success'
                                          : 'border-border bg-secondary text-muted-foreground'
                                    }
                                  >
                                    {t(`projects.testCaseKind.${testCase.kind ?? 'unknown'}`)}
                                  </Badge>
                                  <FieldDescription className="min-w-0 truncate text-xs">{`${testCase.code} · ${testCase.title}`}</FieldDescription>
                                </FieldTitle>
                              ))}
                            </FieldContent>
                          )}
                        </FieldContent>

                        {(isPm || isTechLead) && !struck && (
                          <FieldTitle className="w-full flex-wrap justify-end gap-1.5 pt-1">
                            {isTechLead && (
                              <Button variant="outline" size="sm" className="h-7 cursor-pointer text-xs" onClick={() => openMap(ac)}>
                                {t('projects.mapDesignAction')}
                              </Button>
                            )}
                            {isPm && (
                              <>
                                <Button variant="ghost" size="sm" className="h-7 cursor-pointer text-xs" onClick={() => openEdit(ac)}>
                                  {t('projects.editAction')}
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 cursor-pointer text-xs text-destructive"
                                  onClick={() => {
                                    setStrikeNumber(ac.number)
                                    setStrikeReason('')
                                    vm.strikeCriterion.reset()
                                  }}
                                >
                                  {t('projects.strikeAction')}
                                </Button>
                              </>
                            )}
                          </FieldTitle>
                        )}
                      </FieldContent>
                    </FieldContent>
                  </Fragment>
                )
              })}
            </FieldContent>
          )}
        </CardContent>
      </Card>

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent data-testid="epic-ac-form-dialog">
          <DialogHeader>
            <DialogTitle>{editingNumber !== null ? t('projects.editCriterionTitle') : t('projects.addCriterionTitle')}</DialogTitle>
            <DialogDescription>{t('projects.criterionFormHint')}</DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-3">
            <Field>
              <FieldLabel>{t('projects.acFlowLabel')}</FieldLabel>
              <Input value={flow} onChange={(event) => setFlow(event.target.value)} placeholder="Sign in" />
            </Field>
            <Field>
              <FieldLabel>{t('projects.issueTitleLabel')}</FieldLabel>
              <Input value={title} onChange={(event) => setTitle(event.target.value)} data-testid="epic-ac-title-input" />
            </Field>
            <Field>
              <FieldLabel>Given</FieldLabel>
              <Textarea value={given} onChange={(event) => setGiven(event.target.value)} rows={2} data-testid="epic-ac-given-input" />
            </Field>
            <Field>
              <FieldLabel>When</FieldLabel>
              <Textarea value={when} onChange={(event) => setWhen(event.target.value)} rows={2} data-testid="epic-ac-when-input" />
            </Field>
            <Field>
              <FieldLabel>{t('projects.acThenLabel')}</FieldLabel>
              <Textarea value={thenText} onChange={(event) => setThenText(event.target.value)} rows={3} data-testid="epic-ac-then-input" />
            </Field>
            {(vm.addCriterion.error || vm.updateCriterion.error) && (
              <FieldError>{(vm.addCriterion.error ?? vm.updateCriterion.error)?.message}</FieldError>
            )}
          </FieldGroup>
          <DialogFooter>
            <Button variant="outline" className="cursor-pointer" onClick={() => setFormOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              className="cursor-pointer"
              disabled={vm.addCriterion.isPending || vm.updateCriterion.isPending}
              onClick={submitForm}
              data-testid="epic-ac-submit-button"
            >
              {t('projects.saveChanges')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={strikeNumber !== null}
        onOpenChange={(open) => {
          if (!open) setStrikeNumber(null)
        }}
      >
        <DialogContent data-testid="epic-ac-strike-dialog">
          <DialogHeader>
            <DialogTitle>{t('projects.strikeTitle', { number: strikeNumber ?? 0 })}</DialogTitle>
            <DialogDescription>{t('projects.strikeDescription')}</DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-3">
            <Field>
              <FieldLabel>{t('projects.reasonLabel')}</FieldLabel>
              <Input value={strikeReason} onChange={(event) => setStrikeReason(event.target.value)} />
            </Field>
            {vm.strikeCriterion.error && <FieldError>{vm.strikeCriterion.error.message}</FieldError>}
          </FieldGroup>
          <DialogFooter>
            <Button variant="outline" className="cursor-pointer" onClick={() => setStrikeNumber(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              className="cursor-pointer"
              disabled={!strikeReason.trim() || vm.strikeCriterion.isPending}
              onClick={() => {
                if (strikeNumber !== null) {
                  vm.strikeCriterion.mutate(
                    { number: strikeNumber, reason: strikeReason.trim() },
                    { onSuccess: () => setStrikeNumber(null) },
                  )
                }
              }}
            >
              {t('projects.strikeAction')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={mapNumber !== null}
        onOpenChange={(open) => {
          if (!open) setMapNumber(null)
        }}
      >
        <DialogContent data-testid="epic-ac-map-dialog">
          <DialogHeader>
            <DialogTitle>{t('projects.mapDesignTitle', { number: mapNumber ?? 0 })}</DialogTitle>
            <DialogDescription>{t('projects.mapDesignDescription')}</DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-3">
            {mapEntries.map((entry, idx) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: criteria from one ordered list; the number repeats across sources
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
            {vm.mapCriterion.error && <FieldError>{vm.mapCriterion.error.message}</FieldError>}
          </FieldGroup>
          <DialogFooter>
            <Button variant="outline" className="cursor-pointer" onClick={() => setMapNumber(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              className="cursor-pointer"
              disabled={vm.mapCriterion.isPending}
              onClick={() => {
                if (mapNumber !== null) {
                  vm.mapCriterion.mutate({ number: mapNumber, entries: mapEntries }, { onSuccess: () => setMapNumber(null) })
                }
              }}
            >
              {t('projects.saveChanges')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </FieldContent>
  )
}
