import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { toast } from '@/components/ui/toast'
import { copyText } from '../stitchkit.clipboard'
import { useStitchkitApi } from '../stitchkit.queries'

type TokenFormat = 'w3c' | 'tailwind'

// Code and files for the selected screen, and the whole project as a download.
export function ExportDialog({
  open,
  onOpenChange,
  workspaceId,
  projectId,
  screenId,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  workspaceId: string
  projectId: string
  screenId: string | null
}) {
  const { t } = useTranslation()
  const api = useStitchkitApi(workspaceId)
  const [tokenFormat, setTokenFormat] = useState<TokenFormat>('w3c')

  const copy = async (load: () => Promise<string>, done: string) => {
    try {
      const ok = await copyText(await load())
      if (ok) toast.success(done)
      else toast.error(t('stitchkit.export.copyFailed'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  // The server marks these links as attachments, so the browser downloads them without leaving the page.
  const download = (url: string) => window.location.assign(url)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md" data-testid="stitchkit-export-dialog">
        <DialogHeader>
          <DialogTitle>{t('stitchkit.export.title')}</DialogTitle>
          <DialogDescription>{t('stitchkit.export.description')}</DialogDescription>
        </DialogHeader>
        <ProjectStack className="gap-3">
          <ProjectText className="text-sm/5 font-medium">{t('stitchkit.export.screen')}</ProjectText>
          {screenId ? (
            <ProjectRow className="flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => void copy(() => api.exportScreen(screenId, 'html'), t('stitchkit.export.copied'))}
              >
                {t('stitchkit.export.copyHtml')}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => void copy(() => api.exportScreen(screenId, 'react'), t('stitchkit.export.copied'))}
              >
                {t('stitchkit.export.copyReact')}
              </Button>
              <Button type="button" variant="outline" onClick={() => download(api.exportScreenUrl(screenId, 'html'))}>
                {t('stitchkit.export.downloadHtml')}
              </Button>
              <Button type="button" variant="outline" onClick={() => download(api.exportScreenUrl(screenId, 'react'))}>
                {t('stitchkit.export.downloadReact')}
              </Button>
            </ProjectRow>
          ) : (
            <ProjectText className="text-muted-foreground">{t('stitchkit.export.noScreen')}</ProjectText>
          )}
          <ProjectText className="text-sm/5 font-medium">{t('stitchkit.export.project')}</ProjectText>
          <ProjectRow>
            <Button type="button" variant="outline" onClick={() => download(api.exportProjectUrl(projectId))}>
              {t('stitchkit.export.downloadProject')}
            </Button>
          </ProjectRow>
          <ProjectText className="text-sm/5 font-medium">{t('stitchkit.export.tokens')}</ProjectText>
          <ProjectRow className="items-end gap-2">
            <Field>
              <FieldLabel>{t('stitchkit.tokens.format')}</FieldLabel>
              <Select value={tokenFormat} onValueChange={(value) => setTokenFormat(value as TokenFormat)}>
                <SelectTrigger aria-label={t('stitchkit.tokens.format')}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="w3c">{t('stitchkit.tokens.formatW3c')}</SelectItem>
                  <SelectItem value="tailwind">{t('stitchkit.tokens.formatTailwind')}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Button
              type="button"
              variant="outline"
              onClick={() => void copy(async () => (await api.exportTokens(projectId, tokenFormat)).content, t('stitchkit.export.copied'))}
            >
              {t('stitchkit.export.copyTokens')}
            </Button>
          </ProjectRow>
        </ProjectStack>
      </DialogContent>
    </Dialog>
  )
}
