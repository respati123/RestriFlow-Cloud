import type { ProjectMode, ProjectReportTab } from '../models/portal.model'
import type { ProjectSubTab } from './project-issues.utils'

export type EpicDetailTab = 'spec' | 'criteria' | 'design' | 'contract' | 'tickets'
export type EpicRailTab = 'pipeline' | 'criteria' | 'discussion'

export type ProjectBreadcrumbAction =
  | { type: 'epicList' }
  | { type: 'epicTab'; tab: EpicDetailTab }
  | { type: 'releaseList' }
  | { type: 'popFlow'; index: number }
  | { type: 'reportTab'; tab: ProjectReportTab }

export interface ProjectBreadcrumbCrumb {
  id: string
  label: string
  testId?: string
  action?: ProjectBreadcrumbAction
}

export interface ProjectBreadcrumbInput {
  hasActiveProject: boolean
  projectMode: ProjectMode
  subTab: ProjectSubTab
  t: (key: string) => string
  activeSprintName?: string | null
  epicViewMode?: 'list' | 'detail'
  activeEpicLabel?: string | null
  epicDetailTab?: EpicDetailTab
  activeReleaseName?: string | null
  flowBreadcrumbs?: Array<{ id: string; name: string }>
  activeFlowName?: string | null
  reportTab?: ProjectReportTab
  reportSprintName?: string | null
}

export interface ProjectUrlState {
  view: ProjectSubTab
  epicRef: string | null
  epicTab: EpicDetailTab
  epicRail: EpicRailTab
  flowId: string | null
  reportTab: ProjectReportTab
  reportSprintId: string | null
  releaseId: string | null
  // Which project and which issue are open. A notification links to both.
  projectId: string | null
  issueId: string | null
}

const VALID_VIEWS = new Set<ProjectSubTab>([
  'issues',
  'board',
  'backlog',
  'specs',
  'productFlow',
  'timeline',
  'reports',
  'releases',
  'settings',
])

const VALID_EPIC_TABS = new Set<EpicDetailTab>([
  'spec',
  'criteria',
  'design',
  'contract',
  'tickets',
])

const VALID_RAIL_TABS = new Set<EpicRailTab>([
  'pipeline',
  'criteria',
  'discussion',
])

const VALID_REPORT_TABS = new Set<ProjectReportTab>([
  'burndown',
  'velocity',
  'flow',
])

export function readProjectUrlState(search: string): ProjectUrlState {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const rawView = params.get('view') as ProjectSubTab | null
  const rawEpic = params.get('epic')?.trim() || null
  const rawTab = params.get('tab') as EpicDetailTab | null
  const rawRail = params.get('rail') as EpicRailTab | null
  const rawFlow = params.get('flow')?.trim() || null
  const rawReport = params.get('report') as ProjectReportTab | null
  const rawReportSprint = params.get('sprint')?.trim() || null
  const rawRelease = params.get('release')?.trim() || null
  const rawProject = params.get('project')?.trim() || null
  const rawIssue = params.get('issue')?.trim() || null

  const view: ProjectSubTab = rawView && VALID_VIEWS.has(rawView) ? rawView : 'issues'
  const epicTab: EpicDetailTab = rawTab && VALID_EPIC_TABS.has(rawTab) ? rawTab : 'spec'
  const epicRail: EpicRailTab = rawRail && VALID_RAIL_TABS.has(rawRail) ? rawRail : 'pipeline'
  const reportTab: ProjectReportTab = rawReport && VALID_REPORT_TABS.has(rawReport) ? rawReport : 'burndown'

  return {
    view,
    epicRef: view === 'specs' ? rawEpic : null,
    epicTab,
    epicRail,
    flowId: view === 'productFlow' ? rawFlow : null,
    reportTab: view === 'reports' ? reportTab : 'burndown',
    reportSprintId: view === 'reports' ? rawReportSprint : null,
    releaseId: view === 'releases' ? rawRelease : null,
    projectId: rawProject,
    issueId: rawIssue,
  }
}

export function buildProjectUrlSearch(state: ProjectUrlState): string {
  const params = new URLSearchParams()
  if (state.projectId) params.set('project', state.projectId)
  if (state.issueId) params.set('issue', state.issueId)
  if (state.view !== 'issues') {
    params.set('view', state.view)
  }
  if (state.view === 'specs' && state.epicRef) {
    params.set('epic', state.epicRef)
    if (state.epicTab !== 'spec') params.set('tab', state.epicTab)
    if (state.epicRail !== 'pipeline') params.set('rail', state.epicRail)
  }
  if (state.view === 'productFlow' && state.flowId) {
    params.set('flow', state.flowId)
  }
  if (state.view === 'reports') {
    if (state.reportTab !== 'burndown') params.set('report', state.reportTab)
    if (state.reportTab === 'burndown' && state.reportSprintId) {
      params.set('sprint', state.reportSprintId)
    }
  }
  if (state.view === 'releases' && state.releaseId) {
    params.set('release', state.releaseId)
  }
  const encoded = params.toString()
  return encoded ? `?${encoded}` : ''
}

