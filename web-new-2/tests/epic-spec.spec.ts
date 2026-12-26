import { expect, type Page, test } from '@playwright/test'

const workspace = { id: 'ws', name: 'Team', role: 'editor', createdAt: '2026-01-01', updatedAt: null }
const project = { id: 'p1', workspaceId: 'ws', name: 'App', description: '', key: 'AD', mode: 'kanban', productGoal: '', createdAt: '2026-01-01', taskCount: 0 }
const epic = {
  id: 'epic', number: 1, key: 'AD-1', type: 'epic', parentId: null, title: 'Sign in', status: null, role: null, assigneeId: null, assigneeEmail: null, featureCode: 'AUTH-001',
  projectId: 'p1', description: '', acceptanceCriteria: '', points: null, priority: 'medium', rank: 1, sprintId: null,
  startDate: null, dueDate: null, publishedAt: '2026-01-01', createdBy: 'me', createdAt: '2026-01-01', updatedAt: '2026-01-01',
}
const specOf = (body: string, version = 1, status = 'draft') => ({
  id: 'doc', epicId: 'epic', kind: 'spec', title: 'Spec', status, version, sections: { body }, sourceDocumentId: null, sourceVersion: null,
  stale: false, approvedBy: null, approvedAt: null, createdBy: 'me', updatedAt: '2026-01-01',
})

// The spec tab as the PM sees it. Writes are kept, so a saved spec is read back. The first refuseSaves saves conflict.
async function openSpec(page: Page, body: string | null, { refuseSaves = 0, status = 'draft' } = {}) {
  let spec = body === null ? null : specOf(body, 1, status)
  const writes: Array<{ method: string; body: unknown }> = []
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const tail = path.split('/projects/p1')[1]
    if (request.method() !== 'GET' && tail?.includes('/documents')) {
      const sent = request.postDataJSON()
      writes.push({ method: request.method(), body: sent })
      if (writes.length <= refuseSaves || (spec && sent.expectedVersion !== spec.version)) {
        await route.fulfill({ status: 409, json: { code: 'PLANNING_CONFLICT', error: 'Someone changed this document. Read it again.' } })
        return
      }
      spec = specOf(sent.sections.body, (spec?.version ?? 0) + 1)
      await route.fulfill({ json: { data: { document: spec } } })
      return
    }
    let data: unknown = {}
    if (path === '/api/me') data = { user: { id: 'me', email: 'me@example.test' } }
    else if (path === '/api/workspaces') data = { workspaces: [workspace] }
    else if (path.endsWith('/notifications')) data = { notifications: [], unreadCount: 0 }
    else if (path === '/api/workspaces/ws/members') data = { members: [{ id: 'me', email: 'me@example.test', role: 'editor', joinedAt: '2026-01-01' }] }
    else if (path === '/api/workspaces/ws/projects') data = { projects: [project] }
    else if (tail === '/members') data = { members: [{ userId: 'me', email: 'me@example.test', disciplines: ['pm'] }] }
    else if (tail === '/issues') data = { issues: [epic] }
    else if (tail === '/issues/epic' || tail === '/issues/AD-1') data = { issue: epic }
    else if (tail?.endsWith('/documents')) data = { documents: spec ? [spec] : [], blocked: { spec: null, design: 'spec_approved', contract: 'spec_approved' } }
    else if (tail?.endsWith('/criteria')) data = { criteria: [] }
    else if (tail?.endsWith('/tickets')) data = { tickets: [], load: [] }
    else if (tail?.endsWith('/ui-designs')) data = { designs: [], approvedAt: null, approvedBy: null, stale: false }
    else if (tail?.endsWith('/comments')) data = { comments: [] }
    else if (tail === '/sprints') data = { sprints: [] }
    else if (tail === '/releases') data = { releases: [] }
    else if (tail === '/wip-limits') data = { limits: [] }
    else if (tail === '/backlog') data = { sprints: [], backlog: { items: [], nextCursor: null } }
    await route.fulfill({ json: { data, meta: { nextCursor: null } } })
  })
  await page.goto('/w/ws/projects?project=p1&view=specs&epic=epic&tab=spec')
  return { writes, someoneElseSaves: (text: string) => { spec = specOf(text, (spec?.version ?? 0) + 1) } }
}

