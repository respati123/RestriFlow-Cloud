import type { TFunction } from 'i18next'
import { Search } from 'lucide-react'
import { Fragment } from 'react'
import { useTranslation } from 'react-i18next'
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { SidebarInset, SidebarProvider, useSidebar } from '@/components/ui/sidebar'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import type { WorkspaceSection } from '../models/portal.model'
import { buildProjectBreadcrumbs, type ProjectBreadcrumbAction } from '../utils/project-url.utils'
import { AuthView } from './auth.view'
import { PortalSidebar, PortalSidebarTrigger } from './portal-sidebar.view'
import { EmptyView, ErrorView, LoadingView } from './state.view'
import { WorkspaceView } from './workspace.view'
import { WorkspaceDirectoryView } from './workspace-directory.view'
import { WorkspaceTabs } from './workspace-tabs.view'

function sectionCopy(t: TFunction): Record<WorkspaceSection, { title: string; description: string }> {
  return {
    overview: { title: t('nav.overview'), description: t('desc.overview') },
    collections: { title: t('nav.collections'), description: t('desc.collections') },
    history: { title: t('nav.history'), description: t('desc.history') },
    'design-ui': { title: t('nav.uiStitchkit'), description: t('desc.uiStitchkit') },
    'design-database': { title: t('nav.databaseDbdesign'), description: t('desc.databaseDbdesign') },
    'design-docs': { title: t('nav.databaseDocs'), description: t('desc.databaseDocs') },
    projects: { title: t('nav.project'), description: t('desc.project') },
    team: { title: t('nav.team'), description: t('desc.team') },
    settings: { title: t('nav.settings'), description: t('desc.settings') },
    'mcp-key': { title: t('nav.myMcpKeys'), description: t('desc.myMcpKeys') },
    'mcp-catalog': { title: t('nav.mcpCatalog'), description: t('desc.mcpCatalog') },
    'admin-mcp-keys': { title: t('nav.mcpKeyAdmin'), description: t('desc.mcpKeyAdmin') },
    'admin-users': { title: t('nav.adminUsers'), description: t('desc.adminUsers') },
    'admin-workspaces': { title: t('nav.adminWorkspaces'), description: t('desc.adminWorkspaces') },
    'admin-skills': { title: t('nav.adminSkills'), description: t('desc.adminSkills') },
    skills: { title: t('nav.skills'), description: t('desc.skills') },
    knowledge: { title: t('nav.knowledge'), description: t('desc.knowledge') },
  }
}

export function PortalView({ vm }: { vm: PortalViewModel }) {
  const { t } = useTranslation()
  if (vm.me.isPending) {
    return (
      <Card className="m-8">
        <CardContent>
          <LoadingView />
        </CardContent>
      </Card>
    )
  }

  if (!vm.authenticated) {
    return vm.anonymous ? (
      <AuthView vm={vm} />
    ) : (
      <Card className="m-8">
        <CardContent>
          <ErrorView error={vm.me.error ?? new Error(t('common.actionFailed'))} retry={() => void vm.me.refetch()} />
        </CardContent>
      </Card>
    )
  }

  return (
    <SidebarProvider defaultOpen={false} data-testid="portal-view-container">
      <AuthenticatedPortalView vm={vm} />
    </SidebarProvider>
  )
}

