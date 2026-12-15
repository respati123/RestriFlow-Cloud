import { expect, test, type Page } from '@playwright/test'

const workspace = { id: 'test-workspace', name: 'Test API workspace', role: 'owner', createdAt: '2026-01-01', updatedAt: null }
const project = {
  id: 'proj-1',
  workspaceId: 'test-workspace',
  name: 'Core API',
  description: '',
  key: 'CORE',
  mode: 'scrum',
  productGoal: '',
  createdAt: '2026-01-01',
  taskCount: 1,
}

const epicIssue = {
  id: 'epic-1',
  projectId: 'proj-1',
  number: 1,
  key: 'CORE-1',
  type: 'epic',
  parentId: null,
  title: 'Checkout Flow',
  description: '',
  acceptanceCriteria: '',
  status: 'in_progress',
  points: null,
  priority: 'high',
  rank: 1024,
  sprintId: null,
  role: null,
  assigneeId: null,
  assigneeEmail: null,
  startDate: null,
  dueDate: null,
  featureCode: 'CHK-001',
  publishedAt: '2026-01-01',
  createdBy: 'test-user',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
}

const storyIssue = {
  ...epicIssue,
  id: 'story-2',
  number: 2,
  key: 'CORE-2',
  type: 'story',
  parentId: 'epic-1',
  title: 'Create customer order',
  featureCode: null,
}

const markdownDoc = [
  '### Tujuan',
  'Membuat order baru untuk checkout.',
  '### Responses',
  '• 201: Created. Contoh response:',
  '```json',
  '{',
  '  "status": "ok"',
  '}',
  '```',
].join('\n')

const tree = [
  {
    id: 'folder-orders',
    kind: 'folder',
    name: 'Orders',
    children: [
      {
        id: 'req-create-order',
        kind: 'request',
        name: 'Create order',
        method: 'POST',
        url: 'https://api.example.test/v1/orders',
        auth: { type: 'bearer', token: 'top-secret-bearer-token' },
        headers: [{ id: 'h1', name: 'X-Api-Key', value: 'raw-api-key', enabled: true, description: 'API key' }],
        bodyMode: 'json',
        body: '{"amount":100,"password":"raw-password"}',
        documentation: markdownDoc,
        responses: [
          {
            id: 'res-201',
            statusCode: '201',
            description: 'Created',
            content: [{ id: 'c1', mediaType: 'application/json', schema: '{"type":"object"}', example: '{"id":"ord_1"}' }],
          },
        ],
      },
      {
        id: 'req-old-order',
        kind: 'request',
        name: 'Legacy order',
        method: 'GET',
        url: 'https://api.example.test/v0/orders',
        deprecated: true,
        deprecationReason: 'Use v1 orders instead.',
        bodyMode: 'none',
        documentation: 'Deprecated v0 endpoint.',
      },
    ],
  },
]

const backlinksPayload = {
  epics: [
    {
      id: 'epic-1',
      projectId: 'proj-1',
      projectName: 'Core API',
      key: 'CORE-1',
      featureCode: 'CHK-001',
      title: 'Checkout Flow',
      status: 'in_progress',
    },
  ],
  stories: [
    {
      id: 'story-2',
      projectId: 'proj-1',
      projectName: 'Core API',
      key: 'CORE-2',
      type: 'story',
      title: 'Create customer order',
      status: 'in_progress',
      epicId: 'epic-1',
      epicKey: 'CORE-1',
      epicFeatureCode: 'CHK-001',
      epicTitle: 'Checkout Flow',
    },
  ],
  flows: [
    {
      id: 'flow-1',
      projectId: 'proj-1',
      projectName: 'Core API',
      name: 'Checkout E2E',
      diagramKind: 'flowchart',
      matchedLabels: ['Submit Order API'],
    },
  ],
}

