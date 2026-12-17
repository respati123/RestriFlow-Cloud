import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import type { StitchkitEditorModel } from '../hooks/use-stitchkit-editor'
import { stitchkitKeys, useStitchkitApi, useStitchkitChange } from '../stitchkit.queries'

// The versions of the selected screen. Restoring one makes it the newest version, so nothing is lost.
export function HistoryPanel({ workspaceId, model }: { workspaceId: string; model: StitchkitEditorModel }) {
  const { t, i18n } = useTranslation()
  const api = useStitchkitApi(workspaceId)
  const screen = model.selectedDoc?.screen
  const screenId = screen?.id ?? ''
  const history = useQuery({
    queryKey: stitchkitKeys.history(workspaceId, screenId, screen?.version ?? 0),
    queryFn: () => api.history(screenId),
    enabled: screenId !== '',
  })
  const restore = useStitchkitChange([['stitchkit', 'history', workspaceId, screenId]], (historyId: number) =>
    api.restoreVersion(screenId, historyId),
  )
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })

  if (!screen) return <ProjectText className="p-3 text-muted-foreground">{t('stitchkit.history.noScreen')}</ProjectText>

  return (
    <ProjectStack className="min-h-0 flex-1 gap-3 p-3" data-testid="stitchkit-history">
      <ProjectText className="text-xs/4 text-muted-foreground">{t('stitchkit.history.screen', { name: screen.name })}</ProjectText>
      {history.isPending && <Skeleton className="h-24 w-full" />}
      {history.error && <ProjectText className="text-destructive">{history.error.message}</ProjectText>}
      <ScrollArea className="min-h-0 flex-1">
        <ProjectStack className="gap-2 pr-2">
          {history.data?.length === 0 && <ProjectText className="text-muted-foreground">{t('stitchkit.history.empty')}</ProjectText>}
          {history.data?.map((entry) => (
            <ProjectStack key={entry.id} className="gap-1 rounded-md border border-border p-2" data-testid="stitchkit-history-entry">
              <ProjectRow className="items-center justify-between gap-2">
                <ProjectText className="truncate text-sm/5 font-medium">{entry.label}</ProjectText>
                {entry.isHead ? (
                  <Badge variant="secondary">{t('stitchkit.history.current')}</Badge>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={model.readOnly || restore.isPending}
                    onClick={() => restore.mutate(entry.id)}
                  >
                    {t('stitchkit.history.restore')}
                  </Button>
                )}
              </ProjectRow>
              <ProjectText className="text-xs/4 text-muted-foreground">
                {entry.actor.name} · {date.format(new Date(entry.createdAt))} · {t('stitchkit.history.nodes', { count: entry.nodeCount })}
              </ProjectText>
            </ProjectStack>
          ))}
        </ProjectStack>
      </ScrollArea>
    </ProjectStack>
  )
}
