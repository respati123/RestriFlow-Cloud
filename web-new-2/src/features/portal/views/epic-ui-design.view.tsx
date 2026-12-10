import { Check, ExternalLink, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardTitle } from '@/components/ui/card'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Textarea } from '@/components/ui/textarea'
import type { EpicWorkspaceViewModel } from '../hooks/use-epic-workspace.viewmodel'
import { gateStateForDocument } from '../utils/epic-workflow.utils'
import { docBadgeClass } from './epic-documents.view'
import { ErrorView, RowsSkeleton } from './state.view'

export function EpicUiDesignView({ vm, isPm, isUiUx }: { vm: EpicWorkspaceViewModel; isPm: boolean; isUiUx: boolean }) {
  const { t } = useTranslation()
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [note, setNote] = useState('')

  if (vm.uiDesigns.isLoading) return <RowsSkeleton />
  if (vm.uiDesigns.error) return <ErrorView error={vm.uiDesigns.error} retry={() => vm.uiDesigns.refetch()} />

  const data = vm.uiDesigns.data
  const designs = data?.designs ?? []
  const specApproved = gateStateForDocument('spec', vm.documents.data) === 'approved'
  const status = data?.stale ? 'stale' : data?.approvedAt ? 'approved' : designs.length > 0 ? 'draft' : 'empty'
  const validUrl = /^https?:\/\/\S+$/.test(url.trim())

  const attach = () =>
    vm.attachUiDesign.mutate(
      { title: title.trim(), url: url.trim(), note: note.trim() || undefined },
      {
        onSuccess: () => {
          setTitle('')
          setUrl('')
          setNote('')
        },
      },
    )

  return (
    <ProjectStack className="gap-4" data-testid="epic-ui-design">
      <ProjectRow className="flex-wrap items-center justify-between gap-2">
        <ProjectRow className="gap-2">
          <ProjectText className="text-sm font-medium text-foreground">{t('projects.uiDesign.title')}</ProjectText>
          <Badge variant="outline" className={docBadgeClass(status === 'empty' ? 'blocked' : status, status === 'stale')}>
            {t(`projects.docStatus.${status}`)}
          </Badge>
        </ProjectRow>
        {isPm && designs.length > 0 && (!data?.approvedAt || data.stale) && (
          <Button
            size="sm"
            className="h-8 cursor-pointer gap-1.5 text-xs"
            disabled={vm.approveUiDesign.isPending}
            onClick={() => vm.approveUiDesign.mutate()}
            data-testid="epic-ui-design-approve"
          >
            <Check className="size-3.5" />
            {t('projects.uiDesign.approve')}
          </Button>
        )}
      </ProjectRow>
      <ProjectText className="text-xs text-muted-foreground">{t('projects.uiDesign.hint')}</ProjectText>
      {vm.approveUiDesign.error && <FieldError>{vm.approveUiDesign.error.message}</FieldError>}

      {designs.length === 0 ? (
        <ProjectText className="text-xs text-muted-foreground">{t('projects.uiDesign.empty')}</ProjectText>
      ) : (
        <FieldGroup className="gap-2">
          {designs.map((design) => (
            <Card key={design.id} className="gap-1 rounded-lg p-3 shadow-none">
              <CardContent className="flex items-center justify-between gap-2 px-0">
                <CardTitle className="min-w-0 truncate text-sm">{design.title}</CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 cursor-pointer gap-1 text-xs"
                  onClick={() => window.open(design.url, '_blank', 'noopener,noreferrer')}
                  aria-label={t('projects.uiDesign.open', { title: design.title })}
                >
                  <ExternalLink className="size-3.5" />
                  {t('projects.uiDesign.openShort')}
                </Button>
              </CardContent>
              <CardDescription className="text-xs">
                {design.note ? `${design.note} · ` : ''}
                {design.viaKey ? `${design.createdBy} (${design.viaKey})` : design.createdBy}
              </CardDescription>
            </Card>
          ))}
        </FieldGroup>
      )}

      {(isPm || isUiUx) &&
        (specApproved ? (
          <FieldGroup className="gap-3 rounded-lg border border-border p-3" data-testid="epic-ui-design-attach">
            <Field>
              <FieldLabel htmlFor="ui-design-title">{t('projects.uiDesign.fieldTitle')}</FieldLabel>
              <Input id="ui-design-title" value={title} maxLength={180} onChange={(event) => setTitle(event.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="ui-design-url">{t('projects.uiDesign.fieldUrl')}</FieldLabel>
              <Input id="ui-design-url" value={url} placeholder="https://" onChange={(event) => setUrl(event.target.value)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="ui-design-note">{t('projects.uiDesign.fieldNote')}</FieldLabel>
              <Textarea id="ui-design-note" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
            </Field>
            {vm.attachUiDesign.error && <FieldError>{vm.attachUiDesign.error.message}</FieldError>}
            <ProjectRow className="justify-end">
              <Button
                size="sm"
                variant="outline"
                className="h-8 cursor-pointer gap-1.5 text-xs"
                disabled={!title.trim() || !validUrl || vm.attachUiDesign.isPending}
                onClick={attach}
              >
                <Plus className="size-3.5" />
                {t('projects.uiDesign.attach')}
              </Button>
            </ProjectRow>
          </FieldGroup>
        ) : (
          <ProjectText className="text-xs text-muted-foreground">{t('projects.uiDesign.waitingSpec')}</ProjectText>
        ))}
    </ProjectStack>
  )
}
