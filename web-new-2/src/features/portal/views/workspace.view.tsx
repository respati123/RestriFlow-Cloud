import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { FieldGroup, FieldTitle } from '@/components/ui/field'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { toneChip } from '@/components/ui/tone'
import { DatabaseDocsView } from '@/features/dbdesign/views/database-docs.view'
import { DbdesignSection } from '@/features/dbdesign/views/dbdesign-section.view'
import { KitView } from '@/features/kit/views/kit.view'
import { KnowledgeView } from '@/features/knowledge/views/knowledge.view'
import { StitchkitSection } from '@/features/stitchkit/views/stitchkit-section.view'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import type { ApiNode, Commit } from '../models/portal.model'
import { AdminUsersView } from './admin-users.view'
import { AdminWorkspacesView } from './admin-workspaces.view'
import { CollectionsView } from './collections.view'
import { CommitDiffDetailView } from './commit-diff.view'
import { McpCatalogView } from './mcp-catalog.view'
import { AdminMcpKeysView, MyMcpKeysView } from './mcp-keys.view'
import { ProjectsView } from './projects.view'
import { EmptyView, ErrorView, LoadingView } from './state.view'
import { SummaryCard } from './summary-card.view'
import { WorkspaceSettingsView } from './workspace-settings.view'
import { WorkspaceTeamView } from './workspace-team.view'

