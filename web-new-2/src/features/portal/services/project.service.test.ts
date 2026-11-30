import { afterEach, expect, it, vi } from 'vitest'
import { projectService } from './project.service'

afterEach(() => vi.unstubAllGlobals())

it('reads workspace projects from the data envelope', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { projects: [{ id: 'p1', key: 'PAY', mode: 'scrum' }] } })))
  vi.stubGlobal('fetch', fetcher)

  const projects = await projectService.projects('w1')
  expect(projects).toEqual([{ id: 'p1', key: 'PAY', mode: 'scrum' }])
  expect(fetcher.mock.calls[0][0]).toBe('/api/workspaces/w1/projects')
})

it('reads backlog sprints and paginated backlog items', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            sprints: [{ id: 's1', name: 'Sprint 1', status: 'active', issues: [] }],
            backlog: { items: [{ id: 'i1', key: 'PAY-1', title: 'Login' }], nextCursor: 'c2' },
          },
        }),
      ),
    ),
  )

  const result = await projectService.backlog('w1', 'p1')
  expect(result.sprints).toHaveLength(1)
  expect(result.backlog).toEqual({ items: [{ id: 'i1', key: 'PAY-1', title: 'Login' }], nextCursor: 'c2' })
})

it('posts sprint start and close actions to the sprint endpoints', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { sprint: { id: 's1', status: 'closed' } } })))
  vi.stubGlobal('fetch', fetcher)

  await projectService.startSprint('w1', 'p1', 's1')
  await projectService.closeSprint('w1', 'p1', 's1', 'backlog')

  expect(fetcher.mock.calls[0][0]).toBe('/api/workspaces/w1/projects/p1/sprints/s1/start')
  expect(fetcher.mock.calls[0][1].method).toBe('POST')
  expect(fetcher.mock.calls[1][0]).toBe('/api/workspaces/w1/projects/p1/sprints/s1/close')
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ carryTo: 'backlog' })
})

it('calls readiness override, dependencies, disciplines, and wip limit endpoints with expected payloads', async () => {
  const fetcher = vi.fn().mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          data: {
            ticket: { issue: { id: 'i1' } },
            dependsOn: ['i2'],
            member: { userId: 'u1', disciplines: ['pm'] },
            limits: [{ status: 'in_progress', limit: 2 }],
          },
        }),
      ),
  )
  vi.stubGlobal('fetch', fetcher)

  await projectService.setReadinessOverride('w1', 'p1', 'AUTH-001-BE-1', 'Approved early')
  await projectService.clearReadinessOverride('w1', 'p1', 'AUTH-001-BE-1')
  await projectService.setTicketDependencies('w1', 'p1', 'AUTH-001-BE-1', ['AUTH-001-BE-0'])
  await projectService.assignProjectMember('w1', 'p1', 'u1', ['pm', 'tech_lead'])
  await projectService.setWipLimit('w1', 'p1', 'in_progress', 2)

  expect(fetcher.mock.calls[0][0]).toBe('/api/workspaces/w1/projects/p1/issues/AUTH-001-BE-1/readiness-override')
  expect(fetcher.mock.calls[0][1].method).toBe('POST')
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ reason: 'Approved early' })

  expect(fetcher.mock.calls[1][1].method).toBe('DELETE')

  expect(fetcher.mock.calls[2][0]).toBe('/api/workspaces/w1/projects/p1/issues/AUTH-001-BE-1/dependencies')
  expect(fetcher.mock.calls[2][1].method).toBe('PUT')
  expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual({ refs: ['AUTH-001-BE-0'] })

  expect(fetcher.mock.calls[3][0]).toBe('/api/workspaces/w1/projects/p1/members')
  expect(JSON.parse(fetcher.mock.calls[3][1].body)).toEqual({ userId: 'u1', disciplines: ['pm', 'tech_lead'] })

  expect(fetcher.mock.calls[4][0]).toBe('/api/workspaces/w1/projects/p1/wip-limits/in_progress')
  expect(JSON.parse(fetcher.mock.calls[4][1].body)).toEqual({ limit: 2 })
})

it('calls product flow list, read, create, update, and delete endpoints', async () => {
  const fetcher = vi.fn().mockImplementation(
    async () =>
      new Response(
        JSON.stringify({
          data: {
            flows: [{ id: 'f1', name: 'Auth E2E', version: 1 }],
            flow: { id: 'f1', name: 'Auth E2E', version: 2, nodes: [], edges: [] },
          },
        }),
      ),
  )
  vi.stubGlobal('fetch', fetcher)

  await projectService.productFlows('w1', 'p1')
  await projectService.productFlow('w1', 'p1', 'f1')
  await projectService.createProductFlow('w1', 'p1', { name: 'Auth E2E', nodes: [], edges: [] })
  await projectService.updateProductFlow('w1', 'p1', 'f1', { version: 1, name: 'Auth E2E', nodes: [], edges: [] })
  await projectService.deleteProductFlow('w1', 'p1', 'f1')

  expect(fetcher.mock.calls[0][0]).toBe('/api/workspaces/w1/projects/p1/product-flows')
  expect(fetcher.mock.calls[1][0]).toBe('/api/workspaces/w1/projects/p1/product-flows/f1')
  expect(fetcher.mock.calls[2][1].method).toBe('POST')
  expect(fetcher.mock.calls[3][1].method).toBe('PATCH')
  expect(JSON.parse(fetcher.mock.calls[3][1].body)).toMatchObject({ version: 1, name: 'Auth E2E' })
  expect(fetcher.mock.calls[4][1].method).toBe('DELETE')
})

