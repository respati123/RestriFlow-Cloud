import { expect, type Page, test } from '@playwright/test'

// Synthetic fixtures only. The design server is faked behind the portal proxy path, including its event stream.
const WS = 'test-workspace'
const BASE = `/api/workspaces/${WS}/apps/stitchkit/api`
const NOW = '2026-01-01T00:00:00.000Z'

const project = {
  id: 'p1',
  name: 'Checkout app',
  description: null,
  tokens: {},
  designMd: '',
  componentRulesMd: '',
  variantCount: 0,
  createdAt: NOW,
  updatedAt: NOW,
}
const page1 = { id: 'pg1', projectId: 'p1', name: 'Page 1', position: 0, variantOf: null, createdAt: NOW, updatedAt: NOW }
const screen = (id: string, name: string) => ({
  id,
  projectId: 'p1',
  pageId: 'pg1',
  kind: 'screen',
  group: null,
  name,
  device: 'mobile',
  width: 390,
  height: 844,
  x: 0,
  y: 0,
  version: 1,
  canUndo: true,
  canRedo: false,
  variant: null,
  updatedAt: NOW,
})
const node = (id: string, parentId: string | null, tag: string, extra: Record<string, unknown> = {}) => ({
  id,
  screenId: 's1',
  parentId,
  position: 0,
  tag,
  name: null,
  class: 'p-4',
  text: null,
  attrs: {},
  componentId: null,
  overrides: {},
  rev: 1,
  linkScreenId: null,
  ...extra,
})
const doc = {
  screen: screen('s1', 'Login'),
  nodes: [node('n1', null, 'div'), node('n2', 'n1', 'h1', { text: 'Welcome back' })],
}
const snapshot = { doc: { project, pages: [page1], screens: [doc] } }

interface Options {
  canWrite?: boolean
  projects?: unknown[] | 'down'
  patchStatus?: number
  snapshot?: { doc: Record<string, unknown> }
  comments?: unknown[]
  // Extra stream messages sent after "ready".
  events?: unknown[]
}

