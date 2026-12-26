import { expect, type Page, test } from '@playwright/test'

const stamp = '2026-01-01T00:00:00.000Z'
const workspace = { id: 'ws', name: 'Team', role: 'editor', createdAt: stamp, updatedAt: null }
const project = {
  id: 'p1',
  workspaceId: 'ws',
  name: 'App',
  description: '',
  key: 'AD',
  mode: 'kanban',
  productGoal: '',
  createdAt: stamp,
  taskCount: 2,
}
const base = {
  projectId: 'p1',
  description: '',
  acceptanceCriteria: '',
  points: null,
  priority: 'medium',
  rank: 1,
  sprintId: null,
  startDate: null,
  dueDate: null,
  publishedAt: stamp,
  createdBy: 'pm',
  createdAt: stamp,
  updatedAt: stamp,
}
const epic = {
  ...base,
  id: 'epic',
  number: 1,
  key: 'AD-1',
  type: 'epic',
  parentId: null,
  title: 'Sign in',
  status: null,
  role: null,
  assigneeId: null,
  assigneeEmail: null,
  featureCode: 'AUTH-001',
}
const ticket = {
  ...base,
  id: 'task',
  number: 2,
  key: 'AD-2',
  type: 'task',
  parentId: 'epic',
  title: 'Session endpoint',
  status: 'todo',
  role: 'backend',
  assigneeId: 'me',
  assigneeEmail: 'me@example.test',
  isTicket: true,
}
const step = {
  ...base,
  id: 'sub',
  number: 3,
  key: 'AD-3',
  type: 'subtask',
  parentId: 'task',
  title: 'Add the sessions table',
  status: 'done',
  role: 'backend',
  assigneeId: 'me',
  assigneeEmail: 'me@example.test',
}
const waiting = {
  ...base,
  id: 'form',
  number: 4,
  key: 'AD-4',
  type: 'task',
  parentId: 'epic',
  title: 'Sign-in form',
  status: 'todo',
  role: 'frontend',
  assigneeId: null,
  assigneeEmail: null,
  isTicket: true,
}
const details = {
  repo: 'app-api',
  goal: 'Create a session for a signed-in member',
  scope: '',
  designNotes: '',
  codeFollow: '',
  codeTouch: '',
  ticketAcs: [],
  requiredTests: [],
  outOfScope: 'Password reset',
  skills: [],
  size: null,
  usesApi: true,
  openQuestions: '',
}
const readiness = { ready: true, failing: [], override: null, startable: true, canStart: false, startMissing: ['codeFollow', 'codeTouch'] }
const criterion = {
  id: 'ac1',
  number: 1,
  code: 'AC1',
  ref: 'AUTH-001/AC1',
  flow: '',
  title: 'Sign in with a known email',
  given: 'a registered email',
  when: 'the form is sent',
  // biome-ignore lint/suspicious/noThenProperty: Given / When / Then is the shape the API returns
  then: ['a session starts'],
  status: 'active',
  struckReason: null,
  struckAt: null,
  designMapping: [],
  coverage: { tasks: 1, testCases: 1 },
  issues: [],
  testCases: [{ id: 'tc1', code: 'TC1', title: 'Wrong password is refused', kind: 'negative', flagged: false }],
}
const contract = {
  id: 'contract',
  epicId: 'epic',
  kind: 'contract',
  title: 'Contract',
  status: 'approved',
  version: 2,
  sections: {},
  sourceDocumentId: null,
  sourceVersion: null,
  stale: false,
  approvedBy: 'pm',
  approvedAt: stamp,
  createdBy: 'pm',
  updatedAt: stamp,
}
const link = { id: 'l1', kind: 'blocks', direction: 'out', issueId: 'form', issueKey: 'AD-4', issueTitle: 'Sign-in form', createdAt: stamp }
const comment = {
  id: 'c1',
  targetKind: 'task',
  targetId: 'task',
  parentId: null,
  body: 'Is eight characters enough?',
  authorId: 'qa',
  authorEmail: 'qa@example.test',
  resolvedAt: null,
  createdAt: stamp,
  updatedAt: stamp,
}
const event = {
  id: 'e1',
  issueId: 'task',
  kind: 'issue.created',
  data: {},
  actor: { id: 'pm', email: 'pm@example.test', name: null },
  agentKeyName: null,
  createdAt: stamp,
}