async function mockApi(page: Page) {
  await page.route('**/api/**', async (route) => {
    if (route.request().resourceType() === 'document') return route.continue()
    const url = new URL(route.request().url())
    const path = url.pathname
    if (path === '/api/me') {
      await route.fulfill({ json: { data: { user: { id: 'test-user', email: 'fixture@example.test', isAdmin: false } } } })
      return
    }
    let payload: unknown = {}
    if (path === '/api/workspaces') payload = { workspaces: [workspace] }
    else if (path.endsWith('/sync/pull')) payload = { workspace: { ...workspace, tree } }
    else if (path === `/api/workspaces/${workspace.id}/sync/requests/req-create-order/links`) payload = backlinksPayload
    else if (path.endsWith('/links')) payload = { epics: [], stories: [], flows: [] }
    else if (path.endsWith('/projects')) payload = { projects: [project] }
    else if (path.endsWith('/backlog')) payload = { sprints: [], backlog: { items: [epicIssue, storyIssue] } }
    else if (path.endsWith('/issues')) {
      const type = url.searchParams.get('type')
      payload = { issues: type === 'epic' ? [epicIssue] : [epicIssue, storyIssue] }
    } else if (path.endsWith('/documents')) {
      payload = { documents: [], blocked: { spec: null, design: null, contract: null } }
    } else if (path.endsWith('/acceptance-criteria')) {
      payload = { criteria: [], flagged: { issues: [], testCases: [] } }
    } else if (path.endsWith('/ui-designs')) {
      payload = { designs: [], approvedAt: null, approvedBy: null, stale: false }
    } else if (path.endsWith('/tickets')) {
      payload = { tickets: [], load: [] }
    } else if (path.endsWith('/product-flows')) {
      payload = {
        flows: [
          {
            id: 'flow-1',
            projectId: 'proj-1',
            name: 'Checkout E2E',
            description: '',
            diagramKind: 'flowchart',
            nodeCount: 1,
            edgeCount: 0,
            version: 1,
            createdBy: null,
            updatedBy: null,
            createdAt: '2026-01-01',
            updatedAt: '2026-01-01',
          },
        ],
      }
    } else if (path.endsWith('/product-flows/flow-1')) {
      payload = {
        flow: {
          id: 'flow-1',
          projectId: 'proj-1',
          name: 'Checkout E2E',
          description: '',
          diagramKind: 'flowchart',
          nodes: [{ id: 'n1', kind: 'api', label: 'Submit Order API', description: '', x: 0, y: 0, epicId: 'epic-1', issueId: null, requestId: 'req-create-order' }],
          edges: [],
          sequence: null,
          version: 1,
          mermaid: 'flowchart LR\nn1["Submit Order API"]',
          createdBy: null,
          updatedBy: null,
          createdAt: '2026-01-01',
          updatedAt: '2026-01-01',
        },
      }
    } else if (path.endsWith('/members')) payload = { members: [{ id: 'm1', email: 'fixture@example.test', role: 'owner', joinedAt: '2026-01-01' }] }
    else if (path.endsWith('/project-members') || path.endsWith(`/projects/${project.id}/members`)) payload = { members: [] }
    else if (path.endsWith('/sprints') || path.endsWith('/releases') || path.endsWith('/wip-limits')) payload = { sprints: [], releases: [], limits: [] }
    else if (path.endsWith('/notifications')) payload = { notifications: [], unreadCount: 0 }
    await route.fulfill({ json: { data: payload, meta: { nextCursor: null } } })
  })
}

