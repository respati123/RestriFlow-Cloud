import { Check, Pencil, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MarkdownPreview } from '@/components/ui/markdown-preview'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import type { EpicWorkspaceViewModel } from '../hooks/use-epic-workspace.viewmodel'
import {
  EPIC_DOCUMENT_OWNER,
  EPIC_DOCUMENT_SECTIONS,
  type EpicDocument,
  type EpicDocumentKind,
  type EpicDocuments,
  type EpicTicket,
  SPEC_MAX_LENGTH,
} from '../models/portal.model'
import { type EpicPipelineStage, isPopulatedSection } from '../utils/epic-workflow.utils'
import { ErrorView, RowsSkeleton } from './state.view'

export function docBadgeClass(status: string, stale: boolean): string {
  if (stale) return 'border-destructive/25 bg-destructive/10 text-destructive'
  if (status === 'approved') return 'border-success/25 bg-success/10 text-success'
  if (status === 'draft') return 'border-warning/25 bg-warning/10 text-warning'
  return 'border-border bg-secondary text-muted-foreground'
}

function ticketsBadgeClass(total: number, startable: number): string {
  if (total === 0) return 'border-border bg-secondary text-muted-foreground'
  if (startable === total) return 'border-success/25 bg-success/10 text-success'
  if (startable > 0) return 'border-warning/25 bg-warning/10 text-warning'
  return 'border-destructive/25 bg-destructive/10 text-destructive'
}

export function EpicPipelineStrip({
  data,
  activeStage,
  criteriaCount,
  tickets,
  onSelectStage,
}: {
  data: EpicDocuments | undefined
  activeStage: EpicPipelineStage
  criteriaCount: number
  tickets: EpicTicket[]
  onSelectStage: (stage: EpicPipelineStage) => void
}) {
  const { t } = useTranslation()
  const docs = data?.documents ?? []
  const startableCount = tickets.filter((item) => item.readiness.startable).length

  const docSteps: Array<{ stage: 'spec' | 'design' | 'contract'; number: number; title: string }> = [
    { stage: 'spec', number: 1, title: t('projects.pipeline.specStep') },
    { stage: 'design', number: 2, title: t('projects.pipeline.designStep') },
    { stage: 'contract', number: 3, title: t('projects.pipeline.contractStep') },
  ]

  return (
    <FieldGroup className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" data-testid="epic-pipeline-strip">
      {docSteps.map((step) => {
        const doc = docs.find((item) => item.kind === step.stage)
        const blocked = data?.blocked[step.stage] ?? null
        const selected = activeStage === step.stage
        const statusLabel = doc
          ? doc.stale
            ? t('projects.docStatus.stale')
            : t(`projects.docStatus.${doc.status}`)
          : blocked
            ? t('projects.docStatus.blocked')
            : t('projects.docStatus.empty')

        return (
          <Card
            key={step.stage}
            className={`cursor-pointer gap-1 rounded-lg p-3 shadow-none transition-colors duration-150 ${
              selected ? 'border-primary bg-selected' : 'hover:bg-accent'
            }`}
            onClick={() => onSelectStage(step.stage)}
            data-testid={`epic-pipeline-step-${step.stage}`}
          >
            <CardContent className="flex items-center justify-between gap-2 px-0">
              <CardTitle className={`text-sm ${selected ? 'text-selected-foreground' : ''}`}>{`${step.number}. ${step.title}`}</CardTitle>
              <Badge variant="outline" className={docBadgeClass(doc?.status ?? 'blocked', Boolean(doc?.stale))}>
                {statusLabel}
              </Badge>
            </CardContent>
            <CardDescription className="text-xs">
              {t(`projects.docOwner.${EPIC_DOCUMENT_OWNER[step.stage]}`)}
              {doc ? ` · v${doc.version}` : blocked ? ` · ${t('projects.waitingUpstream')}` : ''}
              {step.stage === 'spec' ? ` · ${t('projects.pipeline.criteriaCount', { count: criteriaCount })}` : ''}
            </CardDescription>
          </Card>
        )
      })}

      <Card
        className={`cursor-pointer gap-1 rounded-lg p-3 shadow-none transition-colors duration-150 ${
          activeStage === 'tickets' ? 'border-primary bg-selected' : 'hover:bg-accent'
        }`}
        onClick={() => onSelectStage('tickets')}
        data-testid="epic-pipeline-step-tickets"
      >
        <CardContent className="flex items-center justify-between gap-2 px-0">
          <CardTitle className={`text-sm ${activeStage === 'tickets' ? 'text-selected-foreground' : ''}`}>
            {`4. ${t('projects.pipeline.ticketsStep')}`}
          </CardTitle>
          <Badge variant="outline" className={ticketsBadgeClass(tickets.length, startableCount)}>
            {tickets.length > 0
              ? t('projects.pipeline.ticketsReadyCount', { ready: startableCount, total: tickets.length })
              : t('projects.pipeline.ticketsNone')}
          </Badge>
        </CardContent>
        <CardDescription className="text-xs">{t('projects.pipeline.teamOwner')}</CardDescription>
      </Card>
    </FieldGroup>
  )
}

