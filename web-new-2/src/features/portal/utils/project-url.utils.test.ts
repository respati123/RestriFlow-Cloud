import { describe, expect, it } from 'vitest'
import { buildProjectBreadcrumbs, buildProjectUrlSearch, readProjectUrlState } from './project-url.utils'

describe('project-url.utils', () => {
  it('parses defaults and validates allowlists', () => {
    expect(readProjectUrlState('')).toEqual({
      view: 'issues',
      epicRef: null,
      epicTab: 'spec',
      epicRail: 'pipeline',
      flowId: null,
      reportTab: 'burndown',
      reportSprintId: null,
      releaseId: null,
      projectId: null,
      issueId: null,
    })

    expect(readProjectUrlState('?view=invalid&epic=AUTH-001&tab=bogus&rail=other&flow=f1&report=bad&sprint=s1&release=r1')).toEqual({
      view: 'issues',
      epicRef: null,
      epicTab: 'spec',
      epicRail: 'pipeline',
      flowId: null,
      reportTab: 'burndown',
      reportSprintId: null,
      releaseId: null,
      projectId: null,
      issueId: null,
    })

    expect(readProjectUrlState('?view=specs&epic=AUTH-001&tab=design&rail=criteria')).toEqual({
      view: 'specs',
      epicRef: 'AUTH-001',
      epicTab: 'design',
      epicRail: 'criteria',
      flowId: null,
      reportTab: 'burndown',
      reportSprintId: null,
      releaseId: null,
      projectId: null,
      issueId: null,
    })

    expect(readProjectUrlState('?view=productFlow&flow=flow-123')).toEqual({
      view: 'productFlow',
      epicRef: null,
      epicTab: 'spec',
      epicRail: 'pipeline',
      flowId: 'flow-123',
      reportTab: 'burndown',
      reportSprintId: null,
      releaseId: null,
      projectId: null,
      issueId: null,
    })

    expect(readProjectUrlState('?view=reports&report=velocity&sprint=s2')).toEqual({
      view: 'reports',
      epicRef: null,
      epicTab: 'spec',
      epicRail: 'pipeline',
      flowId: null,
      reportTab: 'velocity',
      reportSprintId: 's2',
      releaseId: null,
      projectId: null,
      issueId: null,
    })

    expect(readProjectUrlState('?view=releases&release=rel-7')).toEqual({
      view: 'releases',
      epicRef: null,
      epicTab: 'spec',
      epicRail: 'pipeline',
      flowId: null,
      reportTab: 'burndown',
      reportSprintId: null,
      releaseId: 'rel-7',
      projectId: null,
      issueId: null,
    })
  })

  it('builds minimal clean query strings', () => {
    expect(
      buildProjectUrlSearch({
        view: 'issues',
        epicRef: 'AUTH-001',
        epicTab: 'design',
        epicRail: 'criteria',
        flowId: 'flow-1',
        reportTab: 'velocity',
        reportSprintId: 's1',
        releaseId: 'r1',
        projectId: null,
        issueId: null,
      }),
    ).toBe('')

    expect(
      buildProjectUrlSearch({
        view: 'specs',
        epicRef: null,
        epicTab: 'spec',
        epicRail: 'pipeline',
        flowId: null,
        reportTab: 'burndown',
        reportSprintId: null,
        releaseId: null,
        projectId: null,
        issueId: null,
      }),
    ).toBe('?view=specs')

    expect(
      buildProjectUrlSearch({
        view: 'specs',
        epicRef: 'AUTH-001',
        epicTab: 'tickets',
        epicRail: 'discussion',
        flowId: null,
        reportTab: 'burndown',
        reportSprintId: null,
        releaseId: null,
        projectId: null,
        issueId: null,
      }),
    ).toBe('?view=specs&epic=AUTH-001&tab=tickets&rail=discussion')

    expect(
      buildProjectUrlSearch({
        view: 'productFlow',
        epicRef: null,
        epicTab: 'spec',
        epicRail: 'pipeline',
        flowId: 'flow-abc',
        reportTab: 'burndown',
        reportSprintId: null,
        releaseId: null,
        projectId: null,
        issueId: null,
      }),
    ).toBe('?view=productFlow&flow=flow-abc')

    expect(
      buildProjectUrlSearch({
        view: 'reports',
        epicRef: null,
        epicTab: 'spec',
        epicRail: 'pipeline',
        flowId: null,
        reportTab: 'burndown',
        reportSprintId: 's-9',
        releaseId: null,
        projectId: null,
        issueId: null,
      }),
    ).toBe('?view=reports&sprint=s-9')

    expect(
      buildProjectUrlSearch({
        view: 'reports',
        epicRef: null,
        epicTab: 'spec',
        epicRail: 'pipeline',
        flowId: null,
        reportTab: 'flow',
        reportSprintId: 's-9',
        releaseId: null,
        projectId: null,
        issueId: null,
      }),
    ).toBe('?view=reports&report=flow')

    expect(
      buildProjectUrlSearch({
        view: 'releases',
        epicRef: null,
        epicTab: 'spec',
        epicRail: 'pipeline',
        flowId: null,
        reportTab: 'burndown',
        reportSprintId: null,
        releaseId: 'rel-9',
        projectId: null,
        issueId: null,
      }),
    ).toBe('?view=releases&release=rel-9')
  })

  it('builds project sub-menu breadcrumbs for every section and detail level', () => {
    const t = (key: string) => key

    expect(
      buildProjectBreadcrumbs({ hasActiveProject: false, projectMode: 'scrum', subTab: 'issues', t }),
    ).toEqual([])

    for (const subTab of ['issues', 'backlog', 'timeline', 'settings'] as const) {
      expect(buildProjectBreadcrumbs({ hasActiveProject: true, projectMode: 'scrum', subTab, t })).toEqual([
        { id: subTab, label: `projects.tabs.${subTab}` },
      ])
    }

    expect(
      buildProjectBreadcrumbs({
        hasActiveProject: true,
        projectMode: 'scrum',
        subTab: 'board',
        activeSprintName: 'Sprint 4',
        t,
      }),
    ).toEqual([
      { id: 'board', label: 'projects.tabs.activeSprint' },
      { id: 'board-sprint', label: 'Sprint 4' },
    ])

    expect(
      buildProjectBreadcrumbs({
        hasActiveProject: true,
        projectMode: 'kanban',
        subTab: 'board',
        activeSprintName: 'Ignored',
        t,
      }),
    ).toEqual([{ id: 'board', label: 'projects.tabs.board' }])

    expect(
      buildProjectBreadcrumbs({
        hasActiveProject: true,
        projectMode: 'scrum',
        subTab: 'releases',
        activeReleaseName: 'v2.1.0',
        t,
      }),
    ).toEqual([
      {
        id: 'releases',
        label: 'projects.tabs.releases',
        action: { type: 'releaseList' },
        testId: 'breadcrumb-project-releases-link',
      },
      { id: 'release-detail', label: 'v2.1.0' },
    ])

    expect(
      buildProjectBreadcrumbs({
        hasActiveProject: true,
        projectMode: 'scrum',
        subTab: 'specs',
        epicViewMode: 'detail',
        activeEpicLabel: 'AUTH-1 · OAuth',
        epicDetailTab: 'design',
        t,
      }),
    ).toEqual([
      {
        id: 'specs',
        label: 'projects.tabs.specs',
        action: { type: 'epicList' },
        testId: 'breadcrumb-project-specs-link',
      },
      {
        id: 'spec-epic',
        label: 'AUTH-1 · OAuth',
        action: { type: 'epicTab', tab: 'spec' },
        testId: 'breadcrumb-project-epic-link',
      },
      { id: 'spec-tab', label: 'projects.epicTabs.design' },
    ])

    expect(
      buildProjectBreadcrumbs({
        hasActiveProject: true,
        projectMode: 'scrum',
        subTab: 'productFlow',
        flowBreadcrumbs: [{ id: 'f1', name: 'Checkout' }],
        activeFlowName: 'Payment Auth',
        t,
      }),
    ).toEqual([
      { id: 'productFlow', label: 'projects.tabs.productFlow' },
      {
        id: 'flow-f1-0',
        label: 'Checkout',
        action: { type: 'popFlow', index: 0 },
        testId: 'breadcrumb-project-flow-0',
      },
      { id: 'flow-current', label: 'Payment Auth' },
    ])

    expect(
      buildProjectBreadcrumbs({
        hasActiveProject: true,
        projectMode: 'scrum',
        subTab: 'reports',
        reportTab: 'velocity',
        t,
      }),
    ).toEqual([
      {
        id: 'reports',
        label: 'projects.tabs.reports',
        action: { type: 'reportTab', tab: 'burndown' },
        testId: 'breadcrumb-project-reports-link',
      },
      { id: 'report-velocity', label: 'projects.reports.tabs.velocity' },
    ])

    expect(
      buildProjectBreadcrumbs({
        hasActiveProject: true,
        projectMode: 'scrum',
        subTab: 'reports',
        reportTab: 'burndown',
        reportSprintName: 'Sprint 4',
        t,
      }),
    ).toEqual([
      { id: 'reports', label: 'projects.tabs.reports' },
      { id: 'report-burndown', label: 'projects.reports.tabs.burndown' },
      { id: 'report-sprint', label: 'Sprint 4' },
    ])
  })

  it('keeps the project and the issue a notification names', () => {
    expect(readProjectUrlState('?project=p2&issue=i9')).toMatchObject({ projectId: 'p2', issueId: 'i9' })
    expect(buildProjectUrlSearch({ ...readProjectUrlState(''), projectId: 'p2', issueId: 'i9' })).toBe('?project=p2&issue=i9')
  })
})