test('endpoint docs render markdown, code snippets, collection filters, and navigable backlinks', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await mockApi(page)

  await page.goto(`/w/${workspace.id}/api/collections/req-create-order`)
  await expect(page.getByTestId('collection-detail-container')).toBeVisible()

  // 1. Markdown documentation renders formatted headings, bullet lists, and code blocks instead of raw syntax.
  const docs = page.getByTestId('collection-documentation-content')
  await expect(docs.locator('h4', { hasText: 'Tujuan' })).toBeVisible()
  await expect(docs.locator('li', { hasText: '201: Created.' })).toBeVisible()
  await expect(docs.locator('code')).toContainText('"status"')
  await expect(docs).not.toContainText('### Tujuan')
  await expect(docs).not.toContainText('```json')

  // 2. Snippet tabs switch cleanly and redact secrets.
  const snippetCode = page.getByTestId('endpoint-snippet-code')
  await expect(snippetCode).toContainText('curl -X POST')
  await expect(snippetCode).toContainText('Bearer <token>')
  await expect(snippetCode).not.toContainText('top-secret-bearer-token')
  await expect(snippetCode).not.toContainText('raw-api-key')
  await expect(snippetCode).not.toContainText('raw-password')

  await page.getByTestId('endpoint-snippet-fetch').click()
  await expect(snippetCode).toContainText('await fetch(')
  await page.getByTestId('endpoint-snippet-axios').click()
  await expect(snippetCode).toContainText("import axios from 'axios'")

  // 3. Collection sidebar method/deprecated filters & OpenAPI export button work cleanly.
  await expect(page.getByTestId('collections-export-openapi')).toBeVisible()
  await page.getByTestId('collections-filter-deprecated').click()
  await expect(page.getByTestId('collection-request-req-old-order')).toBeVisible()
  await expect(page.getByTestId('collection-request-req-create-order')).toHaveCount(0)
  await page.getByTestId('collections-method-all').click()
  await expect(page.getByTestId('collection-request-req-create-order')).toBeVisible()

  // 4. Backlinks render and navigate directly to Epic, Story, and Product Flow views.
  const backlinks = page.getByTestId('endpoint-backlinks-content')
  await expect(backlinks).toBeVisible()
  await expect(backlinks).toContainText('Checkout Flow')
  await expect(backlinks).toContainText('Create customer order')
  await expect(backlinks).toContainText('Checkout E2E')

  await page.getByTestId('endpoint-backlink-epic-epic-1').click()
  await expect(page).toHaveURL(/\/w\/test-workspace\/projects\?.*view=specs.*epic=CHK-001/)

  await page.goto(`/w/${workspace.id}/api/collections/req-create-order`)
  await expect(page.getByTestId('endpoint-backlink-story-story-2')).toBeVisible()
  await page.getByTestId('endpoint-backlink-story-story-2').click()
  await expect(page).toHaveURL(/\/w\/test-workspace\/projects\?.*issue=story-2/)

  await page.goto(`/w/${workspace.id}/api/collections/req-create-order`)
  await expect(page.getByTestId('endpoint-backlink-flow-flow-1')).toBeVisible()
  await page.getByTestId('endpoint-backlink-flow-flow-1').click()
  await expect(page).toHaveURL(/\/w\/test-workspace\/projects\?.*view=productFlow.*flow=flow-1/)

  expect(errors).toEqual([])
})

test('project sidebar menus, epic detail tabs, and back-to-list switch on a single click', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await mockApi(page)

  await page.goto(`/w/${workspace.id}/projects?view=specs`)
  await expect(page.getByTestId('project-epics-overview')).toBeVisible()

  if (await page.getByTestId('project-sub-sidebar').isVisible()) {
    const sidebarTabs = [
      { testId: 'project-tab-board', view: 'board' },
      { testId: 'project-tab-backlog', view: 'backlog' },
      { testId: 'project-tab-releases', view: 'releases' },
      { testId: 'project-tab-product-flow', view: 'productFlow' },
      { testId: 'project-tab-timeline', view: 'timeline' },
      { testId: 'project-tab-reports', view: 'reports' },
      { testId: 'project-tab-settings', view: 'settings' },
      { testId: 'project-tab-issues', view: 'issues' },
      { testId: 'project-tab-specs', view: 'specs' },
    ] as const
    for (const item of sidebarTabs) {
      await page.getByTestId(item.testId).click()
      if (item.view === 'issues') {
        await expect(page).not.toHaveURL(/[?&]view=/)
      } else {
        await expect(page).toHaveURL(new RegExp(`[?&]view=${item.view}`))
      }
      await expect(page.getByTestId(item.testId)).toHaveClass(/bg-selected/)
    }
    await expect(page.getByTestId('project-epics-overview')).toBeVisible()
  }

  await page.getByTestId('project-epic-item-CHK-001').click()
  await expect(page.getByTestId('project-specs-view')).toBeVisible()
  await expect(page).toHaveURL(/view=specs.*epic=CHK-001/)
  await expect(page.getByTestId('epic-tab-spec')).toHaveClass(/bg-selected/)

  const tabSequence = ['criteria', 'ui', 'design', 'contract', 'tickets', 'spec'] as const
  for (const tab of tabSequence) {
    await page.getByTestId(`epic-tab-${tab}`).click()
    await expect(page.getByTestId(`epic-tab-${tab}`)).toHaveClass(/bg-selected/)
    if (tab === 'spec') {
      await expect(page).not.toHaveURL(/[?&]tab=/)
    } else {
      await expect(page).toHaveURL(new RegExp(`[?&]tab=${tab}`))
    }
  }

  await page.getByTestId('epic-back-to-list').click()
  await expect(page.getByTestId('project-epics-overview')).toBeVisible()
  await expect(page).not.toHaveURL(/[?&]epic=/)

  expect(errors).toEqual([])
})