async function open(page: Page, disciplines: string[], assigneeId = 'me', releases: Array<{ id: string }> = []) {
  const posts: Array<{ path: string; body: unknown }> = []
  const current = { ...ticket, assigneeId, releaseId: releases[0]?.id ?? null }
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const tail = path.split('/projects/p1')[1]
    if (request.method() === 'POST') posts.push({ path: tail ?? path, body: request.postDataJSON() })
    let data: unknown = {}
    if (path === '/api/me') data = { user: { id: 'me', email: 'me@example.test' } }
    else if (path === '/api/workspaces') data = { workspaces: [workspace] }
    else if (path.endsWith('/notifications')) data = { notifications: [], unreadCount: 0 }
    else if (path === '/api/workspaces/ws/members')
      data = { members: [{ id: 'me', email: 'me@example.test', role: 'editor', joinedAt: stamp }] }
    else if (path === '/api/workspaces/ws/projects') data = { projects: [project] }
    else if (tail === '/members') data = { members: [{ userId: 'me', email: 'me@example.test', disciplines }] }
    else if (tail === '/issues') {
      if (request.method() === 'POST') data = { issue: step }
      else data = { issues: url.searchParams.get('type') === 'epic' ? [epic] : [epic, current, step, waiting] }
    } else if (tail === '/issues/task') data = { issue: current }
    else if (tail === '/issues/task/ticket') data = { ticket: { issue: current, details, readiness } }
    else if (tail === '/issues/task/delivers') data = { criteria: [criterion] }
    else if (tail === '/issues/task/flows') data = { flows: [{ id: 'flow', name: 'Sign-in flow', version: 1 }] }
    else if (tail === '/issues/task/links') data = { links: [link] }
    else if (tail === '/issues/task/attachments') data = { enabled: true, attachments: [] }
    else if (tail === '/issues/epic/documents') data = { documents: [contract], blocked: { spec: null, design: null, contract: null } }
    else if (tail === '/issues/epic/ui-designs')
      data = {
        designs: [{ id: 'd1', title: 'Sign-in screen', url: 'https://example.test/screen', note: '', createdBy: 'pm', viaKey: null }],
        approvedAt: stamp,
        approvedBy: 'pm',
        stale: false,
      }
    else if (tail?.endsWith('/checklist')) data = { items: [] }
    else if (tail?.endsWith('/activity')) data = { events: [event] }
    else if (path.endsWith('/comments')) data = { comments: [comment] }
    else if (tail === '/sprints') data = { sprints: [] }
    else if (tail === '/releases') data = { releases }
    else if (tail === '/wip-limits') data = { limits: [] }
    else if (tail === '/backlog') data = { sprints: [], backlog: { items: [current], nextCursor: null } }
    await route.fulfill({ json: { data, meta: { nextCursor: null } } })
  })
  await page.goto('/w/ws/projects?project=p1&view=issues&issue=task')
  await expect(page.getByTestId('project-detail-title')).toHaveValue('Session endpoint')
  return posts
}

test('a ticket shows its goal, definition of done, sub-tasks, related work and activity', async ({ page }, info) => {
  await open(page, ['backend'])
  await expect(page.getByTestId('project-detail-related')).toBeAttached()
  const sheet = page.getByTestId('project-issue-detail-sheet')
  await expect(sheet).toContainText('Create a session for a signed-in member')
  await expect(sheet).toContainText('Password reset')
  const done = page.getByTestId('project-detail-done')
  await expect(done).toContainText('Sign in with a known email')
  await expect(done).toContainText('a session starts')
  await expect(done).toContainText('Wrong password is refused')
  const subtasks = page.getByTestId('project-detail-subtasks')
  await expect(subtasks).toContainText('Add the sessions table')
  await expect(subtasks).toContainText('1/1')
  const related = page.getByTestId('project-detail-related')
  for (const text of ['Contract', 'Sign-in screen', 'Sign-in flow', 'Sign-in form']) await expect(related).toContainText(text)
  const activity = page.getByTestId('project-detail-activity')
  await expect(activity).toContainText('Is eight characters enough?')
  await expect(activity.getByTestId('project-issue-activity')).toBeVisible()
  await page.getByTestId('project-issue-tab-activity').click()
  await expect(activity).not.toContainText('Is eight characters enough?')

  const status = await page.getByTestId('project-detail-status').boundingBox()
  const title = await page.getByTestId('project-detail-title').boundingBox()
  if (!status || !title) throw new Error('status or title is not on screen')
  if (info.project.name === 'desktop') expect(status.x).toBeGreaterThan(title.x + title.width - 1)
  else {
    expect(status.y).toBeLessThan(title.y)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
  }
})