async function mockPortal(page: Page, options: Options = {}) {
  const calls: Array<{ method: string; path: string; body: unknown }> = []
  const comments: unknown[] = [...(options.comments ?? [])]
  const releases: unknown[] = []
  const trash = [
    { type: 'screen', id: 's9', name: 'Old screen', screenKind: 'screen', deletedAt: NOW, projectId: 'p1', projectName: 'Checkout app' },
  ]
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    if (request.resourceType() === 'document') return route.continue()
    const path = new URL(request.url()).pathname
    const method = request.method()
    const body = request.postData() ? JSON.parse(request.postData() as string) : undefined
    const json = (data: unknown, status = 200) => route.fulfill({ status, json: data })
    if (path === '/api/me') return json({ data: { user: { id: 'u1', email: 'fixture@example.test', isAdmin: false } } })
    if (path === '/api/workspaces')
      return json({
        data: { workspaces: [{ id: WS, name: 'Test workspace', role: 'owner', createdAt: NOW, updatedAt: null }] },
        meta: { nextCursor: null },
      })
    if (path.endsWith('/notifications')) return json({ data: { notifications: [], unreadCount: 0 }, meta: { nextCursor: null } })
    // Planning data for "paste to epic": RestriFlow projects, their epics, and the UI design attach.
    if (path === `/api/workspaces/${WS}/projects`) return json({ data: { projects: [{ id: 'rf1', name: 'RF Core' }] } })
    if (path === `/api/workspaces/${WS}/projects/rf1/issues`) return json({ data: { issues: [{ key: 'AUTH-1', title: 'Login epic' }] } })
    if (path === `/api/workspaces/${WS}/projects/rf1/issues/AUTH-1/ui-designs`) {
      calls.push({ method, path, body })
      return json({ data: {} })
    }
    if (!path.startsWith(BASE)) return json({ data: {}, meta: { nextCursor: null } })

    const rest = path.slice(BASE.length)
    if (rest === '/projects' && method === 'GET') {
      if (options.projects === 'down') return json({ code: 'APP_UNAVAILABLE', error: 'The design server did not answer' }, 502)
      return json(options.projects ?? [])
    }
    calls.push({ method, path: rest, body })
    if (rest === '/access') return json({ canWrite: options.canWrite ?? true, isOwner: true })
    if (rest === '/projects' && method === 'POST') return json({ ...project, name: body.name }, 201)
    if (rest === '/projects/p1/events') {
      return route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' },
        // The real stream stays open; a long retry keeps the mock's closed stream from reconnecting during a test.
        body: `retry: 600000\n\n${[{ type: 'ready' }, ...(options.events ?? [])].map((m) => `data: ${JSON.stringify(m)}\n\n`).join('')}`,
      })
    }
    if (rest === '/projects/p1' && method === 'GET') return json({ ...(options.snapshot ?? snapshot).doc, comments })
    if (rest === '/projects/p1/selection') return json({ ok: true })
    if (rest === '/projects/p1/comments' && method === 'GET') return json(comments)
    if (rest === '/projects/p1/comments' && method === 'POST') {
      const created = {
        id: `c${comments.length + 1}`,
        projectId: 'p1',
        screenId: body.screenId,
        screenName: 'Login',
        nodeId: body.nodeId,
        node: null,
        body: body.body,
        status: 'open',
        author: { name: 'fixture@example.test', kind: 'user' },
        createdAt: NOW,
        updatedAt: NOW,
        resolvedNote: null,
        resolvedBy: null,
        resolvedAt: null,
        replies: [],
      }
      comments.push(created)
      return json(created, 201)
    }
    if (rest === '/screens/s1/history') return json([])
    if (rest === '/projects/p1/references') return json([])
    if (rest === '/projects/p1/releases' && method === 'GET') return json(releases)
    if (rest === '/projects/p1/releases' && method === 'POST') {
      const created = { version: releases.length + 1, notes: body.notes ?? '', createdAt: NOW, screenCount: 1, componentCount: 0 }
      releases.push(created)
      return json(created, 201)
    }
    if (rest === '/screens/s1/export') return route.fulfill({ status: 200, contentType: 'text/plain', body: '<h1>Welcome back</h1>' })
    if (rest === '/screens/s1/undo') return json(doc)
    if (rest === '/projects/p1/trash') return json(trash)
    if (rest.startsWith('/nodes/') && method === 'PATCH') {
      if (options.patchStatus) return json({ error: 'The element changed', conflict: true }, options.patchStatus)
      return json({ ...doc.nodes[1], ...body })
    }
    return json({})
  })
  return { calls, errors }
}

const summary = { ...project, screenCount: 1, componentCount: 0 }

test('a member creates a project, the editor opens and shows the live screen', async ({ page }) => {
  const { calls, errors } = await mockPortal(page, { projects: [] })
  await page.goto(`/w/${WS}/design/ui`)
  await expect(page.getByTestId('stitchkit-projects-empty')).toBeVisible()
  await page.getByTestId('stitchkit-create-project').click()
  await page.getByRole('textbox').fill('Checkout app')
  await page.getByRole('dialog').getByRole('button', { name: 'New project' }).click()
  expect(calls).toContainEqual({ method: 'POST', path: '/projects', body: { name: 'Checkout app' } })

  await expect(page).toHaveURL(new RegExp(`/w/${WS}/design/ui/p1`))
  await expect(page.getByTestId('stitchkit-project-name')).toHaveText('Checkout app')
  await expect(page.getByTestId('stitchkit-status')).toHaveAttribute('data-status', 'open')
  await expect(page.getByTestId('stitchkit-layers')).toContainText('Login')
  await expect(page.getByTestId('stitchkit-frame-label')).toContainText('Login')
  expect(errors).toEqual([])
})

test('a viewer sees the design but gets no editing controls', async ({ page }) => {
  await mockPortal(page, { projects: [summary], canWrite: false })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-frame-label')).toContainText('Login')
  await expect(page.getByTestId('stitchkit-add')).toHaveCount(0)
  await expect(page.getByTestId('stitchkit-editor')).toContainText('View only')
})