const editorOf = (page: Page) => page.getByRole('textbox', { name: 'Spec', exact: true })
const save = (page: Page) => page.getByTestId('epic-doc-save-button')

async function paste(page: Page, data: Record<string, string>) {
  await editorOf(page).evaluate((node, items) => {
    const clipboard = new DataTransfer()
    for (const [type, text] of Object.entries(items)) clipboard.setData(type, text)
    node.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }))
  }, data)
}

test('the PM writes a spec right away, as formatted text, and it is saved as Markdown', async ({ page }) => {
  const { writes } = await openSpec(page, null)
  const editor = editorOf(page)
  await expect(editor).toBeVisible()
  await expect(editor.locator('[data-placeholder]')).toHaveAttribute('data-placeholder', /what is out of scope/)
  await expect(save(page)).toBeDisabled()

  await editor.click()
  await page.keyboard.type('## Any heading I like')
  await page.keyboard.press('Enter')
  await page.keyboard.type('BR1: one')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('BR2: two')
  await page.keyboard.press('Enter')
  await page.keyboard.type('- a point')
  await expect(editor.getByRole('heading', { name: 'Any heading I like' })).toBeVisible()
  await expect(editor.getByRole('listitem')).toHaveText('a point')

  await save(page).click()
  await expect(save(page)).toBeDisabled()
  expect(writes).toEqual([{ method: 'POST', body: { kind: 'spec', title: 'Spec', sections: { body: '## Any heading I like\n\nBR1: one  \nBR2: two\n\n- a point' } } }])

  // The cursor stays where it was, so writing goes on after a save.
  await editor.focus()
  await page.keyboard.type(' and more')
  await expect(editor.getByRole('listitem')).toHaveText('a point and more')
  await save(page).click()
  await expect(save(page)).toBeDisabled()
  expect(writes[1]).toMatchObject({ method: 'PATCH', body: { expectedVersion: 1, sections: { body: '## Any heading I like\n\nBR1: one  \nBR2: two\n\n- a point and more' } } })
})

const MIXED = [
  '## Flows',
  'BR1: one\nBR2: two',
  '1. first\n   - inner\n2. second',
  '- [ ] open\n- [x] closed',
  '| Field | Rule |\n|---|---|\n| `user_id` | a \\| b |',
  '```mermaid\nflowchart LR\n  A["R&D"] --> B\n```',
  '![Login](https://img.example.test/a.png)',
  'GET /users/<id> for R&D in snake_case_name, see [docs](https://x.example.test/a_b?c=d&e=f)',
].join('\n\n')

test('a published spec is read only until Revise, and an edit keeps everything else in it', async ({ page }) => {
  const { writes } = await openSpec(page, MIXED, { status: 'approved' })
  const reader = page.getByTestId('epic-spec-preview')
  await expect(reader).toContainText('GET /users/<id> for R&D in snake_case_name')
  await expect(editorOf(page)).toHaveCount(0)

  await page.getByTestId('epic-doc-edit-button').click()
  const editor = editorOf(page)
  await expect(editor).toContainText('GET /users/<id> for R&D in snake_case_name')
  await expect(save(page)).toBeDisabled()
  await editor.getByRole('heading', { name: 'Flows' }).click()
  await page.keyboard.press('End')
  await page.keyboard.type(' now')
  await save(page).click()
  await expect(save(page)).toBeDisabled()

  const saved = (writes[0].body as { sections: { body: string } }).sections.body
  for (const part of ['## Flows now', 'BR1: one  \nBR2: two', '- [ ] open\n- [x] closed', '`user_id`', 'a \\| b', '```mermaid\nflowchart LR\n  A["R&D"] --> B\n```', '![Login](https://img.example.test/a.png)', '[docs](https://x.example.test/a_b?c=d&e=f)'])
    expect(saved).toContain(part)
  expect(saved).toMatch(/1\. first\n\s+- inner\n2\. second/)
  // The saved text opens as the same text.
  await page.getByTestId('epic-tab-criteria').click()
  await page.getByTestId('epic-tab-spec').click()
  await expect(editor).toContainText('GET /users/<id> for R&D in snake_case_name')
  await expect(editor.getByRole('checkbox', { name: 'closed' })).toBeChecked()
  await expect(save(page)).toBeDisabled()
})

