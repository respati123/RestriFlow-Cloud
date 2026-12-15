import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { extractFlowBacklinks } from '@/services/request-backlinks'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

describe('extractFlowBacklinks', () => {
  test('matches requestId across flowchart nodes and sequence steps and deduplicates labels and epicIds', () => {
    const result = extractFlowBacklinks(
      [
        {
          id: 'flow-fc',
          projectId: 'proj-1',
          projectName: 'Core',
          name: 'Checkout Flowchart',
          diagramKind: 'flowchart',
          nodes: [
            { id: 'n1', kind: 'api', label: 'Create order', requestId: 'req-order', epicId: 'epic-1' },
            { id: 'n2', kind: 'api', label: 'Create order', requestId: 'req-order', epicId: 'epic-1' },
            { id: 'n3', kind: 'api', label: 'Retry order', requestId: 'req-order', epicId: 'epic-2' },
            { id: 'n4', kind: 'api', label: 'Pay', requestId: 'req-other', epicId: 'epic-ignored' },
          ],
          sequence: null,
        },
        {
          id: 'flow-seq',
          projectId: 'proj-1',
          projectName: 'Core',
          name: 'Order Sequence',
          diagramKind: 'sequence',
          nodes: [],
          sequence: {
            actors: [{ id: 'a1', name: 'Client' }],
            steps: [
              { id: 's1', kind: 'message', label: 'POST /orders', requestId: 'req-order', epicId: 'epic-3' },
              { id: 's2', kind: 'note', label: 'Unrelated', requestId: 'req-other', epicId: null },
            ],
          },
        },
        {
          id: 'flow-none',
          projectId: 'proj-1',
          projectName: 'Core',
          name: 'Unlinked Flow',
          diagramKind: 'flowchart',
          nodes: [{ id: 'n5', kind: 'start', label: 'Start', requestId: null }],
          sequence: null,
        },
      ],
      'req-order',
    )

    expect(result.flows).toEqual([
      {
        id: 'flow-fc',
        projectId: 'proj-1',
        projectName: 'Core',
        name: 'Checkout Flowchart',
        diagramKind: 'flowchart',
        matchedLabels: ['Create order', 'Retry order'],
      },
      {
        id: 'flow-seq',
        projectId: 'proj-1',
        projectName: 'Core',
        name: 'Order Sequence',
        diagramKind: 'sequence',
        matchedLabels: ['POST /orders'],
      },
    ])
    expect(result.epicIds).toEqual(['epic-1', 'epic-2', 'epic-3'])
  })
})