// A line break in the text stays a line break, so rules written one per line do not run together.
function SpecPreview({ text }: { text: string }) {
  const { t } = useTranslation()
  return (
    <ProjectStack className="max-w-3xl" data-testid="epic-spec-preview">
      <MarkdownPreview
        text={text}
        className="whitespace-pre-line break-words"
        copyLabel={t('common.copy')}
        copiedLabel={t('common.copied')}
      />
    </ProjectStack>
  )
}

function SpecEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  return (
    <Tabs defaultValue="write" className="max-w-3xl">
      <TabsList className="h-8">
        <TabsTrigger value="write" className="cursor-pointer px-2.5 text-xs" data-testid="epic-spec-write-tab">
          {t('projects.docEditor.write')}
        </TabsTrigger>
        <TabsTrigger value="preview" className="cursor-pointer px-2.5 text-xs" data-testid="epic-spec-preview-tab">
          {t('projects.docEditor.preview')}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="write">
        <Field>
          <Textarea
            value={value}
            onChange={(event) => onChange(event.target.value)}
            maxLength={SPEC_MAX_LENGTH}
            className="min-h-96 font-mono"
            aria-label={t('projects.docKind.spec')}
            aria-describedby="epic-spec-hint"
            data-testid="epic-doc-section-body"
          />
          <FieldDescription id="epic-spec-hint">{t('projects.docEditor.specHint')}</FieldDescription>
        </Field>
      </TabsContent>
      <TabsContent value="preview" className="min-h-96">
        {value.trim() ? (
          <SpecPreview text={value} />
        ) : (
          <ProjectText className="text-sm text-muted-foreground">{t('projects.docEditor.allSectionsEmpty')}</ProjectText>
        )}
      </TabsContent>
    </Tabs>
  )
}

