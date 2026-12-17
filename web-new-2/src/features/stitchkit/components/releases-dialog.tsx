import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldLabel } from '@/components/ui/field'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { stitchkitKeys, useStitchkitApi, useStitchkitChange } from '../stitchkit.queries'

// A release is a numbered snapshot of the project. Compare two of them, or restore one as the newest state.
export function ReleasesDialog({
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
  const { t, i18n } = useTranslation()
  const api = useStitchkitApi(workspaceId)
  const keys = [stitchkitKeys.releases(workspaceId, projectId)]
  const list = useQuery({ queryKey: keys[0], queryFn: () => api.listReleases(projectId) })
  const [notes, setNotes] = useState('')
  const [from, setFrom] = useState<string>('')
  const [to, setTo] = useState<string>('')
  const [confirming, setConfirming] = useState<number | null>(null)
  const create = useStitchkitChange(keys, (text: string) => api.createRelease(projectId, text))
  const restore = useStitchkitChange(keys, (version: number) => api.restoreRelease(projectId, version))
  const diff = useQuery({
    queryKey: ['stitchkit', 'release-diff', workspaceId, projectId, from, to],
    queryFn: () => api.releaseDiff(projectId, Number(from), Number(to)),
    enabled: from !== '' && to !== '' && from !== to,
  })
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl" data-testid="stitchkit-releases-dialog">
        <DialogHeader>
          <DialogTitle>{t('stitchkit.releases.title')}</DialogTitle>
          <DialogDescription>{t('stitchkit.releases.description')}</DialogDescription>
        </DialogHeader>
        {!readOnly && (
          <ProjectStack className="gap-2">
            <Textarea
              aria-label={t('stitchkit.releases.notes')}
              placeholder={t('stitchkit.releases.notes')}
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <ProjectRow className="justify-end">
              <Button
                type="button"
                disabled={create.isPending}
                onClick={() => create.mutate(notes.trim(), { onSuccess: () => setNotes('') })}
              >
                {t('stitchkit.releases.create')}
              </Button>
            </ProjectRow>
          </ProjectStack>
        )}
        {list.isPending && <Skeleton className="h-24 w-full" />}
        {list.data?.length === 0 && <ProjectText className="text-muted-foreground">{t('stitchkit.releases.empty')}</ProjectText>}
        <ScrollArea className="max-h-56">
          <ProjectStack className="gap-2 pr-2">
            {list.data?.map((release) => (
              <ProjectStack key={release.version} className="gap-1 rounded-md border border-border p-2" data-testid="stitchkit-release">
                <ProjectRow className="items-center justify-between gap-2">
                  <ProjectText className="text-sm/5 font-medium">
                    {t('stitchkit.releases.version', { version: release.version })}
                  </ProjectText>
                  {!readOnly && confirming !== release.version && (
                    <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(release.version)}>
                      {t('stitchkit.releases.restore')}
                    </Button>
                  )}
                  {!readOnly && confirming === release.version && (
                    <ProjectRow className="gap-2">
                      <Button type="button" size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                        {t('stitchkit.common.cancel')}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={restore.isPending}
                        onClick={() => restore.mutate(release.version, { onSuccess: () => setConfirming(null) })}
                      >
                        {t('stitchkit.releases.restoreConfirm', { version: release.version })}
                      </Button>
                    </ProjectRow>
                  )}
                </ProjectRow>
                <ProjectText className="text-xs/4 text-muted-foreground">
                  {release.notes || t('stitchkit.releases.noNotes')} · {date.format(new Date(release.createdAt))} ·{' '}
                  {t('stitchkit.releases.counts', { screens: release.screenCount, components: release.componentCount })}
                </ProjectText>
              </ProjectStack>
            ))}
          </ProjectStack>
        </ScrollArea>
        {list.data && list.data.length >= 2 && (
          <ProjectStack className="gap-2 border-t border-border pt-3">
            <ProjectRow className="gap-2">
              <Field>
                <FieldLabel>{t('stitchkit.releases.from')}</FieldLabel>
                <VersionPicker value={from} onChange={setFrom} versions={list.data.map((r) => r.version)} />
              </Field>
              <Field>
                <FieldLabel>{t('stitchkit.releases.to')}</FieldLabel>
                <VersionPicker value={to} onChange={setTo} versions={list.data.map((r) => r.version)} />
              </Field>
            </ProjectRow>
            {diff.data && <DiffSummary diff={diff.data} />}
          </ProjectStack>
        )}
      </DialogContent>
    </Dialog>
  )
}

function VersionPicker({ value, onChange, versions }: { value: string; onChange: (value: string) => void; versions: number[] }) {
  const { t } = useTranslation()
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={t('stitchkit.releases.pickVersion')}>
        <SelectValue placeholder={t('stitchkit.releases.pickVersion')} />
      </SelectTrigger>
      <SelectContent>
        {versions.map((version) => (
          <SelectItem key={version} value={String(version)}>
            {t('stitchkit.releases.version', { version })}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

type ReleaseDiffData = Awaited<ReturnType<ReturnType<typeof useStitchkitApi>['releaseDiff']>>

function DiffSummary({ diff }: { diff: ReleaseDiffData }) {
  const { t } = useTranslation()
  const section = (title: string, changes: ReleaseDiffData['screens']) => (
    <ProjectStack className="gap-0.5">
      <ProjectText className="text-xs/4 font-medium">{title}</ProjectText>
      <ProjectText className="text-xs/4 text-muted-foreground">
        {t('stitchkit.releases.diffCounts', {
          added: changes.added.length,
          removed: changes.removed.length,
          changed: changes.changed.length,
        })}
      </ProjectText>
      {[...changes.added, ...changes.removed, ...changes.changed].map((item) => (
        <ProjectText key={item.id} className="text-xs/4">
          {item.name}
        </ProjectText>
      ))}
    </ProjectStack>
  )
  return (
    <ProjectStack className="gap-3" data-testid="stitchkit-release-diff">
      {section(t('stitchkit.releases.screens'), diff.screens)}
      {section(t('stitchkit.releases.components'), diff.components)}
      {diff.tokens.length > 0 && (
        <ProjectText className="text-xs/4">{t('stitchkit.releases.tokensChanged', { list: diff.tokens.join(', ') })}</ProjectText>
      )}
    </ProjectStack>
  )
}