test('a design server that is down shows a clear state and a retry', async ({ page }) => {
  await mockPortal(page, { projects: 'down' })
  await page.goto(`/w/${WS}/design/ui`)
  await expect(page.getByTestId('stitchkit-unavailable')).toBeVisible()
  await expect(page.getByTestId('stitchkit-unavailable').getByRole('button', { name: 'Try again' })).toBeVisible()
})

test('the sandboxed frame cannot reach the portal cookie, storage, or DOM', async ({ page }) => {
  await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await page.evaluate(() => {
    localStorage.setItem('portal-secret', 'synthetic-value')
    document.cookie = 'portal_session=synthetic-cookie'
  })
  const frameElement = page.getByTestId('stitchkit-frame').first().locator('iframe')
  await expect(frameElement).toBeVisible()
  const sandbox = await frameElement.getAttribute('sandbox')
  expect(sandbox).toBe('allow-scripts')

  const handle = await frameElement.elementHandle()
  const frame = await handle?.contentFrame()
  expect(frame).toBeTruthy()
  const probe = await frame?.evaluate(() => {
    const read = (fn: () => unknown) => {
      try {
        return String(fn())
      } catch (error) {
        return `blocked:${(error as Error).name}`
      }
    }
    return {
      storage: read(() => localStorage.getItem('portal-secret')),
      cookie: read(() => document.cookie),
      parentDom: read(() => window.parent.document.title),
    }
  })
  expect(probe?.storage).toMatch(/^blocked:/)
  expect(probe?.cookie).toMatch(/^blocked:/)
  expect(probe?.parentDom).toMatch(/^blocked:/)
})

async function openLayers(page: Page) {
  await page.locator('[data-testid="stitchkit-layer-head"][data-node-id="s1"]').click()
}

test('a release is created and listed', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The header menu is tested on desktop only')
  const { calls } = await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await page.getByTestId('stitchkit-more').click()
  await page.getByRole('menuitem', { name: 'Releases' }).click()
  await expect(page.getByTestId('stitchkit-releases-dialog')).toContainText('No releases yet.')
  await page.getByLabel('Release notes').fill('First cut')
  await page.getByRole('button', { name: 'Create release' }).click()
  await expect(page.getByTestId('stitchkit-release')).toContainText('First cut')
  expect(calls).toContainEqual(expect.objectContaining({ method: 'POST', path: '/projects/p1/releases', body: { notes: 'First cut' } }))
})

test('a screen is copied as HTML from the export dialog', async ({ page, context }, info) => {
  test.skip(info.project.name === 'mobile', 'The header menu is tested on desktop only')
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const { calls } = await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await openLayers(page)
  await page.getByTestId('stitchkit-more').click()
  await page.getByRole('menuitem', { name: 'Export' }).click()
  await page.getByRole('button', { name: 'Copy HTML' }).click()
  expect(calls.some((call) => call.method === 'GET' && call.path === '/screens/s1/export')).toBe(true)
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe('<h1>Welcome back</h1>')
})

test('undo asks the server to undo the selected screen', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The side panels show on wider screens only')
  const { calls } = await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await openLayers(page)
  await page.getByTestId('stitchkit-undo').click()
  await expect.poll(() => calls.some((call) => call.method === 'POST' && call.path === '/screens/s1/undo')).toBe(true)
})

test('a screen an agent creates arrives over the stream and shows in the layers', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The side panels show on wider screens only')
  const created = { screen: screen('s2', 'Checkout'), nodes: [node('s2-n1', null, 'div', { screenId: 's2' })] }
  const { errors } = await mockPortal(page, { projects: [summary], events: [{ type: 'screen', doc: created, source: 'mcp' }] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-layers')).toContainText('Checkout')
  await expect(page.getByTestId('stitchkit-layers')).toContainText('Login')
  expect(errors).toEqual([])
})

test('tokens and DESIGN.md are saved to the project', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The header menu is tested on desktop only')
  const { calls } = await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await page.getByTestId('stitchkit-more').click()
  await page.getByTestId('stitchkit-more-tokens').click()
  await expect(page.getByTestId('stitchkit-tokens-dialog')).toBeVisible()
  await page.getByLabel('DESIGN.md').fill('Calm surfaces, one accent colour.')
  await page.getByTestId('stitchkit-tokens-save').click()
  await expect(page.getByTestId('stitchkit-tokens-dialog')).toHaveCount(0)
  expect(calls).toContainEqual(
    expect.objectContaining({
      method: 'PATCH',
      path: '/projects/p1',
      body: expect.objectContaining({ designMd: 'Calm surfaces, one accent colour.' }),
    }),
  )
})