function AuthenticatedPortalView({ vm }: { vm: PortalViewModel }) {
  const { t } = useTranslation()
  const { isMobile } = useSidebar()
  const current = vm.snapshot.data ?? vm.items.find((workspace) => workspace.id === vm.workspaceId)
  const section = sectionCopy(t)[vm.tab]
  const globalSection =
    vm.tab === 'mcp-key' ||
    vm.tab === 'mcp-catalog' ||
    vm.tab === 'admin-mcp-keys' ||
    vm.tab === 'admin-users' ||
    vm.tab === 'admin-workspaces' ||
    vm.tab === 'admin-skills'
  const sectionGroup =
    vm.tab === 'collections' || vm.tab === 'history'
      ? t('group.api')
      : vm.tab === 'design-ui' || vm.tab === 'design-database' || vm.tab === 'design-docs'
        ? t('group.design')
        : globalSection
          ? vm.tab === 'admin-users' || vm.tab === 'admin-workspaces' || vm.tab === 'admin-skills'
            ? t('group.admin')
            : t('group.account')
          : null
  const selectedRequest = vm.tab === 'collections' ? vm.selected : null
  const selectedCommit = vm.tab === 'history' && vm.selectedCommitId ? vm.selectedCommitId : null
  const isProjectsTab = Boolean(vm.workspaceId) && vm.tab === 'projects'
  // The workspace DBDesign takes the whole page: its own floating panels replace the section title.
  const isDbdesignEditor = vm.tab === 'design-database'
  // The Stitchkit editor takes the page the same way, with its floating panels over the canvas.
  const isStitchkitEditor = vm.tab === 'design-ui' && Boolean(vm.designProjectId)
  const fullBleed = isProjectsTab || isDbdesignEditor || isStitchkitEditor
  const pvm = vm.projects
  const activeEpic = isProjectsTab ? (pvm.epicList.find((epic) => epic.id === pvm.selectedEpicId) ?? null) : null
  const activeFlow = isProjectsTab
    ? (pvm.selectedProductFlow.data ?? pvm.productFlowList.find((flow) => flow.id === pvm.selectedFlowId) ?? null)
    : null
  const activeRelease = isProjectsTab
    ? (pvm.selectedRelease.data ?? pvm.releaseList.find((release) => release.id === pvm.selectedReleaseId) ?? null)
    : null
  const activeReportSprint = isProjectsTab ? (pvm.reportSprints.find((sprint) => sprint.id === pvm.reportSprintId) ?? null) : null
  const projectBreadcrumbs = isProjectsTab
    ? buildProjectBreadcrumbs({
        hasActiveProject: Boolean(pvm.activeProject),
        projectMode: pvm.activeProject?.mode ?? 'scrum',
        subTab: pvm.subTab,
        t,
        activeSprintName: pvm.activeSprint?.name ?? null,
        epicViewMode: pvm.epicViewMode,
        activeEpicLabel: activeEpic ? `${activeEpic.key} · ${activeEpic.title}` : null,
        epicDetailTab: pvm.epicDetailTab,
        activeReleaseName: activeRelease?.name ?? null,
        flowBreadcrumbs: pvm.flowBreadcrumbs,
        activeFlowName: activeFlow?.name ?? null,
        reportTab: pvm.reportTab,
        reportSprintName: activeReportSprint?.name ?? null,
      })
    : []
  const hasDetailCrumb = Boolean(selectedRequest || selectedCommit || projectBreadcrumbs.length > 0)

  const handleProjectBreadcrumbAction = (action: ProjectBreadcrumbAction) => {
    if (action.type === 'epicList') pvm.setEpicViewMode('list')
    else if (action.type === 'epicTab') pvm.setEpicDetailTab(action.tab)
    else if (action.type === 'releaseList') pvm.setSelectedReleaseId(null)
    else if (action.type === 'popFlow') pvm.popFlowBreadcrumb(action.index)
    else if (action.type === 'reportTab') pvm.setReportTab(action.tab)
  }

  const showSearch = (!vm.workspaceId && !globalSection) || (Boolean(vm.workspaceId) && vm.tab === 'collections')
  const searchLabel = vm.workspaceId ? t('shell.findRequest') : t('shell.findWorkspace')
  const searchPlaceholder = vm.workspaceId ? t('shell.searchRequestPlaceholder') : t('shell.searchWorkspacesPlaceholder')

  return (
    <>
      <PortalSidebar vm={vm} />
      <SidebarInset className="workspace-content min-w-0">
        <FieldGroup role="banner" className="h-14 flex-row items-center justify-between gap-3 border-b border-border bg-card px-4 md:px-6">
          <FieldGroup className="min-w-0 flex-1 flex-row items-center gap-3">
            <PortalSidebarTrigger
              placement={isMobile ? 'mobile-toolbar' : 'desktop-header'}
              className={isMobile ? 'size-11 shrink-0' : 'size-8 shrink-0 rounded-md'}
            />
            <Separator orientation="vertical" className="h-5" />
            <Breadcrumb className="min-w-0 flex-1 overflow-hidden" data-testid="portal-breadcrumb">
              <BreadcrumbList>
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <BreadcrumbLink asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 max-w-40 justify-start truncate px-2 font-normal"
                      onClick={() => vm.openWorkspace('')}
                      data-testid="breadcrumb-workspaces-link"
                    >
                      {t('auth.brandName')}
                    </Button>
                  </BreadcrumbLink>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:flex" />
                {!vm.workspaceId && !globalSection ? (
                  <BreadcrumbItem>
                    <BreadcrumbPage>{t('shell.workspaces')}</BreadcrumbPage>
                  </BreadcrumbItem>
                ) : !vm.workspaceId ? (
                  <>
                    <BreadcrumbItem>
                      <FieldDescription>{t('group.account')}</FieldDescription>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <BreadcrumbPage>{section.title}</BreadcrumbPage>
                    </BreadcrumbItem>
                  </>
                ) : (
                  <>
                    <BreadcrumbItem>
                      <BreadcrumbLink asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-8 max-w-40 justify-start truncate px-2 font-normal"
                          onClick={() => vm.setTab('overview')}
                          data-testid="breadcrumb-workspace-link"
                        >
                          {current?.name ?? t('shell.workspaceFallback')}
                        </Button>
                      </BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator />
                    {sectionGroup && (
                      <>
                        <BreadcrumbItem className="hidden sm:inline-flex">
                          <FieldDescription>{sectionGroup}</FieldDescription>
                        </BreadcrumbItem>
                        <BreadcrumbSeparator className="hidden sm:flex" />
                      </>
                    )}
                    <BreadcrumbItem>
                      {hasDetailCrumb ? (
                        <BreadcrumbLink asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-8 justify-start px-2 font-normal"
                            onClick={() => {
                              if (selectedRequest) vm.setSelected(null)
                              if (selectedCommit) vm.setSelectedCommitId(null)
                              if (isProjectsTab) {
                                pvm.setEpicViewMode('list')
                                pvm.setSelectedReleaseId(null)
                                pvm.setSubTab('issues')
                              }
                            }}
                            data-testid={
                              selectedCommit
                                ? 'breadcrumb-history-link'
                                : isProjectsTab
                                  ? 'breadcrumb-projects-link'
                                  : 'breadcrumb-collections-link'
                            }
                          >
                            {section.title}
                          </Button>
                        </BreadcrumbLink>
                      ) : (
                        <BreadcrumbPage>{section.title}</BreadcrumbPage>
                      )}
                    </BreadcrumbItem>
                    {projectBreadcrumbs.map((crumb, index) => {
                      const isLast = index === projectBreadcrumbs.length - 1
                      const action = crumb.action
                      return (
                        <Fragment key={crumb.id}>
                          <BreadcrumbSeparator />
                          <BreadcrumbItem>
                            {isLast ? (
                              <BreadcrumbPage className="max-w-56 truncate">{crumb.label}</BreadcrumbPage>
                            ) : action ? (
                              <BreadcrumbLink asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-8 max-w-52 justify-start truncate px-2 font-normal"
                                  onClick={() => handleProjectBreadcrumbAction(action)}
                                  data-testid={crumb.testId}
                                >
                                  {crumb.label}
                                </Button>
                              </BreadcrumbLink>
                            ) : (
                              <FieldDescription className="max-w-52 truncate">{crumb.label}</FieldDescription>
                            )}
                          </BreadcrumbItem>
                        </Fragment>
                      )
                    })}
                    {selectedRequest && (
                      <>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem>
                          <BreadcrumbPage>{selectedRequest.name}</BreadcrumbPage>
                        </BreadcrumbItem>
                      </>
                    )}
                    {selectedCommit && (
                      <>
                        <BreadcrumbSeparator />
                        <BreadcrumbItem>
                          <BreadcrumbPage className="max-w-56 truncate">
                            {vm.selectedCommitDetail.data?.message ?? selectedCommit.slice(0, 7)}
                          </BreadcrumbPage>
                        </BreadcrumbItem>
                      </>
                    )}
                  </>
                )}
              </BreadcrumbList>
            </Breadcrumb>
          </FieldGroup>
          {!isMobile && showSearch && (
            <FieldGroup className="relative w-64 shrink-0 gap-0">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="portal-search-input-desktop"
                aria-label={searchLabel}
                placeholder={searchPlaceholder}
                className="h-9 bg-background pl-9 text-sm/5"
                value={vm.search}
                onChange={(event) => vm.setSearch(event.target.value)}
                data-testid="portal-search-input"
              />
            </FieldGroup>
          )}
        </FieldGroup>

        {vm.workspaceId && (
          <WorkspaceTabs
            tabs={vm.workspaceTabs.map((tab) => ({ tab, title: sectionCopy(t)[tab].title }))}
            active={vm.tab}
            onSelect={vm.setTab}
            onClose={vm.closeTab}
          />
        )}

        <FieldGroup
          role="main"
          className={fullBleed ? 'min-w-0 flex-1 gap-0 bg-background' : 'min-w-0 flex-1 bg-background p-4 md:p-6 lg:p-8'}
        >
          <FieldGroup className={fullBleed ? 'min-w-0 flex-1' : 'w-full min-w-0 gap-6 pt-6'}>
            {/* Workspace pages name themselves in the tab bar, so only account pages keep this heading. */}
            {!fullBleed && !vm.workspaceId && (
              <FieldGroup className="flex-row flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
                <FieldGroup className="min-w-0 flex-1 gap-1.5">
                  <FieldTitle role="heading" aria-level={1} className="text-2xl/8 font-medium tracking-tight">
                    {vm.workspaceId || globalSection ? section.title : t('shell.workspaces')}
                  </FieldTitle>
                  <FieldDescription className="max-w-2xl text-sm/5 text-muted-foreground">
                    {vm.workspaceId || globalSection ? section.description : t('shell.openWorkspaceDescription')}
                  </FieldDescription>
                </FieldGroup>
                {!vm.workspaceId && !globalSection && (
                  <Button
                    className="h-11 shrink-0 cursor-pointer md:h-10"
                    onClick={() => vm.setCreateOpen(true)}
                    data-testid="workspace-create-button"
                  >
                    {t('shell.newWorkspace')}
                  </Button>
                )}
              </FieldGroup>
            )}

            {isMobile && showSearch && (
              <Field className="gap-2">
                <FieldLabel htmlFor="portal-search-input-mobile" className="text-sm/5 font-medium">
                  {searchLabel}
                </FieldLabel>
                <FieldGroup className="relative gap-0">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  />
                  <Input
                    id="portal-search-input-mobile"
                    placeholder={searchPlaceholder}
                    className="h-11 bg-card pl-9"
                    value={vm.search}
                    onChange={(event) => vm.setSearch(event.target.value)}
                    data-testid="portal-search-input"
                  />
                </FieldGroup>
              </Field>
            )}

            {vm.workspaceId || globalSection ? (
              <WorkspaceView vm={vm} />
            ) : vm.workspaces.isPending ? (
              <LoadingView />
            ) : vm.workspaces.error ? (
              <ErrorView error={vm.workspaces.error} retry={() => void vm.workspaces.refetch()} />
            ) : !vm.items.length ? (
              <EmptyView title={t('empty.noWorkspacesTitle')} description={t('empty.noWorkspacesDescription')} />
            ) : (
              <WorkspaceDirectoryView vm={vm} />
            )}
          </FieldGroup>
        </FieldGroup>
      </SidebarInset>

      <Dialog open={vm.createOpen} onOpenChange={vm.setCreateOpen}>
        <DialogContent data-testid="workspace-create-dialog">
          <DialogHeader>
            <DialogTitle>{t('dialog.createTitle')}</DialogTitle>
            <DialogDescription>{t('dialog.createDescription')}</DialogDescription>
          </DialogHeader>
          <Field>
            <FieldLabel htmlFor="workspace-name">{t('dialog.nameLabel')}</FieldLabel>
            <Input
              id="workspace-name"
              value={vm.name}
              maxLength={120}
              onChange={(event) => vm.setName(event.target.value)}
              data-testid="workspace-name-input"
            />
          </Field>
          {vm.create.error && <ErrorView error={vm.create.error} />}
          <DialogFooter>
            <Button variant="outline" onClick={() => vm.setCreateOpen(false)} data-testid="workspace-cancel-button">
              {t('common.cancel')}
            </Button>
            <Button
              disabled={!vm.name.trim() || vm.create.isPending}
              onClick={() => vm.create.mutate()}
              data-testid="workspace-save-button"
            >
              {vm.create.isPending ? t('common.creating') : t('dialog.createAction')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