test('the assignee adds a sub-task and links another ticket', async ({ page }) => {
  const posts = await open(page, ['backend'])
  // Add triggers live inside their own sections, not under the title.
  await page.getByTestId('project-detail-subtasks').getByTestId('project-detail-add-subtask').click()
  await page.getByTestId('project-detail-subtask-input').fill('Write the tests')
  await page.getByTestId('project-detail-subtask-input').press('Enter')
  await expect
    .poll(() => posts.find((post) => post.path === '/issues')?.body)
    .toEqual({ type: 'subtask', parentId: 'task', title: 'Write the tests', role: 'backend' })

  await page.getByTestId('project-detail-related').getByTestId('project-detail-add-link').click()
  const linkPicker = page.getByTestId('project-detail-link-input')
  expect((await linkPicker.boundingBox())?.width).toBeGreaterThan(150)
  await linkPicker.click()
  await expect(page.getByRole('option', { name: /Sign in$/ })).toHaveCount(0)
  await page.getByRole('option', { name: /AD-4.*Sign-in form/ }).click()
  await page.getByTestId('project-detail-link-save').click()
  await expect.poll(() => posts.find((post) => post.path === '/issues/task/links')?.body).toEqual({ toId: 'form', kind: 'relates' })
})

test('someone else’s ticket offers no sub-task or link', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'The rules do not depend on the viewport')
  await open(page, ['frontend'], 'other')
  await expect(page.getByTestId('project-detail-related')).toContainText('Sign-in form')
  await expect(page.getByTestId('project-detail-add-subtask')).toHaveCount(0)
  await expect(page.getByTestId('project-detail-add-link')).toHaveCount(0)
})

for (const [name, releasedAt] of [
  ['keeps the issues of a release that shipped', stamp],
  ['lets go of the issues of a release that never shipped', null],
] as const) {
  test(`an archived release ${name}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'The rules do not depend on the viewport')
    const release = {
      id: 'r1',
      projectId: 'p1',
      name: 'v1',
      description: '',
      status: 'archived',
      targetDate: null,
      releasedAt,
      checklist: [],
      createdAt: stamp,
      updatedAt: stamp,
    }
    await open(page, ['pm'], 'me', [release])
    const select = page.getByTestId('project-detail-release')
    await expect(select).toContainText('v1')
    if (releasedAt) await expect(select).toBeDisabled()
    else await expect(select).toBeEnabled()
  })
}

test('uploads an attachment via presigned URL, completes it, and deletes it', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'Attachment API flow does not depend on viewport')
  let stored: Array<{
    id: string
    fileName: string
    contentType: string
    sizeBytes: number
    uploadedBy: string
    createdAt: string
    downloadUrl: string
  }> = []
  let presignedPayload: unknown = null
  let putContentType: string | null = null
  let completedId: string | null = null
  let deletedId: string | null = null

  await open(page, ['backend'])

  await page.route('https://storage.example.test/**', async (route) => {
    putContentType = route.request().headers()['content-type'] ?? null
    await route.fulfill({ status: 200, body: '' })
  })

  await page.route('**/issues/task/attachments**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (req.method() === 'GET' && path.endsWith('/attachments')) {
      return route.fulfill({ json: { data: { enabled: true, attachments: stored } } })
    }
    if (req.method() === 'POST' && path.endsWith('/attachments/presign')) {
      presignedPayload = req.postDataJSON()
      return route.fulfill({
        status: 201,
        json: {
          data: {
            attachment: { id: 'att-1', fileName: 'diagram.png', contentType: 'image/png', sizeBytes: 12, status: 'pending' },
            uploadUrl: 'https://storage.example.test/upload/att-1',
            headers: { 'Content-Type': 'image/png' },
          },
        },
      })
    }
    if (req.method() === 'POST' && path.endsWith('/attachments/att-1/complete')) {
      completedId = 'att-1'
      const uploaded = {
        id: 'att-1',
        fileName: 'diagram.png',
        contentType: 'image/png',
        sizeBytes: 12,
        uploadedBy: 'me',
        createdAt: stamp,
        downloadUrl: 'https://storage.example.test/download/att-1',
      }
      stored = [uploaded]
      return route.fulfill({ json: { data: { attachment: uploaded } } })
    }
    if (req.method() === 'DELETE' && path.endsWith('/attachments/att-1')) {
      deletedId = 'att-1'
      stored = []
      return route.fulfill({ status: 204, body: '' })
    }
    return route.continue()
  })

  await page.getByTestId('project-detail-attachment-input').setInputFiles({
    name: 'diagram.png',
    mimeType: 'image/png',
    buffer: Buffer.from('fake-png-123'),
  })

  const tile = page.getByTestId('project-detail-attachment-att-1')
  await expect(tile).toBeVisible()
  await expect(tile).toContainText('diagram.png')
  await expect(tile.getByRole('link', { name: 'Download' })).toHaveAttribute('href', 'https://storage.example.test/download/att-1')
  expect(presignedPayload).toEqual({ fileName: 'diagram.png', contentType: 'image/png', sizeBytes: 12 })
  expect(putContentType).toBe('image/png')
  expect(completedId).toBe('att-1')

  await tile.hover()
  await tile.getByRole('button', { name: 'Remove attachment' }).click()
  await expect(tile).toHaveCount(0)
  expect(deletedId).toBe('att-1')
})
