import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldDescription, FieldGroup } from '@/components/ui/field'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toneChip } from '@/components/ui/tone'
import { useIsMobile } from '@/hooks/use-mobile'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import { EmptyView } from './state.view'
import { SummaryCard } from './summary-card.view'

const ROLE_TONE = {
  owner: toneChip.blue,
  editor: toneChip.teal,
  viewer: toneChip.slate,
} as const

export function WorkspaceDirectoryView({ vm }: { vm: PortalViewModel }) {
  const { t } = useTranslation()
  const isMobile = useIsMobile()
  const visibleWorkspaces = vm.items.filter((workspace) => workspace.name.toLowerCase().includes(vm.search.toLowerCase()))
  const recentWorkspaces = [...visibleWorkspaces]
    .sort((left, right) => {
      const leftDate = new Date(left.updatedAt ?? left.createdAt).getTime()
      const rightDate = new Date(right.updatedAt ?? right.createdAt).getTime()
      return rightDate - leftDate
    })
    .slice(0, 5)
  const ownerCount = vm.items.filter((workspace) => workspace.role === 'owner').length
  const editorCount = vm.items.filter((workspace) => workspace.role === 'editor').length
  const viewerCount = vm.items.filter((workspace) => workspace.role === 'viewer').length

  return (
    <FieldGroup className="gap-6">
      <FieldGroup className="grid grid-cols-1 gap-4 min-[390px]:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label={t('dir.loaded')}
          value={vm.items.length}
          detail={vm.workspaces.hasNextPage ? t('dir.moreAvailable') : t('dir.accessible')}
        />
        <SummaryCard label={t('dir.ownerAccess')} value={ownerCount} detail={t('dir.ownerRole')} />
        <SummaryCard label={t('dir.editorAccess')} value={editorCount} detail={t('dir.editorRole')} />
        <SummaryCard label={t('dir.viewerAccess')} value={viewerCount} detail={t('dir.viewerRole')} />
      </FieldGroup>

      {vm.workspaces.hasNextPage && <FieldDescription className="-mt-3 text-xs/4">{t('dir.countsNote')}</FieldDescription>}

      <FieldGroup className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
        <Card className="min-w-0 gap-0 overflow-hidden rounded-lg border-border bg-card py-0 shadow-none">
          <CardHeader className="border-b border-border px-4 py-3.5">
            <ProjectRow className="justify-between gap-3">
              <CardTitle className="text-base/6 font-medium">{t('dir.yourWorkspaces')}</CardTitle>
              <Badge className={toneChip.slate}>{visibleWorkspaces.length}</Badge>
            </ProjectRow>
          </CardHeader>
          <CardContent className="p-0">
            {!visibleWorkspaces.length ? (
              <EmptyView title={t('dir.noMatch')} description={t('dir.noMatchDescription')} />
            ) : isMobile ? (
              <ProjectStack className="divide-y divide-border">
                {visibleWorkspaces.map((workspace) => (
                  <ProjectStack key={workspace.id} className="gap-1.5 px-4 py-3" data-testid={`workspace-row-${workspace.id}`}>
                    <ProjectRow className="justify-between gap-3">
                      <Button
                        variant="link"
                        className="h-auto min-h-11 min-w-0 flex-1 cursor-pointer justify-start truncate px-0 text-left text-base/6 font-medium text-foreground hover:text-selected-foreground"
                        aria-label={t('dir.open', { name: workspace.name })}
                        onClick={() => vm.openWorkspace(workspace.id)}
                        data-testid={`workspace-open-${workspace.id}`}
                      >
                        {workspace.name}
                      </Button>
                      <Badge className={ROLE_TONE[workspace.role]}>{t(`role.${workspace.role}`)}</Badge>
                    </ProjectRow>
                    <CardDescription className="text-xs/4 tabular-nums">
                      {workspace.updatedAt ? t('dir.updated') : t('dir.created')}{' '}
                      {new Date(workspace.updatedAt ?? workspace.createdAt).toLocaleDateString()}
                    </CardDescription>
                  </ProjectStack>
                ))}
              </ProjectStack>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="px-4">{t('dir.colName')}</TableHead>
                    <TableHead className="px-4">{t('dir.colRole')}</TableHead>
                    <TableHead className="px-4 text-right">{t('dir.updated')}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleWorkspaces.map((workspace) => (
                    <TableRow key={workspace.id} data-testid={`workspace-row-${workspace.id}`}>
                      <TableCell className="px-4">
                        <Button
                          variant="link"
                          className="h-auto max-w-full cursor-pointer justify-start truncate px-0 text-left text-sm/5 font-medium text-foreground hover:text-selected-foreground"
                          aria-label={t('dir.open', { name: workspace.name })}
                          onClick={() => vm.openWorkspace(workspace.id)}
                          data-testid={`workspace-open-${workspace.id}`}
                        >
                          {workspace.name}
                        </Button>
                      </TableCell>
                      <TableCell className="px-4">
                        <Badge className={ROLE_TONE[workspace.role]}>{t(`role.${workspace.role}`)}</Badge>
                      </TableCell>
                      <TableCell className="px-4 text-right text-sm/5 text-muted-foreground tabular-nums">
                        {new Date(workspace.updatedAt ?? workspace.createdAt).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {vm.workspaces.hasNextPage && (
              <FieldGroup className="border-t border-border p-3">
                <Button
                  variant="outline"
                  className="w-full cursor-pointer"
                  disabled={vm.workspaces.isFetchingNextPage}
                  onClick={() => void vm.workspaces.fetchNextPage()}
                  data-testid="workspace-more-button"
                >
                  {vm.workspaces.isFetchingNextPage ? t('common.loadingEllipsis') : t('dir.loadMore')}
                </Button>
              </FieldGroup>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 gap-0 overflow-hidden rounded-lg border-border bg-card py-0 shadow-none">
          <CardHeader className="gap-1 border-b border-border px-4 py-3.5">
            <CardTitle className="text-base/6 font-medium">{t('dir.recent')}</CardTitle>
            <CardDescription className="text-xs/4">{t('dir.recentDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            {recentWorkspaces.length ? (
              <ProjectStack className="divide-y divide-border">
                {recentWorkspaces.map((workspace) => (
                  <Button
                    key={workspace.id}
                    variant="ghost"
                    className="h-auto min-h-11 w-full cursor-pointer justify-between gap-3 rounded-none px-4 py-3 text-left"
                    aria-label={t('dir.open', { name: workspace.name })}
                    onClick={() => vm.openWorkspace(workspace.id)}
                    data-testid={`recent-workspace-open-${workspace.id}`}
                  >
                    <ProjectStack className="min-w-0 flex-1 items-start gap-0.5">
                      <ProjectText className="w-full truncate text-sm/5 font-medium text-foreground">{workspace.name}</ProjectText>
                      <ProjectText className="text-xs/4 font-normal text-muted-foreground tabular-nums">
                        {workspace.updatedAt ? t('dir.updated') : t('dir.created')}{' '}
                        {new Date(workspace.updatedAt ?? workspace.createdAt).toLocaleDateString()}
                      </ProjectText>
                    </ProjectStack>
                    <ProjectRow className="shrink-0 gap-2">
                      <Badge className={ROLE_TONE[workspace.role]}>{t(`role.${workspace.role}`)}</Badge>
                      <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                    </ProjectRow>
                  </Button>
                ))}
              </ProjectStack>
            ) : (
              <EmptyView title={t('dir.noRecent')} description={t('dir.noRecentDescription')} />
            )}
          </CardContent>
        </Card>
      </FieldGroup>
    </FieldGroup>
  )
}