it('calls issue comment list, add, and resolve endpoints', async () => {
  const fetcher = vi
    .fn()
    .mockImplementation(async () => new Response(JSON.stringify({ data: { comments: [], comment: { id: 'c1', body: 'Hello @alex' } } })))
  vi.stubGlobal('fetch', fetcher)

  await projectService.issueComments('w1', 'task', 'i1')
  await projectService.addIssueComment('w1', 'task', 'i1', { body: 'Hello @alex', mentionIds: ['u2'] })
  await projectService.resolveIssueComment('w1', 'c1')

  expect(fetcher.mock.calls[0][0]).toBe('/api/workspaces/w1/planning/task/i1/comments')
  expect(fetcher.mock.calls[1][0]).toBe('/api/workspaces/w1/planning/task/i1/comments')
  expect(fetcher.mock.calls[1][1].method).toBe('POST')
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ body: 'Hello @alex', mentionIds: ['u2'] })
  expect(fetcher.mock.calls[2][0]).toBe('/api/workspaces/w1/planning/comments/c1/resolve')
  expect(fetcher.mock.calls[2][1].method).toBe('POST')
})

it('reads every issue page for the timeline and stops at the page cap', async () => {
  const page = (id: string, nextCursor: string | null) =>
    new Response(JSON.stringify({ data: { issues: [{ id }] }, meta: nextCursor ? { nextCursor } : {} }))
  const fetcher = vi.fn().mockResolvedValueOnce(page('i1', 'c2')).mockResolvedValueOnce(page('i2', null))
  vi.stubGlobal('fetch', fetcher)

  expect((await projectService.allIssues('w1', 'p1')).map((issue) => issue.id)).toEqual(['i1', 'i2'])
  expect(fetcher.mock.calls[1][0]).toBe('/api/workspaces/w1/projects/p1/issues?cursor=c2')

  const endless = vi.fn().mockImplementation(async () => page('again', 'more'))
  vi.stubGlobal('fetch', endless)
  expect(await projectService.allIssues('w1', 'p1', 3)).toHaveLength(3)
  expect(endless).toHaveBeenCalledTimes(3)
})

it('calls sprint burndown, sprint report, velocity, and flow metrics endpoints', async () => {
  const fetcher = vi.fn().mockImplementation(async () => new Response(JSON.stringify({ data: { ok: true } })))
  vi.stubGlobal('fetch', fetcher)

  await projectService.sprintBurndown('w1', 'p1', 's1')
  await projectService.sprintReport('w1', 'p1', 's1')
  await projectService.velocity('w1', 'p1', 12)
  await projectService.flowMetrics('w1', 'p1', 60)

  expect(fetcher.mock.calls[0][0]).toBe('/api/workspaces/w1/projects/p1/sprints/s1/burndown')
  expect(fetcher.mock.calls[1][0]).toBe('/api/workspaces/w1/projects/p1/sprints/s1/report')
  expect(fetcher.mock.calls[2][0]).toBe('/api/workspaces/w1/projects/p1/reports/velocity?limit=12')
  expect(fetcher.mock.calls[3][0]).toBe('/api/workspaces/w1/projects/p1/flow-metrics?days=60')
})

it('calls release list, read, create, update, assign, publish, reopen, archive, notes, and delete endpoints', async () => {
  const fetcher = vi
    .fn()
    .mockImplementation(async () => new Response(JSON.stringify({ data: { releases: [], release: { id: 'rel-1', name: 'v1.0.0' } } })))
  vi.stubGlobal('fetch', fetcher)

  await projectService.releases('w1', 'p1')
  await projectService.release('w1', 'p1', 'rel-1')
  await projectService.createRelease('w1', 'p1', { name: 'v1.0.0' })
  await projectService.updateRelease('w1', 'p1', 'rel-1', { description: 'Launch' })
  await projectService.assignReleaseIssues('w1', 'p1', 'rel-1', { addIssueIds: ['i-1'] })
  await projectService.publishRelease('w1', 'p1', 'rel-1', { incompleteAction: 'unassign' })
  await projectService.reopenRelease('w1', 'p1', 'rel-1')
  await projectService.archiveRelease('w1', 'p1', 'rel-1')
  await projectService.generateReleaseNotes('w1', 'p1', 'rel-1')
  await projectService.deleteRelease('w1', 'p1', 'rel-1')

  expect(fetcher.mock.calls[0][0]).toBe('/api/workspaces/w1/projects/p1/releases')
  expect(fetcher.mock.calls[1][0]).toBe('/api/workspaces/w1/projects/p1/releases/rel-1')
  expect(fetcher.mock.calls[2][1].method).toBe('POST')
  expect(fetcher.mock.calls[3][1].method).toBe('PATCH')
  expect(fetcher.mock.calls[4][0]).toBe('/api/workspaces/w1/projects/p1/releases/rel-1/issues')
  expect(fetcher.mock.calls[5][0]).toBe('/api/workspaces/w1/projects/p1/releases/rel-1/publish')
  expect(fetcher.mock.calls[6][0]).toBe('/api/workspaces/w1/projects/p1/releases/rel-1/reopen')
  expect(fetcher.mock.calls[7][0]).toBe('/api/workspaces/w1/projects/p1/releases/rel-1/archive')
  expect(fetcher.mock.calls[8][0]).toBe('/api/workspaces/w1/projects/p1/releases/rel-1/generate-notes')
  expect(fetcher.mock.calls[9][1].method).toBe('DELETE')
})
