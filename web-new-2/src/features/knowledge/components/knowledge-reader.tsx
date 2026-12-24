import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FieldDescription, FieldError } from '@/components/ui/field'
import { MarkdownPreview } from '@/components/ui/markdown-preview'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Skeleton } from '@/components/ui/skeleton'
import { canWritePage, type KnowledgePage, type KnowledgeRights } from '../knowledge.model'
import { useDeleteKnowledge, useKnowledgeHistory, useKnowledgePage } from '../knowledge.queries'

export function KnowledgeReader({
  workspaceId,
  slug,
  rights,
  onEdit,
  onDeleted,
}: {
  workspaceId: string
  slug: string
  rights: KnowledgeRights
  onEdit: (page: KnowledgePage) => void
  onDeleted: () => void
}) {
  const { t, i18n } = useTranslation()
  // undefined is the current version.
  const [version, setVersion] = useState<number>()
  const [showHistory, setShowHistory] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const current = useKnowledgePage(workspaceId, slug)
  const shown = useKnowledgePage(workspaceId, slug, version)
  const history = useKnowledgeHistory(workspaceId, slug, showHistory)
  const remove = useDeleteKnowledge(workspaceId)
  const date = (value: string) => new Date(value).toLocaleDateString(i18n.language, { day: 'numeric', month: 'short', year: 'numeric' })

  if (shown.error) return <FieldError role="alert">{shown.error.message}</FieldError>
  const page = shown.data
  if (!page) return <Skeleton className="h-64 w-full" />
  const writable = current.data !== undefined && canWritePage(rights, current.data)

  return (
    <ProjectStack className="gap-4">
      <ProjectRow className="flex-wrap items-start justify-between gap-3">
        <ProjectStack className="min-w-0 gap-1">
          <ProjectText role="heading" aria-level={2} className="text-lg/7 font-medium break-words">
            {page.title}
          </ProjectText>
          <FieldDescription className="text-xs/4">
            {[
              t(`knowledge.categories.${page.category}`),
              page.area && t(`knowledge.areas.${page.area}`),
              t('knowledge.versionBy', { version: page.version, who: page.updatedBy, date: date(page.updatedAt) }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </FieldDescription>
        </ProjectStack>
        <ProjectRow className="flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            aria-expanded={showHistory}
            onClick={() => setShowHistory(!showHistory)}
            data-testid="knowledge-history"
          >
            {t('knowledge.history')}
          </Button>
          {writable && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => current.data && onEdit(current.data)}
                data-testid="knowledge-edit"
              >
                {t('knowledge.edit')}
              </Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(true)} data-testid="knowledge-delete">
                {t('knowledge.delete')}
              </Button>
            </>
          )}
        </ProjectRow>
      </ProjectRow>
      {showHistory && (
        <ProjectStack className="gap-1 border-y border-border py-2" data-testid="knowledge-versions">
          {history.isPending && <Skeleton className="h-8 w-full" />}
          {history.error && <FieldError role="alert">{history.error.message}</FieldError>}
          {history.data?.map((entry) => {
            const isShown = entry.version === page.version
            return (
              <Button
                key={entry.version}
                type="button"
                size="sm"
                variant="ghost"
                aria-pressed={isShown}
                className={`h-auto justify-start font-normal ${isShown ? 'bg-selected text-selected-foreground' : ''}`}
                onClick={() => setVersion(entry.version === current.data?.version ? undefined : entry.version)}
              >
                {t('knowledge.versionBy', { version: entry.version, who: entry.savedBy, date: date(entry.savedAt) })}
              </Button>
            )
          })}
        </ProjectStack>
      )}
      <ProjectText className="text-sm/6 text-muted-foreground">{page.summary}</ProjectText>
      <ProjectStack data-testid="knowledge-content">
        <MarkdownPreview text={page.body} copyLabel={t('knowledge.copy')} copiedLabel={t('knowledge.copied')} />
      </ProjectStack>
      <Dialog open={confirming} onOpenChange={setConfirming}>
        <DialogContent data-testid="knowledge-delete-dialog">
          <DialogHeader>
            <DialogTitle>{t('knowledge.deleteTitle', { title: page.title })}</DialogTitle>
            <DialogDescription>{t('knowledge.deleteDescription')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirming(false)}>
              {t('knowledge.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => remove.mutate(slug, { onSuccess: onDeleted })}
            >
              {t('knowledge.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ProjectStack>
  )
}
