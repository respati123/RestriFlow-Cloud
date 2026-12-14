import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldDescription, FieldTitle } from '@/components/ui/field'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { bundleFiles, changedPaths, type KitItem, type KitRole, lineDiff } from '../kit.model'
import { useKitBundle, useKitVersions } from '../kit.queries'

// Every published version of one role. Pick one to see which files differ from the current version.
export function KitVersionHistory({
  workspaceId,
  role,
  current,
}: {
  workspaceId: string
  role: KitRole
  current: { version: number | null; items: KitItem[] }
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [picked, setPicked] = useState<number | null>(null)
  const versions = useKitVersions(workspaceId, role, open)
  return (
    <>
      <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)} data-testid="kit-versions-open">
        {t('kit.versions.button')}
      </Button>
      <Sheet
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (!next) setPicked(null)
        }}
      >
        <SheetContent className="w-full gap-0 sm:max-w-2xl" data-testid="kit-versions-sheet">
          <SheetHeader className="border-b pr-12">
            <SheetDescription className="text-xs/4">{t(`kit.roles.${role}`)}</SheetDescription>
            <SheetTitle className="text-base/6">{t('kit.versions.title')}</SheetTitle>
          </SheetHeader>
          <ScrollArea className="min-h-0 flex-1">
            <ProjectStack className="gap-4 p-4">
              <FieldDescription>{t('kit.versions.description')}</FieldDescription>
              {versions.isPending && <Skeleton className="h-32 w-full" />}
              {versions.data?.length === 0 && <FieldDescription>{t('kit.versions.empty')}</FieldDescription>}
              {versions.data?.map((version) => (
                <ProjectRow
                  key={version.version}
                  className="items-center justify-between gap-3 border-b border-border py-2"
                  data-testid={`kit-version-${version.version}`}
                >
                  <ProjectStack className="gap-0.5">
                    <ProjectText className="text-sm font-medium">{t('kit.version', { version: version.version })}</ProjectText>
                    <FieldDescription className="text-xs/4">
                      {t('kit.versions.publishedAt', { date: new Date(version.publishedAt).toLocaleString() })}
                    </FieldDescription>
                  </ProjectStack>
                  {version.version === current.version ? (
                    <FieldDescription className="text-xs/4">{t('kit.versions.current')}</FieldDescription>
                  ) : (
                    <Button type="button" size="sm" variant="ghost" onClick={() => setPicked(version.version)}>
                      {t('kit.versions.compare')}
                    </Button>
                  )}
                </ProjectRow>
              ))}
              {picked !== null && <VersionDiff workspaceId={workspaceId} role={role} version={picked} current={current} />}
            </ProjectStack>
          </ScrollArea>
        </SheetContent>
      </Sheet>
    </>
  )
}

const LINE_MARK = { add: '+', remove: '-', same: ' ' } as const
const LINE_TONE = { add: 'text-success', remove: 'text-destructive', same: '' } as const

// The files that differ between one published version and the current one, line by line. - is in the old version, + in the current one.
function VersionDiff({
  workspaceId,
  role,
  version,
  current,
}: {
  workspaceId: string
  role: KitRole
  version: number
  current: { version: number | null; items: KitItem[] }
}) {
  const { t } = useTranslation()
  const old = useKitBundle(workspaceId, role, version)
  if (old.isPending) return <Skeleton className="h-32 w-full" />
  if (old.error) return <FieldDescription className="text-destructive">{old.error.message}</FieldDescription>
  const before = bundleFiles(old.data.items)
  const after = bundleFiles(current.items)
  const paths = changedPaths(before, after)
  return (
    <ProjectStack className="gap-4" data-testid="kit-version-diff">
      <FieldTitle>{t('kit.versions.compareTitle', { version })}</FieldTitle>
      <FieldDescription className="text-xs/4">{t('kit.versions.legend', { version })}</FieldDescription>
      {paths.length === 0 && <FieldDescription>{t('kit.versions.noChanges')}</FieldDescription>}
      {paths.map((path) => (
        <ProjectStack key={path} className="gap-1">
          <ProjectText className="font-mono text-xs/4 font-medium break-all">{path}</ProjectText>
          <ScrollArea className="max-h-72 rounded-md border border-border bg-background">
            <ProjectStack className="gap-0 p-3">
              {lineDiff(before[path] ?? '', after[path] ?? '').map((line) => (
                <ProjectText key={line.id} className={`font-mono text-xs/4 break-all whitespace-pre-wrap ${LINE_TONE[line.type]}`}>
                  {`${LINE_MARK[line.type]} ${line.text}`}
                </ProjectText>
              ))}
            </ProjectStack>
          </ScrollArea>
        </ProjectStack>
      ))}
    </ProjectStack>
  )
}
