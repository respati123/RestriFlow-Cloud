import { Check, Pencil, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { MarkdownField, MarkdownReader } from '@/components/ui/markdown-field'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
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

function SpecEditor({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation()
  const tooLong = value.length > SPEC_MAX_LENGTH
  const tool = (key: string) => t(`projects.richText.${key}`)
  return (
    <Field className="max-w-3xl" data-invalid={tooLong}>
      <MarkdownField
        value={value}
        onChange={onChange}
        fallback={<RowsSkeleton rows={8} />}
        labels={{
          text: t('projects.docKind.spec'),
          placeholder: t('projects.docEditor.specPlaceholder'),
          toolbar: tool('toolbar'),
          heading: tool('heading'),
          subheading: tool('subheading'),
          bold: tool('bold'),
          italic: tool('italic'),
          code: tool('code'),
          bulletList: tool('bulletList'),
          orderedList: tool('orderedList'),
          taskList: tool('taskList'),
          codeBlock: tool('codeBlock'),
          link: tool('link'),
          image: tool('image'),
          table: tool('table'),
          addRow: tool('addRow'),
          addColumn: tool('addColumn'),
          deleteRow: tool('deleteRow'),
          deleteColumn: tool('deleteColumn'),
          deleteTable: tool('deleteTable'),
          undo: tool('undo'),
          redo: tool('redo'),
          url: tool('url'),
          urlInvalid: tool('urlInvalid'),
          alt: tool('alt'),
          apply: tool('apply'),
          remove: t('common.remove'),
        }}
        describedBy={tooLong ? 'epic-spec-error' : 'epic-spec-hint'}
        data-testid="epic-doc-section-body"
      />
      {tooLong ? (
        <FieldError id="epic-spec-error">{t('projects.docEditor.specTooLong', { max: SPEC_MAX_LENGTH.toLocaleString() })}</FieldError>
      ) : (
        <FieldDescription id="epic-spec-hint">{t('projects.docEditor.specHint')}</FieldDescription>
      )}
    </Field>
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
  const unsaved = isSpec ? vm.unsavedSpec : null
  // The PM writes in a spec draft right away. A published spec opens for writing with Revise only.
  const editing = editingKey === currentDocKey || (isSpec && canAuthor && (Boolean(unsaved) || !doc || doc.status === 'draft'))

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
    if (isSpec) vm.setUnsavedSpec(() => null)
    vm.createDocument.reset()
    vm.reviseDocument.reset()
  }

  const specTitle = doc?.title ?? t('projects.docKind.spec')
  const specBody = isPopulatedSection(doc?.sections.body) ? String(doc?.sections.body) : ''
  const editSpec = (patch: { title?: string; body?: string }) =>
    vm.setUnsavedSpec((current) => {
      const next = { ...(current ?? { base: doc, title: specTitle, body: specBody }), ...patch }
      return next.title === specTitle && next.body === specBody ? null : next
    })

  const saveSpec = () => {
    if (!unsaved) return
    const { base, title: newTitle, body } = unsaved
    const payload = { title: newTitle.trim() || undefined, sections: { body: body.trim() } }
    // What was typed while the save ran is still unsaved, on top of the version just saved.
    const onSuccess = (saved: EpicDocument) => {
      setEditingKey(null)
      vm.setUnsavedSpec((current) =>
        current && (current.title !== newTitle || current.body !== body) ? { ...current, base: saved } : null,
      )
    }
    // A refused save often means a newer version exists, so the page shows it.
    const onError = () => void vm.documents.refetch()
    if (base) vm.reviseDocument.mutate({ documentId: base.id, expectedVersion: base.version, ...payload }, { onSuccess, onError })
    else vm.createDocument.mutate({ kind: 'spec', ...payload }, { onSuccess, onError })
  }

  const saveDocument = () => {
    if (isSpec) {
      saveSpec()
      return
    }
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
  const cannotSave = saving || (isSpec && (!unsaved || !isPopulatedSection(unsaved.body) || unsaved.body.length > SPEC_MAX_LENGTH))
  const canCancel = !isSpec || Boolean(unsaved) || doc?.status === 'approved'
  const outdated = Boolean(unsaved && doc && unsaved.base?.version !== doc.version && !saving)
  const editorError = vm.createDocument.error ?? vm.reviseDocument.error

  return (
    <ProjectStack className="overflow-clip rounded-lg border border-border bg-card" data-testid="epic-documents-view">
      <ProjectRow className="flex-wrap justify-between gap-3 border-b border-border/70 px-6 py-4">
        <ProjectStack className="min-w-40 flex-1 gap-1">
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

        {canAuthor && (!editing || (isSpec && doc?.status === 'draft' && !unsaved)) && (
          <ProjectRow className="shrink-0 flex-wrap gap-2">
            {!doc && !blocked && (
              <Button className="cursor-pointer gap-1.5" size="sm" onClick={() => openInlineEditor()} data-testid="epic-doc-draft-button">
                <Plus className="size-3.5" />
                <ProjectText className="text-xs text-primary-foreground">{t('projects.draftDocument')}</ProjectText>
              </Button>
            )}
            {doc && !editing && (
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
            {canCancel && (
              <Button variant="outline" size="sm" className="cursor-pointer" onClick={cancelEdit} data-testid="epic-doc-cancel-button">
                {t(isSpec && unsaved ? 'projects.docEditor.dropChanges' : 'common.cancel')}
              </Button>
            )}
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

          {outdated && (
            <Alert variant="destructive" data-testid="epic-spec-outdated">
              <AlertTitle>{t('projects.docEditor.outdatedTitle')}</AlertTitle>
              <AlertDescription>{t('projects.docEditor.outdatedHint', { version: doc?.version })}</AlertDescription>
            </Alert>
          )}

          <Field>
            <FieldLabel htmlFor="epic-doc-title" className="text-xs">
              {t('projects.issueTitleLabel')}
            </FieldLabel>
            <Input
              id="epic-doc-title"
              value={isSpec ? (unsaved?.title ?? specTitle) : title}
              onChange={(event) => (isSpec ? editSpec({ title: event.target.value }) : setTitle(event.target.value))}
              className="max-w-xl"
              data-testid="epic-doc-title-input"
            />
          </Field>

          {isSpec ? (
            <SpecEditor value={unsaved?.body ?? specBody} onChange={(body) => editSpec({ body })} />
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

          {!isSpec && hiddenEditKeys.length > 0 && (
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
            {canCancel && (
              <Button variant="outline" size="sm" className="cursor-pointer" onClick={cancelEdit}>
                {t(isSpec && unsaved ? 'projects.docEditor.dropChanges' : 'common.cancel')}
              </Button>
            )}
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
                <ProjectStack className="max-w-3xl">
                  <MarkdownReader value={doc.sections.body} fallback={<RowsSkeleton rows={8} />} data-testid="epic-spec-preview" />
                </ProjectStack>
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