describe.skipIf(!databaseEnabled)('request backlinks route', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let owner: TestAccount
  let outsider: TestAccount

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    owner = await http.signUp('backlinks-owner')
    outsider = await http.signUp('backlinks-outsider')
  })

  afterAll(async () => {
    await db.close()
  })

  test('returns epics, stories, and product flows linked to a request and denies non-members', async () => {
    const tree = [
      { id: 'req-invite', kind: 'request', name: 'Invite member', method: 'POST', url: '{{baseUrl}}/workspaces/{id}/invites', body: '' },
      { id: 'req-unused', kind: 'request', name: 'Health check', method: 'GET', url: '{{baseUrl}}/health', body: '' },
    ]
    const made = await http.call('POST', '/api/workspaces', {
      token: owner.token,
      body: { name: 'Backlinks WS', tree, variables: { globals: [], environments: [] } },
    })
    const workspaceId = (made.json.data as { workspace: { id: string } }).workspace.id

    const projectsRes = await http.call('GET', `/api/workspaces/${workspaceId}/projects`, { token: owner.token })
    const projectId = (projectsRes.json.data as { projects: Array<{ id: string }> }).projects[0].id

    const empty = await http.call('GET', `/api/workspaces/${workspaceId}/sync/requests/req-unused/links`, { token: owner.token })
    expect(empty.status).toBe(200)
    expect(empty.json.data).toEqual({ epics: [], stories: [], flows: [] })

    const base = `/api/workspaces/${workspaceId}/planning`
    const callPlanning = (method: string, path: string, body?: unknown) => http.call(method, `${base}${path}`, { token: owner.token, body })
    const brd = await callPlanning('POST', '/documents', { kind: 'brd', title: 'BRD', content: 'Needs' })
    const brdId = (brd.json.data as { document: { id: string } }).document.id
    const prd = await callPlanning('POST', '/documents', { kind: 'prd', title: 'PRD', content: 'Product', sourceDocumentId: brdId })
    const prdId = (prd.json.data as { document: { id: string } }).document.id
    for (const status of ['review_pm', 'review_team', 'approved']) await callPlanning('POST', `/documents/${prdId}/status`, { status })

    const epic = await callPlanning('POST', '/items', { kind: 'epic', title: 'Team access', sourceDocumentId: prdId })
    const epicId = (epic.json.data as { item: { id: string } }).item.id
    const story = await callPlanning('POST', '/items', {
      kind: 'story',
      parentId: epicId,
      title: 'Invite by email',
      acceptanceCriteria: 'Invite shows',
      sourceDocumentId: prdId,
    })
    const storyId = (story.json.data as { item: { id: string } }).item.id
    for (const status of ['refinement', 'ready']) {
      await callPlanning('PATCH', `/items/${storyId}`, { status })
      await callPlanning('PATCH', `/items/${epicId}`, { status })
    }
    await callPlanning('POST', `/items/${epicId}/publish`)
    await callPlanning('POST', `/stories/${storyId}/contracts`, { requestId: 'req-invite' })

    const extraEpicRes = await http.call('POST', `/api/workspaces/${workspaceId}/projects/${projectId}/issues`, {
      token: owner.token,
      body: { type: 'epic', title: 'Invite Onboarding', featurePrefix: 'INV' },
    })
    const extraEpicId = (extraEpicRes.json.data as { issue: { id: string } }).issue.id

    await http.call('POST', `/api/workspaces/${workspaceId}/projects/${projectId}/product-flows`, {
      token: owner.token,
      body: {
        name: 'Member Invite Flow',
        diagramKind: 'flowchart',
        nodes: [
          { id: 'n1', kind: 'api', label: 'Send invite email', x: 0, y: 0, requestId: 'req-invite', epicId: extraEpicId },
        ],
        edges: [],
      },
    })

    await http.call('POST', `/api/workspaces/${workspaceId}/projects/${projectId}/product-flows`, {
      token: owner.token,
      body: {
        name: 'Invite Sequence',
        diagramKind: 'sequence',
        sequence: {
          actors: [
            { id: 'a1', name: 'Owner' },
            { id: 'a2', name: 'API' },
          ],
          steps: [
            { id: 's1', kind: 'message', label: 'POST invite', fromActorId: 'a1', toActorId: 'a2', style: 'solid', requestId: 'req-invite' },
          ],
        },
      },
    })

    const res = await http.call('GET', `/api/workspaces/${workspaceId}/sync/requests/req-invite/links`, { token: owner.token })
    expect(res.status).toBe(200)
    const body = res.json.data as {
      epics: Array<{ id: string; title: string }>
      stories: Array<{ id: string; title: string }>
      flows: Array<{ id: string; name: string; diagramKind: string; matchedLabels: string[] }>
    }
    expect(body.stories).toEqual([expect.objectContaining({ id: storyId, title: 'Invite by email' })])
    expect(body.epics.map((e) => e.id).sort()).toEqual([epicId, extraEpicId].sort())
    expect(body.flows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'Member Invite Flow', diagramKind: 'flowchart', matchedLabels: ['Send invite email'] }),
        expect.objectContaining({ name: 'Invite Sequence', diagramKind: 'sequence', matchedLabels: ['POST invite'] }),
      ]),
    )

    const denied = await http.call('GET', `/api/workspaces/${workspaceId}/sync/requests/req-invite/links`, { token: outsider.token })
    expect(denied.status).toBe(403)
  })
})