// Tiptap's Markdown reader is an early release. A document it builds wrong takes edits without saving them.
const TRICKY = [
  '![a](https://x.test/a.png)', 'see ![a](https://x.test/a.png) ok', '- ![a](https://x.test/a.png)', '> ![a](https://x.test/a.png)', '| A |\n|---|\n| ![a](https://x.test/a.png) |',
  '| A | B |\n|---|---|\n|  | x<br>y |', '- [ ] \n- [ ] b', '- [ ] a\n- b', '- \n- b', '- - a', '- a\n\n  ```js\n  x\n  ```', '- a\n\n  | A |\n  |---|\n  | 1 |', '> - a\n> - b',
  '<details><summary>s</summary>\n\nbody\n\n</details>', '<table><tr><td>1</td></tr></table>', '<!-- note -->', 'a[^1]\n\n[^1]: n', '# One\n\n---', 'a &amp; b &lt;c&gt;',
]

test('every kind of Markdown can be edited', async ({ page }) => {
  // The quote at the end makes the editor add a line of its own.
  await openSpec(page, [...TRICKY, 'last words', '> quote'].join('\n\n'))
  const editor = editorOf(page)
  await editor.getByText('last words').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' here')
  await expect(save(page)).toBeEnabled()
  await expect(editor).toHaveAttribute('contenteditable', 'true')
  await expect(editor.getByRole('img', { name: 'a' })).toHaveCount(5)
})

test('the spec stays editable as plain Markdown when the editor cannot load', async ({ page }) => {
  await page.route('**/markdown-editor*', (route) => route.abort())
  const { writes } = await openSpec(page, '## Plain')
  await expect(editorOf(page)).toHaveValue('## Plain')
  await editorOf(page).fill('## Plain text')
  await save(page).click()
  await expect(save(page)).toBeDisabled()
  expect(writes[0]).toMatchObject({ body: { sections: { body: '## Plain text' } } })
})

test('typing and undoing leaves nothing to save', async ({ page }) => {
  await openSpec(page, MIXED)
  // The pipeline beside the spec has a Publish button too. Both would publish the saved text, not the typed one.
  const railPublish = page.getByTestId('epic-rail-approve-spec')
  await expect(railPublish).toHaveCount(1)
  await editorOf(page).getByRole('heading', { name: 'Flows' }).click()
  await page.keyboard.type('x')
  await expect(save(page)).toBeEnabled()
  await expect(page.getByTestId('epic-doc-approve-button')).toHaveCount(0)
  await expect(railPublish).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+z')
  await expect(save(page)).toBeDisabled()
  await expect(page.getByTestId('epic-doc-approve-button')).toBeVisible()
  await expect(railPublish).toHaveCount(1)
})

test('a refused save keeps what the PM typed', async ({ page }) => {
  const { writes } = await openSpec(page, '## Problem\n\nToo slow', { refuseSaves: 1 })
  const editor = editorOf(page)
  await editor.getByText('Too slow').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' on old phones')
  await save(page).click()
  await expect(page.getByTestId('epic-doc-inline-editor').locator('[data-slot="field-error"]')).toBeVisible()
  await expect(editor).toContainText('Too slow on old phones')
  await save(page).click()
  await expect(save(page)).toBeDisabled()
  expect(writes.at(-1)).toEqual({ method: 'PATCH', body: { expectedVersion: 1, title: 'Spec', sections: { body: '## Problem\n\nToo slow on old phones' } } })
})

test('unsaved text survives another tab, and the browser asks before the page closes', async ({ page }) => {
  await openSpec(page, 'Start')
  await editorOf(page).getByText('Start').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' unsaved')
  await page.getByTestId('epic-tab-criteria').click()
  await expect(editorOf(page)).toHaveCount(0)
  let asked = 0
  page.on('dialog', (dialog) => {
    asked += 1
    void dialog.accept()
  })
  await page.getByTestId('epic-tab-spec').click()
  await expect(editorOf(page)).toHaveText('Start unsaved')
  await page.reload()
  expect(asked).toBe(1)
})