export function EpicDocumentsView({
  vm,
  activeKind,
  canAuthor,
}: {
  vm: EpicWorkspaceViewModel
  activeKind: EpicDocumentKind
  canAuthor: boolean
}) {
  const { t } = useTranslation()
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [sections, setSections] = useState<Record<string, string>>({})
  const [visibleKeys, setVisibleKeys] = useState<string[]>([])
  const [addSectionPicker, setAddSectionPicker] = useState('')

  const data = vm.documents.data
  const doc: EpicDocument | undefined = data?.documents.find((item) => item.kind === activeKind)
  const blocked = data?.blocked[activeKind] ?? null
  const sectionKeys = EPIC_DOCUMENT_SECTIONS[activeKind]
  const isSpec = activeKind === 'spec'
  const currentDocKey = `${activeKind}:${doc?.id ?? 'new'}`
  const editing = editingKey === currentDocKey

  // The header and its actions depend on the document, so this region waits as a whole; the pipeline above stays.
  if (vm.documents.isPending) return <RowsSkeleton rows={5} />
  if (vm.documents.error) {
    return <ErrorView error={vm.documents.error} retry={() => void vm.documents.refetch()} />
  }

  const populatedKeys = doc ? sectionKeys.filter((key) => isPopulatedSection(doc.sections[key])) : []
  const emptyKeys = doc ? sectionKeys.filter((key) => !isPopulatedSection(doc.sections[key])) : []

  const statusLabel = doc
    ? doc.stale
      ? t('projects.docStatus.stale')
      : t(`projects.docStatus.${doc.status}`)
    : blocked
      ? t('projects.docStatus.blocked')
      : t('projects.docStatus.empty')

  const openInlineEditor = (focusSectionKey?: string) => {
    setTitle(doc?.title ?? t(`projects.docKind.${activeKind}`))
    const initial: Record<string, string> = {}
    for (const key of sectionKeys) {
      const current = doc?.sections[key]
      initial[key] = isPopulatedSection(current) ? String(current) : ''
    }
    const baseVisible = sectionKeys.filter((key) => isPopulatedSection(doc?.sections[key]))
    const nextVisible = baseVisible.length > 0 ? [...baseVisible] : [sectionKeys[0]]
    if (focusSectionKey && !nextVisible.includes(focusSectionKey)) {
      nextVisible.push(focusSectionKey)
    }
    setSections(initial)
    setVisibleKeys(nextVisible)
    setAddSectionPicker('')
    vm.createDocument.reset()
    vm.reviseDocument.reset()
    setEditingKey(currentDocKey)
  }

  const cancelEdit = () => {
    setEditingKey(null)
    vm.createDocument.reset()
    vm.reviseDocument.reset()
  }

  const saveDocument = () => {
    const payloadSections: Record<string, string> = {}
    for (const key of sectionKeys) {
      const val = (sections[key] ?? '').trim()
      payloadSections[key] = visibleKeys.includes(key) && val ? val : 'None'
    }
    if (doc) {
      vm.reviseDocument.mutate(
        { documentId: doc.id, expectedVersion: doc.version, title: title.trim() || undefined, sections: payloadSections },
        { onSuccess: () => setEditingKey(null) },
      )
    } else {
      vm.createDocument.mutate(
        { kind: activeKind, title: title.trim() || undefined, sections: payloadSections },
        { onSuccess: () => setEditingKey(null) },
      )
    }
  }

  const hiddenEditKeys = sectionKeys.filter((key) => !visibleKeys.includes(key))
  const saving = vm.createDocument.isPending || vm.reviseDocument.isPending
  const cannotSave = saving || (isSpec && !isPopulatedSection(sections.body))
  const editorError = vm.createDocument.error ?? vm.reviseDocument.error

  return (
    <ProjectStack className="overflow-hidden rounded-lg border border-border bg-card" data-testid="epic-documents-view">
      <ProjectRow className="flex-wrap justify-between gap-3 border-b border-border/70 px-6 py-4">
        <ProjectStack className="min-w-0 flex-1 gap-1">
          <ProjectRow className="flex-wrap gap-2">
            <ProjectText className="text-base font-medium text-foreground">{doc?.title ?? t(`projects.docKind.${activeKind}`)}</ProjectText>
            <Badge variant="outline" className={docBadgeClass(doc?.status ?? (blocked ? 'blocked' : 'empty'), Boolean(doc?.stale))}>
              {statusLabel}
            </Badge>
          </ProjectRow>
          <ProjectText className="text-xs text-muted-foreground">
            {t(`projects.docOwner.${EPIC_DOCUMENT_OWNER[activeKind]}`)}
            {doc ? ` · v${doc.version}` : ''}
            {blocked ? ` · ${t('projects.waitingUpstream')}` : ''}
          </ProjectText>
        </ProjectStack>

        {canAuthor && !editing && (
          <ProjectRow className="shrink-0 flex-wrap gap-2">
            {!doc && !blocked && (
              <Button className="cursor-pointer gap-1.5" size="sm" onClick={() => openInlineEditor()} data-testid="epic-doc-draft-button">
                <Plus className="size-3.5" />
                <ProjectText className="text-xs text-primary-foreground">{t('projects.draftDocument')}</ProjectText>
              </Button>
            )}
            {doc && (
              <Button
                variant="outline"
                size="sm"
                className="cursor-pointer gap-1.5"
                onClick={() => openInlineEditor()}
                data-testid="epic-doc-edit-button"
              >
                <Pencil className="size-3.5" />
                <ProjectText className="text-xs">
                  {doc.status === 'approved' ? t('projects.reviseDocument') : t('projects.editDraft')}
                </ProjectText>
              </Button>
            )}
            {doc && doc.status === 'draft' && !blocked && (
              <Button
                size="sm"
                className="cursor-pointer gap-1.5"
                disabled={vm.approveDocument.isPending}
                onClick={() => vm.approveDocument.mutate(doc.id)}
                data-testid="epic-doc-approve-button"
              >
                <Check className="size-3.5" />
                <ProjectText className="text-xs text-primary-foreground">
                  {vm.approveDocument.isPending
                    ? t('common.saving')
                    : t(activeKind === 'design' ? 'projects.approveDocument' : 'projects.publishAction')}
                </ProjectText>
              </Button>
            )}
            {doc && doc.status === 'draft' && (
              <Button
                variant="ghost"
                size="sm"
                className="cursor-pointer text-destructive"
                disabled={vm.discardDocument.isPending}
                onClick={() => vm.discardDocument.mutate(doc.id)}
                data-testid="epic-doc-discard-button"
              >
                {t('projects.discardDraft')}
              </Button>
            )}
          </ProjectRow>
        )}

        {editing && (
          <ProjectRow className="shrink-0 gap-2">
            <Button variant="outline" size="sm" className="cursor-pointer" onClick={cancelEdit}>
              {t('common.cancel')}
            </Button>
            <Button size="sm" className="cursor-pointer" disabled={cannotSave} onClick={saveDocument} data-testid="epic-doc-save-button">
              {saving ? t('common.saving') : t('projects.saveChanges')}
            </Button>
          </ProjectRow>
        )}
      </ProjectRow>

      {editing ? (
        <ProjectStack className="gap-5 px-6 py-5" data-testid="epic-doc-inline-editor">
          {doc?.status === 'approved' && (
            <Alert>
              <AlertTitle>{t('projects.docEditor.reviseApprovedTitle')}</AlertTitle>
              <AlertDescription>
                {t(`projects.docEditor.${activeKind === 'contract' ? 'reviseContractWarning' : 'reviseApprovedWarning'}`)}
              </AlertDescription>
            </Alert>
          )}

          <Field>
            <FieldLabel className="text-xs">{t('projects.issueTitleLabel')}</FieldLabel>
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="max-w-xl"
              data-testid="epic-doc-title-input"
            />
          </Field>

          {isSpec ? (
            <SpecEditor value={sections.body ?? ''} onChange={(body) => setSections({ body })} />
          ) : (
            <ProjectStack className="max-w-3xl gap-4">
              {visibleKeys.map((key) => (
                <Field key={key}>
                  <ProjectRow className="justify-between gap-2">
                    <FieldLabel className="text-xs text-muted-foreground">{t(`projects.docSection.${key}`)}</FieldLabel>
                    {visibleKeys.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 cursor-pointer gap-1 px-1.5 text-xs text-muted-foreground"
                        onClick={() => {
                          setSections((prev) => ({ ...prev, [key]: '' }))
                          setVisibleKeys((prev) => prev.filter((item) => item !== key))
                        }}
                      >
                        <X className="size-3" />
                        <ProjectText className="text-xs">{t('common.remove')}</ProjectText>
                      </Button>
                    )}
                  </ProjectRow>
                  <Textarea
                    value={sections[key] ?? ''}
                    onChange={(event) => setSections({ ...sections, [key]: event.target.value })}
                    rows={3}
                    className="text-sm/6"
                    data-testid={`epic-doc-section-${key}`}
                  />
                </Field>
              ))}
            </ProjectStack>
          )}

          {hiddenEditKeys.length > 0 && (
            <ProjectRow className="flex-wrap gap-2 pt-1">
              <Select
                value={addSectionPicker}
                onValueChange={(key) => {
                  if (!visibleKeys.includes(key)) {
                    setVisibleKeys((prev) => [...prev, key])
                  }
                  setAddSectionPicker('')
                }}
              >
                <SelectTrigger className="h-8 w-64 text-xs" data-testid="epic-doc-add-section">
                  <SelectValue placeholder={t('projects.docEditor.addSectionPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {hiddenEditKeys.map((key) => (
                    <SelectItem key={key} value={key}>
                      {t(`projects.docSection.${key}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </ProjectRow>
          )}

          {editorError && <FieldError>{editorError.message}</FieldError>}

          <ProjectRow className="justify-end gap-2 border-t border-border/60 pt-4">
            <Button variant="outline" size="sm" className="cursor-pointer" onClick={cancelEdit}>
              {t('common.cancel')}
            </Button>
            <Button size="sm" className="cursor-pointer" disabled={cannotSave} onClick={saveDocument}>
              {saving ? t('common.saving') : t('projects.saveChanges')}
            </Button>
          </ProjectRow>
        </ProjectStack>
      ) : (
        <ProjectStack className="gap-5 px-6 py-5">
          {!doc ? (
            <ProjectStack className="items-start gap-3 py-4">
              <ProjectText className="text-sm text-muted-foreground">
                {blocked ? t('projects.docBlockedHint') : t('projects.docEmptyHint')}
              </ProjectText>
              {canAuthor && !blocked && (
                <Button size="sm" className="cursor-pointer gap-1.5" onClick={() => openInlineEditor()}>
                  <Plus className="size-3.5" />
                  <ProjectText className="text-xs text-primary-foreground">{t('projects.draftDocument')}</ProjectText>
                </Button>
              )}
            </ProjectStack>
          ) : (
            <>
              {populatedKeys.length > 1 && (
                <ProjectRow className="flex-wrap gap-1.5 border-b border-border/60 pb-4">
                  <ProjectText className="mr-1 text-xs font-medium text-muted-foreground">
                    {t('projects.docEditor.outlineLabel')}
                  </ProjectText>
                  {populatedKeys.map((key) => (
                    <Button
                      key={key}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-6 cursor-pointer px-2 text-xs font-normal text-muted-foreground"
                      onClick={() => {
                        document.getElementById(`epic-doc-anchor-${key}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                      }}
                    >
                      {t(`projects.docSection.${key}`)}
                    </Button>
                  ))}
                </ProjectRow>
              )}

              {populatedKeys.length === 0 ? (
                <ProjectText className="py-4 text-sm text-muted-foreground">{t('projects.docEditor.allSectionsEmpty')}</ProjectText>
              ) : isSpec ? (
                <SpecPreview text={doc.sections.body} />
              ) : (
                <ProjectStack className="max-w-3xl gap-5">
                  {populatedKeys.map((key, idx) => (
                    <ProjectStack key={key} id={`epic-doc-anchor-${key}`} className="gap-1.5">
                      {idx > 0 && <Separator className="mb-3" />}
                      <ProjectText className="text-xs font-medium text-muted-foreground">{t(`projects.docSection.${key}`)}</ProjectText>
                      <ProjectText className="whitespace-pre-wrap break-words text-sm/6 text-foreground">{doc.sections[key]}</ProjectText>
                    </ProjectStack>
                  ))}
                </ProjectStack>
              )}

              {!isSpec && emptyKeys.length > 0 && (
                <ProjectRow className="flex-wrap justify-between gap-2 border-t border-border/60 pt-3">
                  <ProjectText className="text-xs text-muted-foreground">
                    {t('projects.docEditor.emptySectionsHidden', { count: emptyKeys.length })}
                  </ProjectText>
                  {canAuthor && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 cursor-pointer gap-1 text-xs text-muted-foreground"
                      onClick={() => openInlineEditor(emptyKeys[0])}
                    >
                      <Plus className="size-3.5" />
                      <ProjectText className="text-xs">{t('projects.docEditor.addEmptySection')}</ProjectText>
                    </Button>
                  )}
                </ProjectRow>
              )}
            </>
          )}

          {(vm.approveDocument.error || vm.discardDocument.error) && (
            <FieldError>{(vm.approveDocument.error ?? vm.discardDocument.error)?.message}</FieldError>
          )}
        </ProjectStack>
      )}
    </ProjectStack>
  )
}