test('a deleted screen comes back from the trash', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The header menu is tested on desktop only')
  const { calls } = await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await page.getByTestId('stitchkit-more').click()
  await page.getByRole('menuitem', { name: 'Trash' }).click()
  await expect(page.getByTestId('stitchkit-trash-item')).toContainText('Old screen')
  await page.getByTestId('stitchkit-trash-item').getByRole('button', { name: 'Restore' }).click()
  expect(calls).toContainEqual(expect.objectContaining({ method: 'POST', path: '/trash/screen/s9/restore' }))
})

test('a screen is pasted to an epic as its UI design', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The header menu is tested on desktop only')
  const { calls } = await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await openLayers(page)
  await page.getByTestId('stitchkit-more').click()
  await page.getByRole('menuitem', { name: 'Paste to epic' }).click()
  await page.getByTestId('stitchkit-epic-project').click()
  await page.getByRole('option', { name: 'RF Core' }).click()
  await page.getByTestId('stitchkit-epic-pick').click()
  await page.getByRole('option', { name: 'AUTH-1 · Login epic' }).click()
  await page.getByTestId('stitchkit-epic-submit').click()
  await expect(page.getByTestId('stitchkit-epic-dialog')).toHaveCount(0)
  const attach = calls.find((call) => call.path === `/api/workspaces/${WS}/projects/rf1/issues/AUTH-1/ui-designs`)
  expect(attach).toBeTruthy()
  expect(attach?.body).toEqual(expect.objectContaining({ title: 'Login', url: expect.stringContaining('?screen=s1') }))
})

