import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import type { TrashItem, TrashType } from '../model/trash'
import { stitchkitKeys, useStitchkitApi, useStitchkitChange } from '../stitchkit.queries'

// Deleted screens, pages, and projects. Restoring brings them back; purging removes them for good.
export function TrashDialog({
  open,
  onOpenChange,
  workspaceId,
  projectId,
  readOnly,
  isOwner,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  projectId: string
  readOnly: boolean
  // Only the workspace owner removes items for good; the server refuses anyone else.
  isOwner: boolean
}) {
  const { t, i18n } = useTranslation()
  const api = useStitchkitApi(workspaceId)
  const keys = [stitchkitKeys.trash(workspaceId, projectId)]
  const list = useQuery({ queryKey: keys[0], queryFn: () => api.listTrash(projectId) })
  const restore = useStitchkitChange(keys, (item: TrashItem) => api.restoreTrash(item.type, item.id))
  const purge = useStitchkitChange(keys, (item: TrashItem) => api.purgeTrash(item.type, item.id))
  const [confirming, setConfirming] = useState<string | null>(null)
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  const typeLabel = (type: TrashType) => t(`stitchkit.trash.types.${type}`)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" data-testid="stitchkit-trash-dialog">
        <DialogHeader>
          <DialogTitle>{t('stitchkit.trash.title')}</DialogTitle>
          <DialogDescription>{t('stitchkit.trash.description')}</DialogDescription>
        </DialogHeader>
        {list.isPending && <Skeleton className="h-24 w-full" />}
        {list.data?.length === 0 && <ProjectText className="text-muted-foreground">{t('stitchkit.trash.empty')}</ProjectText>}
        <ScrollArea className="max-h-80">
          <ProjectStack className="gap-2 pr-2">
            {list.data?.map((item) => {
              const key = `${item.type}:${item.id}`
              return (
                <ProjectRow key={key} className="items-center gap-2 rounded-md border border-border p-2" data-testid="stitchkit-trash-item">
                  <ProjectStack className="min-w-0 flex-1 gap-0.5">
                    <ProjectText className="truncate text-sm/5">{item.name}</ProjectText>
                    <ProjectText className="text-xs/4 text-muted-foreground">
                      {typeLabel(item.type)} · {date.format(new Date(item.deletedAt))}
                    </ProjectText>
                  </ProjectStack>
                  {!readOnly && confirming !== key && (
                    <ProjectRow className="gap-1">
                      <Button type="button" size="sm" variant="outline" disabled={restore.isPending} onClick={() => restore.mutate(item)}>
                        {t('stitchkit.trash.restore')}
                      </Button>
                      {isOwner && (
                        <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(key)}>
                          {t('stitchkit.trash.purge')}
                        </Button>
                      )}
                    </ProjectRow>
                  )}
                  {!readOnly && isOwner && confirming === key && (
                    <ProjectRow className="gap-1">
                      <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                        {t('stitchkit.common.cancel')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={purge.isPending}
                        onClick={() => purge.mutate(item, { onSuccess: () => setConfirming(null) })}
                      >
                        {t('stitchkit.trash.purgeConfirm')}
                      </Button>
                    </ProjectRow>
                  )}
                </ProjectRow>
              )
            })}
          </ProjectStack>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
