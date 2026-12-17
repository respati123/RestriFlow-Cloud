import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ImageThumb } from '@/components/ui/image-thumb'
import { Input } from '@/components/ui/input'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { toast } from '@/components/ui/toast'
import { stitchkitKeys, useStitchkitApi, useStitchkitChange } from '../stitchkit.queries'

const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const MAX_BYTES = 8 * 1024 * 1024

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '')
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

// Screenshots the agent reads as visual references for the project.
export function ReferencesDialog({
  open,
  onOpenChange,
  workspaceId,
  projectId,
  readOnly,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  projectId: string
  readOnly: boolean
}) {
  const { t } = useTranslation()
  const api = useStitchkitApi(workspaceId)
  const keys = [stitchkitKeys.references(workspaceId, projectId)]
  const list = useQuery({ queryKey: keys[0], queryFn: () => api.listReferences(projectId) })
  const upload = useStitchkitChange(keys, async (file: File) =>
    api.uploadReference(projectId, { name: file.name, mimeType: file.type, data: await readBase64(file) }),
  )
  const remove = useStitchkitChange(keys, (id: string) => api.deleteReference(id))

  const pick = (file: File | undefined) => {
    if (!file) return
    if (!TYPES.includes(file.type)) return toast.error(t('stitchkit.references.badType'))
    if (file.size > MAX_BYTES) return toast.error(t('stitchkit.references.tooLarge'))
    upload.mutate(file)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg" data-testid="stitchkit-references-dialog">
        <DialogHeader>
          <DialogTitle>{t('stitchkit.references.title')}</DialogTitle>
          <DialogDescription>{t('stitchkit.references.description')}</DialogDescription>
        </DialogHeader>
        {!readOnly && (
          <Input
            type="file"
            accept={TYPES.join(',')}
            aria-label={t('stitchkit.references.upload')}
            disabled={upload.isPending}
            onChange={(event) => {
              pick(event.target.files?.[0])
              event.target.value = ''
            }}
            data-testid="stitchkit-reference-input"
          />
        )}
        {list.isPending && <Skeleton className="h-24 w-full" />}
        {list.data?.length === 0 && <ProjectText className="text-muted-foreground">{t('stitchkit.references.empty')}</ProjectText>}
        <ScrollArea className="max-h-72">
          <ProjectStack className="gap-2 pr-2">
            {list.data?.map((ref) => (
              <ProjectRow key={ref.id} className="items-center gap-3 rounded-md border border-border p-2" data-testid="stitchkit-reference">
                <ImageThumb src={api.referenceUrl(ref.id)} alt={ref.name} />
                <ProjectStack className="min-w-0 flex-1 gap-0.5">
                  <ProjectText className="truncate text-sm/5">{ref.name}</ProjectText>
                  <ProjectText className="text-xs/4 text-muted-foreground">
                    {t('stitchkit.references.size', { kb: Math.ceil(ref.size / 1024) })}
                  </ProjectText>
                </ProjectStack>
                {!readOnly && (
                  <Button type="button" variant="ghost" size="sm" disabled={remove.isPending} onClick={() => remove.mutate(ref.id)}>
                    {t('stitchkit.references.delete', { name: ref.name })}
                  </Button>
                )}
              </ProjectRow>
            ))}
          </ProjectStack>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