test('a version saved by someone else is not overwritten', async ({ page }) => {
  const { writes, someoneElseSaves } = await openSpec(page, 'Mine')
  await editorOf(page).getByText('Mine').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' too')
  someoneElseSaves('Theirs')
  await save(page).click()
  await expect(page.getByTestId('epic-spec-outdated')).toBeVisible()
  await page.getByTestId('epic-doc-cancel-button').click()
  await expect(editorOf(page)).toHaveText('Theirs')
  expect(writes.map((write) => (write.body as { expectedVersion: number }).expectedVersion)).toEqual([1])
})

test('pasted Markdown and web pages become formatted text, without scripts', async ({ page }) => {
  await openSpec(page, null)
  await editorOf(page).click()
  await paste(page, { 'text/plain': '## Pasted\n\n- one\n- two\n' })
  await expect(editorOf(page).getByRole('heading', { name: 'Pasted' })).toBeVisible()
  await expect(editorOf(page).getByRole('listitem')).toHaveText(['one', 'two'])

  await page.evaluate(() => Object.assign(window, { hacked: false }))
  await page.keyboard.press('ControlOrMeta+a')
  await paste(page, {
    'text/plain': 'x',
    'text/html': '<h2 style="color:red" onclick="hacked=true">From a document</h2><p><b>bold</b> <a href="javascript:hacked=true">bad</a></p><img src="x" onerror="hacked=true"><script>hacked=true</script>',
  })
  await expect(editorOf(page).getByRole('heading', { name: 'From a document' })).toBeVisible()
  const html = await editorOf(page).innerHTML()
  expect(html).not.toMatch(/javascript:|onerror|onclick|<script|color/)
  expect(await page.evaluate(() => (window as unknown as { hacked: boolean }).hacked)).toBe(false)
})

test('a stored spec cannot run scripts when it is read', async ({ page }) => {
  await page.addInitScript(() => Object.assign(window, { hacked: false }))
  await openSpec(page, 'Safe\n\n<img src=x onerror="hacked=true">\n\n<b onclick="hacked=true">b</b> [bad](javascript:hacked=true) <script>hacked=true</script>', { status: 'approved' })
  const reader = page.getByTestId('epic-spec-preview')
  await expect(reader).toContainText('Safe')
  expect(await reader.evaluate((node) => [...node.querySelectorAll('*')].flatMap((item) => [...item.attributes].map((attribute) => `${attribute.name}=${attribute.value}`)).join(' '))).not.toMatch(/javascript:|onerror|onclick/)
  expect(await page.evaluate(() => (window as unknown as { hacked: boolean }).hacked)).toBe(false)
})

test('the toolbar works from the keyboard', async ({ page }) => {
  const { writes } = await openSpec(page, 'See this')
  const editor = editorOf(page)
  await editor.getByText('See this').click()
  await page.keyboard.press('ControlOrMeta+a')
  const toolbar = page.getByRole('toolbar', { name: 'Text formatting' })
  await toolbar.getByRole('button', { name: 'Heading', exact: true }).focus()
  await page.keyboard.press('ArrowRight')
  await expect(toolbar.getByRole('button', { name: 'Subheading' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(toolbar.getByRole('button', { name: 'Bold' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(toolbar.getByRole('button', { name: 'Bold' })).toHaveAttribute('aria-pressed', 'true')

  await toolbar.getByRole('button', { name: 'Link' }).focus()
  await page.keyboard.press('Enter')
  await page.getByLabel('URL', { exact: true }).fill('javascript:alert(1)')
  await page.keyboard.press('Enter')
  await expect(page.getByText('Enter an address that starts with https://')).toBeVisible()
  await page.getByLabel('URL', { exact: true }).fill('https://x.example.test')
  await page.keyboard.press('Enter')
  await expect(editor.getByRole('link', { name: 'See this' })).toHaveAttribute('href', 'https://x.example.test')
  await expect(editor).toBeFocused()

  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Enter')
  await toolbar.getByRole('button', { name: 'Table', exact: true }).click()
  await expect(editor.getByRole('table')).toBeVisible()
  await toolbar.getByRole('button', { name: 'Add row' }).click()
  await expect(editor.getByRole('row')).toHaveCount(4)
  await save(page).click()
  await expect(save(page)).toBeDisabled()
  expect((writes[0].body as { sections: { body: string } }).sections.body).toMatch(/^\[?\*\*\[?See this/)
})
