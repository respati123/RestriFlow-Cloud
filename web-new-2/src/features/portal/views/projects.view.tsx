import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ProjectPane, ProjectShell, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import type { MemberOption } from '../models/portal.model'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import { useProjectShortcuts } from '../hooks/use-project-shortcuts'
import { ProjectBacklogView } from './project-backlog.view'
import { ProjectBoardView } from './project-board.view'
import { ProjectCommandBar } from './project-command-bar.view'
import { CloseSprintDialog, CreateIssueDialog, CreateSprintDialog } from './project-dialogs.view'
import { ProjectFlowsView } from './project-flows.view'
import { ProjectIssueDetailView } from './project-issue-detail.view'
import { ProjectIssuesView } from './project-issues.view'
import { ProjectReleasesView } from './project-releases.view'
import { ProjectReportsView } from './project-reports.view'
import { ProjectSettingsView } from './project-settings.view'
import { ProjectSpecsView } from './project-specs.view'
import { ProjectSubSidebar } from './project-sub-sidebar.view'
import { ProjectTimelineView } from './project-timeline.view'
import { BoardSkeleton, EmptyView, ErrorView, RowsSkeleton } from './state.view'

export function ProjectsView({ vm }: { vm: PortalViewModel }) {
  const { t } = useTranslation()
  const pvm = vm.projects
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const members: MemberOption[] = (vm.team.members.data?.pages.flatMap(page => page.items) ?? []).map(m => ({
    id: m.id,
    email: m.email,
  }))

  const activeMode = pvm.activeProject?.mode ?? 'scrum'
  const modalOpen = Boolean(pvm.selectedIssueId || pvm.createIssueOpen || pvm.createSprintOpen || pvm.closingSprintId)

  useProjectShortcuts({
    activeMode,
    modalOpen,
    commandBarOpen: pvm.commandBarOpen,
    canEdit: pvm.canEdit,
    searchInputRef,
    onToggleCommandBar: () => pvm.setCommandBarOpen(open => !open),
    onNavigateTab: targetTab => {
      if (targetTab === 'specs') pvm.setEpicViewMode('list')
      pvm.setSubTab(targetTab)
    },
    onCreateIssue: () => pvm.openCreateIssue({ type: 'task' }),
  })

  // The shell needs the project (name, key, mode), so it waits; the skeleton keeps the same sidebar and content layout.
  if (pvm.projects.isPending) {
    return (
      <ProjectShell>
        <ProjectPane className="hidden w-[232px] shrink-0 border-r border-border bg-card p-3 lg:block">
          <RowsSkeleton rows={7} testId="project-sidebar-loading" />
        </ProjectPane>
        <ProjectPane className="min-w-0 flex-1 p-4 md:p-6">
          <BoardSkeleton />
        </ProjectPane>
      </ProjectShell>
    )
  }
  if (pvm.projects.error) {
    return (
      <ProjectPane className="p-6">
        <ErrorView error={pvm.projects.error} retry={() => void pvm.projects.refetch()} />
      </ProjectPane>
    )
  }
  if (!pvm.activeProject) {
    return (
      <ProjectPane className="p-6">
        <EmptyView title={t('projects.noProjectsTitle')} description={t('projects.noProjectsDescription')} />
      </ProjectPane>
    )
  }

  const project = pvm.activeProject

  return (
    <>
      <ProjectShell data-testid="projects-view-container">
        <ProjectSubSidebar vm={pvm} project={project} />

        <ProjectPane className="min-w-0 flex-1 p-4 md:p-6">
          <ProjectStack className="gap-4">
            {project.productGoal && (
              <ProjectText className="text-xs text-muted-foreground" data-testid="project-goal-banner">
                {t('projects.productGoalPrefix', { goal: project.productGoal })}
              </ProjectText>
            )}

            {pvm.subTab === 'issues' && (
              <ProjectIssuesView vm={pvm} members={members} searchInputRef={searchInputRef} />
            )}

            {pvm.subTab === 'board' && (
              <ProjectBoardView vm={pvm} project={project} members={members} searchInputRef={searchInputRef} />
            )}

            {pvm.subTab === 'backlog' && project.mode === 'scrum' && (
              <ProjectBacklogView vm={pvm} members={members} searchInputRef={searchInputRef} />
            )}

            {pvm.subTab === 'specs' && (
              <ProjectSpecsView vm={pvm} members={members} />
            )}

            {pvm.subTab === 'productFlow' && (
              <ProjectFlowsView vm={pvm} apiTree={vm.snapshot.data?.tree} />
            )}

            {pvm.subTab === 'timeline' && (
              <ProjectTimelineView vm={pvm} members={members} />
            )}

            {pvm.subTab === 'reports' && (
              <ProjectReportsView vm={pvm} />
            )}

            {pvm.subTab === 'releases' && (
              <ProjectReleasesView vm={pvm} />
            )}

            {pvm.subTab === 'settings' && (
              <ProjectSettingsView vm={pvm} project={project} members={members} />
            )}
          </ProjectStack>
        </ProjectPane>
      </ProjectShell>

      <ProjectCommandBar vm={pvm} />
      <CreateIssueDialog vm={pvm} />
      <CreateSprintDialog vm={pvm} />
      <CloseSprintDialog vm={pvm} />
      <ProjectIssueDetailView vm={pvm} members={members} />
    </>
  )
}