function summarizeTree(nodes: ApiNode[]) {
  let folders = 0
  const requests: ApiNode[] = []

  const visit = (items: ApiNode[]) => {
    for (const node of items) {
      if (node.kind === 'folder') {
        folders += 1
        visit(node.children ?? [])
      } else {
        requests.push(node)
      }
    }
  }

  visit(nodes)
  return { folders, requests }
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function WorkspaceView({ vm }: { vm: PortalViewModel }) {
  const { t } = useTranslation()
  const snapshot = vm.snapshot.data
  const workspace = snapshot ?? vm.items.find((item) => item.id === vm.workspaceId)
  const canManageSettings = workspace?.role === 'owner'
  const treeSummary = summarizeTree(snapshot?.tree ?? [])
  const members = vm.team.members.data?.pages.flatMap((page) => page.items) ?? []
  const commits = vm.history.data?.pages.flatMap((page) => page.items) ?? []
  const branchCommits = vm.branchHistory.data?.pages.flatMap((page) => page.items) ?? []
  const activeBranch = vm.branches.find((branch) => branch.id === vm.branchId)
  const dateValue = workspace?.updatedAt ? formatDate(workspace.updatedAt) : t('workspace.notSynced')
  const dateDetail = workspace?.updatedAt ? t('workspace.latestChange') : t('workspace.noSavedChanges')
  const roleValue = workspace?.role ? t(`roleTitle.${workspace.role}`) : t('common.unknown')

  if (vm.tab === 'design-database') return <DbdesignSection workspaceId={vm.workspaceId} />
  if (vm.tab === 'design-ui') {
    return (
      <StitchkitSection workspaceId={vm.workspaceId} projectId={vm.designProjectId} screenId={vm.designScreenId} onOpen={vm.openDesign} />
    )
  }

  if (vm.tab === 'projects') {
    return (
      <>
        {snapshot?.adminView && (
          <Alert role="status" className="mx-4 mt-4 w-auto" data-testid="workspace-admin-view-notice">
            <AlertDescription>{t('admin.readOnlyNotice')}</AlertDescription>
          </Alert>
        )}
        <ProjectsView vm={vm} />
      </>
    )
  }

  return (
    <FieldGroup className="gap-5" data-testid="workspace-view-container">
      {snapshot?.adminView && (
        <Alert role="status" data-testid="workspace-admin-view-notice">
          <AlertDescription>{t('admin.readOnlyNotice')}</AlertDescription>
        </Alert>
      )}
      {vm.tab === 'overview' && (
        <>
          {vm.snapshot.isPending ? (
            <FieldGroup className="grid gap-4 grid-cols-1 min-[390px]:grid-cols-2 xl:grid-cols-4" role="status">
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
              <Skeleton className="h-28 w-full" />
            </FieldGroup>
          ) : vm.snapshot.error ? (
            <ErrorView error={vm.snapshot.error} retry={() => void vm.snapshot.refetch()} />
          ) : vm.snapshot.isSuccess && workspace ? (
            <FieldGroup className="grid gap-4 grid-cols-1 min-[390px]:grid-cols-2 xl:grid-cols-4" aria-label={t('workspace.summaryAria')}>
              <SummaryCard label={t('workspace.folders')} value={treeSummary.folders} detail={t('workspace.foldersDetail')} />
              <SummaryCard label={t('workspace.requests')} value={treeSummary.requests.length} detail={t('workspace.requestsDetail')} />
              <SummaryCard label={t('workspace.yourRole')} value={roleValue} detail={t('workspace.roleDetail')} />
              <SummaryCard label={t('workspace.lastUpdate')} value={dateValue} detail={dateDetail} />
            </FieldGroup>
          ) : null}

          <FieldGroup className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
            <RecentChangesCard vm={vm} commits={commits} />
            <MembersCard vm={vm} members={members} />
          </FieldGroup>
        </>
      )}

      {vm.tab === 'collections' && <CollectionsView vm={vm} />}

      {vm.tab === 'design-docs' && (
        <DatabaseDocsView key={vm.workspaceId} workspaceId={vm.workspaceId} tableId={vm.docsTableId} onSelectTable={vm.setDocsTable} />
      )}

      {vm.tab === 'team' && <WorkspaceTeamView vm={vm} />}
      {vm.tab === 'skills' && vm.workspaceId && <KitView key={vm.workspaceId} scope={vm.workspaceId} />}
      {vm.tab === 'knowledge' && vm.workspaceId && <KnowledgeView key={vm.workspaceId} workspaceId={vm.workspaceId} />}
      {vm.tab === 'admin-skills' &&
        (vm.me.data?.isAdmin ? (
          <KitView scope={null} />
        ) : (
          <EmptyView title={t('admin.accessRequired')} description={t('admin.accessRequiredDescription')} />
        ))}
      {vm.tab === 'mcp-key' && <MyMcpKeysView vm={vm.mcpKeys} />}
      {vm.tab === 'mcp-catalog' && <McpCatalogView isAdmin={vm.me.data?.isAdmin === true} />}
      {vm.tab === 'admin-workspaces' &&
        (vm.me.data?.isAdmin ? (
          <AdminWorkspacesView vm={vm.adminWorkspaces} />
        ) : (
          <EmptyView title={t('admin.accessRequired')} description={t('admin.accessRequiredDescription')} />
        ))}
      {vm.tab === 'admin-users' &&
        (vm.me.data?.isAdmin ? (
          <AdminUsersView vm={vm.adminUsers} />
        ) : (
          <EmptyView title={t('admin.accessRequired')} description={t('admin.accessRequiredDescription')} />
        ))}
      {vm.tab === 'admin-mcp-keys' &&
        (vm.me.data?.isAdmin ? (
          <AdminMcpKeysView vm={vm.mcpKeys} />
        ) : (
          <EmptyView title={t('workspace.adminRequired')} description={t('workspace.adminRequiredDescription')} />
        ))}
      {vm.tab === 'settings' &&
        (canManageSettings && workspace ? (
          <WorkspaceSettingsView vm={vm} workspaceName={workspace.name} />
        ) : (
          <EmptyView title={t('workspace.ownerRequired')} description={t('workspace.ownerRequiredDescription')} />
        ))}

      {vm.tab === 'history' &&
        (vm.selectedCommitId ? (
          <CommitDiffDetailView vm={vm} />
        ) : (
          <Card className="rounded-lg py-0 shadow-none">
            <CardContent className="space-y-4 px-0 py-4">
              {snapshot?.usesBranches ? (
                !vm.branches.length ? (
                  <EmptyView title={t('workspace.noBranches')} description={t('workspace.noBranchesDescription')} />
                ) : (
                  <FieldGroup className="gap-4 px-4">
                    <FieldGroup className="max-w-md gap-2">
                      <FieldTitle>{t('workspace.collectionBranch')}</FieldTitle>
                      <Select value={vm.branchId} onValueChange={vm.setBranchId}>
                        <SelectTrigger aria-label={t('workspace.chooseBranchAria')} data-testid="history-branch-select">
                          <SelectValue placeholder={t('workspace.choosePlaceholder')} />
                        </SelectTrigger>
                        <SelectContent>
                          {vm.branches.map((branch) => (
                            <SelectItem key={branch.id} value={branch.id}>
                              {branch.collectionKey} · {branch.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {activeBranch && (
                        <CardDescription className="font-medium text-foreground">
                          {t('workspace.historyFor', { branch: `${activeBranch.collectionKey} · ${activeBranch.name}` })}
                        </CardDescription>
                      )}
                    </FieldGroup>
                    {activeBranch && (
                      <FieldGroup className="gap-2">
                        <FieldTitle>{t('workspace.branchDiffTitle')}</FieldTitle>
                        <CardDescription>{t('workspace.branchDiffDescription')}</CardDescription>
                        {vm.branchDiff.isPending ? (
                          <LoadingView />
                        ) : vm.branchDiff.error ? (
                          <ErrorView error={vm.branchDiff.error} retry={() => void vm.branchDiff.refetch()} />
                        ) : !vm.branchDiff.data?.changes.length ? (
                          <EmptyView title={t('workspace.branchDiffEmpty')} description={t('workspace.branchDiffEmptyDescription')} />
                        ) : (
                          <Table data-testid="branch-diff-table">
                            <TableHeader>
                              <TableRow>
                                <TableHead>{t('table.change')}</TableHead>
                                <TableHead>{t('table.status')}</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {vm.branchDiff.data.changes.map((change) => (
                                <TableRow key={change.id} data-testid={`branch-diff-${change.id}`}>
                                  <TableCell>{change.method ? `${change.method} ${change.name}` : change.name}</TableCell>
                                  <TableCell>{t(`workspace.branchDiffStatus.${change.status}`)}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        )}
                      </FieldGroup>
                    )}
                    {vm.branchHistory.isPending ? (
                      <LoadingView />
                    ) : vm.branchHistory.error ? (
                      <ErrorView error={vm.branchHistory.error} retry={() => void vm.branchHistory.refetch()} />
                    ) : !branchCommits.length ? (
                      <EmptyView title={t('workspace.noBranchChanges')} description={t('workspace.noBranchChangesDescription')} />
                    ) : (
                      <>
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>{t('table.change')}</TableHead>
                              <TableHead>{t('table.author')}</TableHead>
                              <TableHead>{t('table.date')}</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {branchCommits.map((commit) => (
                              <TableRow
                                key={commit.id}
                                className="cursor-pointer"
                                onClick={() => vm.setSelectedCommitId(commit.id)}
                                data-testid={`branch-commit-${commit.id}`}
                              >
                                <TableCell>{commit.message}</TableCell>
                                <TableCell>{commit.authorEmail}</TableCell>
                                <TableCell>{formatDate(commit.createdAt)}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                        {vm.branchHistory.hasNextPage && (
                          <Button
                            variant="outline"
                            className="mx-4 w-[calc(100%-2rem)] cursor-pointer"
                            disabled={vm.branchHistory.isFetchingNextPage}
                            onClick={() => void vm.branchHistory.fetchNextPage()}
                            data-testid="branch-history-more-button"
                          >
                            {vm.branchHistory.isFetchingNextPage ? t('common.loadingEllipsis') : t('workspace.loadMoreChanges')}
                          </Button>
                        )}
                      </>
                    )}
                  </FieldGroup>
                )
              ) : vm.snapshot.error ? (
                <ErrorView error={vm.snapshot.error} retry={() => void vm.snapshot.refetch()} />
              ) : vm.history.isPending ? (
                <LoadingView />
              ) : vm.history.error ? (
                <ErrorView error={vm.history.error} retry={() => void vm.history.refetch()} />
              ) : !commits.length ? (
                <EmptyView title={t('workspace.noCommits')} description={t('workspace.noCommitsDescription')} />
              ) : (
                <>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('table.change')}</TableHead>
                        <TableHead>{t('table.author')}</TableHead>
                        <TableHead>{t('table.date')}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {commits.map((commit) => (
                        <TableRow
                          key={commit.id}
                          className="cursor-pointer"
                          onClick={() => vm.setSelectedCommitId(commit.id)}
                          data-testid={`workspace-commit-${commit.id}`}
                        >
                          <TableCell>{commit.message}</TableCell>
                          <TableCell>{commit.authorEmail}</TableCell>
                          <TableCell>{formatDate(commit.createdAt)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  {vm.history.hasNextPage && (
                    <Button
                      variant="outline"
                      className="mx-4 w-[calc(100%-2rem)] cursor-pointer"
                      disabled={vm.history.isFetchingNextPage}
                      onClick={() => void vm.history.fetchNextPage()}
                      data-testid="history-more-button"
                    >
                      {vm.history.isFetchingNextPage ? t('common.loadingEllipsis') : t('workspace.loadMoreChanges')}
                    </Button>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        ))}
    </FieldGroup>
  )
}

const MEMBER_ROLE_TONE: Record<string, string> = {
  owner: toneChip.blue,
  editor: toneChip.teal,
  viewer: toneChip.slate,
}

function RecentChangesCard({ vm, commits }: { vm: PortalViewModel; commits: Commit[] }) {
  const { t } = useTranslation()
  return (
    <Card className="min-w-0 gap-0 overflow-hidden rounded-lg border-border bg-card py-0 shadow-none">
      <CardHeader className="border-b border-border px-4 py-3">
        <ProjectRow className="min-w-0 justify-between gap-3">
          <CardTitle className="text-base/6 font-medium">{t('workspace.recentChanges')}</CardTitle>
          <Button
            type="button"
            variant="link"
            className="h-auto min-h-9 shrink-0 cursor-pointer px-1 py-1 text-sm/5 font-normal text-selected-foreground hover:text-foreground"
            onClick={() => vm.setTab('history')}
            data-testid="workspace-see-history-button"
          >
            {t('workspace.seeAll')}
          </Button>
        </ProjectRow>
      </CardHeader>
      <CardContent className="min-w-0 p-0">
        {vm.snapshot.data?.usesBranches ? (
          <FieldGroup className="p-4">
            <CardDescription>{t('workspace.branchesHint')}</CardDescription>
          </FieldGroup>
        ) : vm.snapshot.error ? (
          <FieldGroup className="p-4">
            <CardDescription role="alert">{t('workspace.loadSnapshotToView')}</CardDescription>
          </FieldGroup>
        ) : vm.history.isPending ? (
          <FieldGroup className="p-4">
            <Skeleton className="h-24 w-full" aria-label={t('workspace.loadRecentAria')} />
          </FieldGroup>
        ) : vm.history.error ? (
          <FieldGroup className="p-4">
            <CardDescription role="alert">{t('workspace.recentChangesError')}</CardDescription>
          </FieldGroup>
        ) : !commits.length ? (
          <FieldGroup className="p-4">
            <CardDescription>{t('workspace.noSavedChangesDot')}</CardDescription>
          </FieldGroup>
        ) : (
          <ProjectStack className="divide-y divide-border">
            {commits.slice(0, 4).map((commit) => (
              <Button
                key={commit.id}
                type="button"
                variant="ghost"
                className="h-auto min-h-11 w-full cursor-pointer justify-between gap-3 rounded-none px-4 py-3 text-left"
                onClick={() => {
                  vm.setTab('history')
                  vm.setSelectedCommitId(commit.id)
                }}
              >
                <ProjectStack className="min-w-0 flex-1 items-start gap-0.5">
                  <ProjectText className="line-clamp-1 w-full text-sm/5 font-medium text-foreground">{commit.message}</ProjectText>
                  <ProjectText className="text-xs/4 font-normal text-muted-foreground tabular-nums">
                    {commit.authorEmail} · {formatDate(commit.createdAt)}
                  </ProjectText>
                </ProjectStack>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </Button>
            ))}
          </ProjectStack>
        )}
      </CardContent>
    </Card>
  )
}

function MembersCard({ vm, members }: { vm: PortalViewModel; members: Array<{ id: string; email: string; role: string }> }) {
  const { t } = useTranslation()
  return (
    <Card className="min-w-0 gap-0 overflow-hidden rounded-lg border-border bg-card py-0 shadow-none">
      <CardHeader className="border-b border-border px-4 py-3">
        <ProjectRow className="min-w-0 items-start justify-between gap-3">
          <ProjectStack className="min-w-0 flex-1 gap-0.5">
            <CardTitle className="text-base/6 font-medium">{t('workspace.members')}</CardTitle>
            <CardDescription className="text-xs/4">{t('workspace.peopleWithAccess')}</CardDescription>
          </ProjectStack>
          <Button
            type="button"
            variant="link"
            className="h-auto min-h-9 shrink-0 cursor-pointer px-1 py-1 text-sm/5 font-normal text-selected-foreground hover:text-foreground"
            onClick={() => vm.setTab('team')}
            data-testid="workspace-see-members-button"
          >
            {t('workspace.seeAll')}
          </Button>
        </ProjectRow>
      </CardHeader>
      <CardContent className="min-w-0 p-0">
        {vm.team.members.isPending ? (
          <FieldGroup className="p-4">
            <Skeleton className="h-24 w-full" aria-label={t('workspace.loadingMembersAria')} />
          </FieldGroup>
        ) : vm.team.members.error ? (
          <FieldGroup className="p-4">
            <CardDescription role="alert">{t('workspace.membersError')}</CardDescription>
          </FieldGroup>
        ) : !members.length ? (
          <FieldGroup className="p-4">
            <CardDescription>{t('workspace.noMembers')}</CardDescription>
          </FieldGroup>
        ) : (
          <ProjectStack className="divide-y divide-border">
            {members.slice(0, 5).map((member) => (
              <ProjectRow key={member.id} className="justify-between gap-3 px-4 py-3">
                <ProjectText className="min-w-0 flex-1 truncate text-sm/5 text-foreground">{member.email}</ProjectText>
                <Badge className={MEMBER_ROLE_TONE[member.role] ?? toneChip.slate}>{t(`role.${member.role}`)}</Badge>
              </ProjectRow>
            ))}
          </ProjectStack>
        )}
      </CardContent>
    </Card>
  )
}