test('each opened menu gets a tab, and closing the open tab moves to its neighbour', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The tab bar is checked on desktop only')
  await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}`)
  await expect(page.getByTestId('workspace-tab-overview')).toBeVisible()
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-editor')).toBeVisible()
  await expect(page.getByTestId('workspace-tab-overview')).toBeVisible()
  await expect(page.getByTestId('workspace-tab-design-ui').getByRole('tab')).toHaveAttribute('aria-selected', 'true')

  await page.getByTestId('workspace-tab-close-design-ui').click()
  await expect(page).toHaveURL(new RegExp(`/w/${WS}(/overview)?$`))
  await expect(page.getByTestId('workspace-tab-design-ui')).toHaveCount(0)
  await expect(page.getByTestId('workspace-tab-overview').getByRole('tab')).toHaveAttribute('aria-selected', 'true')
})

test('variants: the menu turns the setting on, and a variant is chosen on its page', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The header menu and the left panel are tested on desktop only')
  const variantPage = { id: 'pgv', projectId: 'p1', name: 'Varian: Login', position: 1, variantOf: 's1', createdAt: NOW, updatedAt: NOW }
  const variant = (id: string, index: number) => ({
    screen: {
      ...screen(id, `Login ${index}`),
      pageId: 'pgv',
      variant: { of: 's1', round: 1, index, axis: `Axis ${index}`, wins: `Wins ${index}`, cost: `Cost ${index}`, basedOn: null },
    },
    nodes: [node(`${id}-n1`, null, 'div', { screenId: id })],
  })
  const withVariants = {
    doc: { project, pages: [page1, variantPage], screens: [doc, variant('v1', 1), variant('v2', 2), variant('v3', 3)] },
  }
  const { calls, errors } = await mockPortal(page, { projects: [summary], snapshot: withVariants })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-variants')).toHaveCount(0)

  await page.getByTestId('stitchkit-more').click()
  await page.getByTestId('stitchkit-more-variants').click()
  expect(calls).toContainEqual({ method: 'PATCH', path: '/projects/p1', body: { variantCount: 3 } })

  await page.locator('[data-testid="stitchkit-page"][data-page-id="pgv"]').click()
  await expect(page.getByTestId('stitchkit-variants')).toBeVisible()
  await page.getByTestId('stitchkit-variant-2').click()
  await expect(page.getByTestId('stitchkit-variant-info')).toContainText('Axis 2')
  await expect(page.getByTestId('stitchkit-variant-info')).toContainText('Wins 2')
  await expect(page.getByTestId('stitchkit-variant-2')).toHaveAttribute('aria-pressed', 'true')

  await page.getByTestId('stitchkit-variant-pick').click()
  expect(calls).toContainEqual({ method: 'POST', path: '/screens/v2/choose-variant', body: undefined })
  await expect(page.getByTestId('stitchkit-variants')).toHaveCount(0)
  await expect(page.locator('[data-testid="stitchkit-page"][aria-current="page"]')).toHaveAttribute('data-page-id', 'pg1')
  expect(errors).toEqual([])
})

test('the live stream opens once and the document is read once', async ({ page }) => {
  const { calls, errors } = await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-status')).toHaveAttribute('data-status', 'open')
  await page.waitForTimeout(1500)
  expect(calls.filter((c) => c.path === '/projects/p1/events')).toHaveLength(1)
  expect(calls.filter((c) => c.path === '/projects/p1' && c.method === 'GET')).toHaveLength(1)
  expect(errors).toEqual([])
})

test('frame tools, the screen menu, the tool dock, and the page menu', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  test.skip(info.project.name === 'mobile', 'The side panels and tool dock show on wider screens only')
  const { calls, errors } = await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-status')).toHaveAttribute('data-status', 'open')
  await openLayers(page)
  await expect(page.getByTestId('stitchkit-frame-tools')).toBeVisible()

  await page.getByTestId('stitchkit-frame-generate').click()
  await page.getByRole('menuitem', { name: 'Variations' }).click()
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/Make 3 variations/)

  await page.getByTestId('stitchkit-frame-more').click()
  await page.getByRole('menuitem', { name: 'Reload' }).click()
  await expect.poll(() => calls.filter((c) => c.path === '/projects/p1' && c.method === 'GET').length).toBe(2)

  await page.getByRole('tab', { name: 'Layers' }).click()
  await page.locator('[data-testid="stitchkit-layer-head"][data-node-id="s1"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Add comment' }).click()
  await expect(page.getByTestId('stitchkit-composer')).toBeVisible()

  await page.getByTestId('stitchkit-tool-hand').click()
  await expect(page.getByTestId('stitchkit-tool-hand')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('stitchkit-tool-select').click()
  await expect(page.getByTestId('stitchkit-tool-select')).toHaveAttribute('aria-pressed', 'true')

  await page.getByTestId('stitchkit-page').first().click({ button: 'right' })
  await expect(page.getByRole('menuitem', { name: 'New page' })).toBeVisible()
  await page.keyboard.press('Escape')
  expect(errors).toEqual([])
})

test('an element menu opens the canvas composer, and a sent comment shows as a bubble', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The side panels show on wider screens only')
  const { calls, errors } = await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-status')).toHaveAttribute('data-status', 'open')
  await openLayers(page)
  await page.locator('[data-testid="stitchkit-layer"][data-node-id="n2"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Add comment' }).click()
  await page.getByTestId('stitchkit-composer-input').fill('aini jelek bro')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('stitchkit-composer')).toHaveCount(0)
  const bubble = page.getByTestId('stitchkit-bubble')
  await expect(bubble.getByText('aini jelek bro')).toBeHidden()
  await bubble.getByTestId('stitchkit-bubble-avatar').hover()
  await expect(bubble.getByText('aini jelek bro')).toBeVisible()
  expect(calls).toContainEqual({
    method: 'POST',
    path: '/projects/p1/comments',
    body: { screenId: 's1', nodeId: 'n2', body: 'aini jelek bro' },
  })
  expect(errors).toEqual([])
})

test('a bubble shows the commenter as an avatar, not the name', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The side panels show on wider screens only')
  await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-status')).toHaveAttribute('data-status', 'open')
  await openLayers(page)
  await page.locator('[data-testid="stitchkit-layer"][data-node-id="n2"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Add comment' }).click()
  await page.getByTestId('stitchkit-composer-input').fill('aini jelek bro')
  await page.keyboard.press('Enter')
  const bubble = page.getByTestId('stitchkit-bubble')
  await expect(bubble.getByTestId('stitchkit-bubble-avatar')).toBeVisible()
  await expect(bubble.getByText('fixture@example.test')).toBeHidden()
  await bubble.getByTestId('stitchkit-bubble-avatar').hover()
  await expect(bubble.getByText('fixture@example.test')).toBeVisible()
})

test('view code shows the screen HTML, and its Tailwind CSS on another tab', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The side panels show on wider screens only')
  await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-status')).toHaveAttribute('data-status', 'open')
  await openLayers(page)
  await page.locator('[data-testid="stitchkit-layer-head"][data-node-id="s1"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'View code' }).click()
  const dialog = page.getByTestId('stitchkit-code-dialog')
  await expect(dialog.getByTestId('stitchkit-code-text')).toContainText(/Welcome back/)
  await dialog.getByTestId('stitchkit-code-css').click()
  await expect(dialog.getByTestId('stitchkit-code-text')).toContainText(/Tailwind/)
})

test('a redesign request for a note copies a brief with the note id', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  test.skip(info.project.name === 'mobile', 'The side panels show on wider screens only')
  await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-status')).toHaveAttribute('data-status', 'open')
  await openLayers(page)
  await page.locator('[data-testid="stitchkit-layer"][data-node-id="n2"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'Add comment' }).click()
  await page.getByTestId('stitchkit-composer-input').fill('aini jelek bro')
  await page.keyboard.press('Enter')
  const bubble = page.getByTestId('stitchkit-bubble')
  await bubble.getByTestId('stitchkit-bubble-avatar').hover()
  await bubble.getByRole('button', { name: 'Comment actions' }).click()
  await page.getByRole('menuitem', { name: 'Redesign this note' }).click()
  await page.getByTestId('stitchkit-redesign-input').fill('ganti warna jadi biru')
  await page.keyboard.press('Enter')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toMatch(/note c1.*ganti warna jadi biru/)
  await expect(page.getByTestId('stitchkit-redesign')).toHaveCount(0)
})

test('a comment box opens at the point that was clicked on the canvas', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The side panels show on wider screens only')
  await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-status')).toHaveAttribute('data-status', 'open')
  const frame = page.getByTestId('stitchkit-frame').first()
  const box = await frame.boundingBox()
  if (!box) throw new Error('frame has no box')
  await frame.click({ button: 'right', position: { x: 40, y: 60 } })
  await page.getByRole('menuitem', { name: 'Add comment' }).click()
  const composer = await page.getByTestId('stitchkit-composer').boundingBox()
  if (!composer) throw new Error('composer has no box')
  // The composer is centred on its left edge, so its middle lands on the click's x.
  expect(Math.abs(composer.x + composer.width / 2 - (box.x + 40))).toBeLessThan(4)
  expect(Math.abs(composer.y - (box.y + 60))).toBeLessThan(4)
})

test('view code opens from the layers and the pages menus', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'The side panels show on wider screens only')
  await mockPortal(page, { projects: [summary] })
  await page.goto(`/w/${WS}/design/ui/p1`)
  await expect(page.getByTestId('stitchkit-status')).toHaveAttribute('data-status', 'open')
  await openLayers(page)
  await page.locator('[data-testid="stitchkit-layer"][data-node-id="n2"]').click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'View code' }).click()
  await expect(page.getByTestId('stitchkit-code-dialog')).toBeVisible()
  const dialog = await page.getByTestId('stitchkit-code-dialog').boundingBox()
  const viewport = await page.evaluate(() => window.innerWidth)
  if (!dialog) throw new Error('code dialog has no box')
  expect(dialog.width).toBeGreaterThan(viewport * 0.9)
  await expect(page.getByTestId('stitchkit-code-text')).toContainText(/<h1>Welcome back<\/h1>/)
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('stitchkit-code-dialog')).toHaveCount(0)
  await page.getByTestId('stitchkit-page').first().click({ button: 'right' })
  await page.getByRole('menuitem', { name: 'View code' }).click()
  await expect(page.getByTestId('stitchkit-code-text')).toContainText(/<h1>Welcome back<\/h1>/)
})