const SUB_TAB_LABEL_KEY: Record<ProjectSubTab, string> = {
  issues: 'projects.tabs.issues',
  board: 'projects.tabs.board',
  backlog: 'projects.tabs.backlog',
  releases: 'projects.tabs.releases',
  specs: 'projects.tabs.specs',
  productFlow: 'projects.tabs.productFlow',
  timeline: 'projects.tabs.timeline',
  reports: 'projects.tabs.reports',
  settings: 'projects.tabs.settings',
}

const EPIC_TAB_LABEL_KEY: Record<EpicDetailTab, string> = {
  spec: 'projects.epicTabs.spec',
  criteria: 'projects.epicTabs.criteria',
  design: 'projects.epicTabs.design',
  contract: 'projects.epicTabs.contract',
  tickets: 'projects.epicTabs.tickets',
}

const REPORT_TAB_LABEL_KEY: Record<ProjectReportTab, string> = {
  burndown: 'projects.reports.tabs.burndown',
  velocity: 'projects.reports.tabs.velocity',
  flow: 'projects.reports.tabs.flow',
}

/**
 * Builds the project sub-menu and nested detail breadcrumbs for the portal header.
 */
export function buildProjectBreadcrumbs(input: ProjectBreadcrumbInput): ProjectBreadcrumbCrumb[] {
  if (!input.hasActiveProject) return []

  const { subTab, projectMode, t } = input
  if (subTab === 'board') {
    const baseLabel = t(projectMode === 'scrum' ? 'projects.tabs.activeSprint' : SUB_TAB_LABEL_KEY.board)
    const crumbs: ProjectBreadcrumbCrumb[] = [{ id: 'board', label: baseLabel }]
    if (projectMode === 'scrum' && input.activeSprintName) {
      crumbs.push({ id: 'board-sprint', label: input.activeSprintName })
    }
    return crumbs
  }

  if (subTab === 'releases') {
    if (!input.activeReleaseName) return [{ id: 'releases', label: t(SUB_TAB_LABEL_KEY.releases) }]
    return [
      {
        id: 'releases',
        label: t(SUB_TAB_LABEL_KEY.releases),
        action: { type: 'releaseList' },
        testId: 'breadcrumb-project-releases-link',
      },
      { id: 'release-detail', label: input.activeReleaseName },
    ]
  }

  if (subTab === 'specs') {
    if (input.epicViewMode !== 'detail' || !input.activeEpicLabel) {
      return [{ id: 'specs', label: t(SUB_TAB_LABEL_KEY.specs) }]
    }
    const activeTab = input.epicDetailTab ?? 'spec'
    return [
      {
        id: 'specs',
        label: t(SUB_TAB_LABEL_KEY.specs),
        action: { type: 'epicList' },
        testId: 'breadcrumb-project-specs-link',
      },
      {
        id: 'spec-epic',
        label: input.activeEpicLabel,
        ...(activeTab !== 'spec'
          ? { action: { type: 'epicTab', tab: 'spec' } as const, testId: 'breadcrumb-project-epic-link' }
          : {}),
      },
      { id: 'spec-tab', label: t(EPIC_TAB_LABEL_KEY[activeTab]) },
    ]
  }

  if (subTab === 'productFlow') {
    if (!input.activeFlowName) return [{ id: 'productFlow', label: t(SUB_TAB_LABEL_KEY.productFlow) }]
    const parentCrumbs = (input.flowBreadcrumbs ?? []).map<ProjectBreadcrumbCrumb>((flow, index) => ({
      id: `flow-${flow.id}-${index}`,
      label: flow.name,
      action: { type: 'popFlow', index },
      testId: `breadcrumb-project-flow-${index}`,
    }))
    return [
      { id: 'productFlow', label: t(SUB_TAB_LABEL_KEY.productFlow) },
      ...parentCrumbs,
      { id: 'flow-current', label: input.activeFlowName },
    ]
  }

  if (subTab === 'reports') {
    const activeReport = input.reportTab ?? (projectMode === 'kanban' ? 'flow' : 'burndown')
    const crumbs: ProjectBreadcrumbCrumb[] = [
      {
        id: 'reports',
        label: t(SUB_TAB_LABEL_KEY.reports),
        ...(projectMode === 'scrum' && activeReport !== 'burndown'
          ? { action: { type: 'reportTab', tab: 'burndown' } as const, testId: 'breadcrumb-project-reports-link' }
          : {}),
      },
      { id: `report-${activeReport}`, label: t(REPORT_TAB_LABEL_KEY[activeReport]) },
    ]
    if (activeReport === 'burndown' && input.reportSprintName) {
      crumbs.push({ id: 'report-sprint', label: input.reportSprintName })
    }
    return crumbs
  }

  return [{ id: subTab, label: t(SUB_TAB_LABEL_KEY[subTab]) }]
}
