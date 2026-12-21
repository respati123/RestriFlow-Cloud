import { expect, type Page, test } from '@playwright/test'

const workspace = { id: 'ws', name: 'Team', role: 'editor', createdAt: '2026-01-01', updatedAt: null }
const stored = { slug: 'shop', title: 'Shop', summary: 'What the shop sells', category: 'product', area: null, version: 1, updatedAt: '2026-01-01', updatedBy: 'pm@example.test', body: '## Goods\n\nWe sell coffee.' }

interface Options {
  canWrite?: { all: boolean; areas: string[] }
  conflict?: boolean
}

// An in-memory knowledge API, enough for the page to publish, reload and delete.
async function openAs(page: Page, options: Options = {}) {
  const pages: Array<typeof stored> = [{ ...stored }]
  const writes: Array<{ method: string; slug: string; body: Record<string, unknown> | null }> = []
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url())
    const path = url.pathname
    const method = route.request().method()
    let data: unknown = {}
    if (path === '/api/me') data = { user: { id: 'me', email: 'me@example.test' } }
    else if (path === '/api/workspaces') data = { workspaces: [workspace] }
    else if (path.endsWith('/notifications')) data = { notifications: [], unreadCount: 0 }
    else if (path === '/api/workspaces/ws/knowledge') data = { pages, canWrite: options.canWrite ?? { all: true, areas: [] } }
    else if (path === '/api/workspaces/ws/knowledge-export') data = { version: 'abc', files: { 'INDEX.md': '# Project knowledge\n\n- [Shop](pages/shop.md): What the shop sells' } }
    else if (path.endsWith('/history')) data = { versions: [{ version: 1, savedAt: '2026-01-01', savedBy: 'pm@example.test' }] }
    else if (path.startsWith('/api/workspaces/ws/knowledge/')) {
      const slug = path.split('/').at(-1) ?? ''
      const at = pages.findIndex((entry) => entry.slug === slug)
      if (method === 'GET') data = { page: pages[at] }
      else {
        const body = method === 'PUT' ? route.request().postDataJSON() : null
        writes.push({ method, slug, body })
        if (options.conflict) return route.fulfill({ status: 409, json: { error: 'Someone else saved this page.', code: 'KNOWLEDGE_CONFLICT' } })
        if (method === 'DELETE') {
          pages.splice(at, 1)
          return route.fulfill({ status: 204 })
        }
        const saved = { ...stored, ...body, slug, version: at < 0 ? 1 : pages[at].version + 1 }
        if (at < 0) pages.push(saved)
        else pages[at] = saved
        data = { page: saved }
      }
    }
    await route.fulfill({ json: { data, meta: { nextCursor: null } } })
  })
  await page.goto('/w/ws/knowledge')
  return writes
}

test('a writer reads, publishes a new page, edits it, previews the index and deletes it', async ({ page }, info) => {
  const writes = await openAs(page)
  await expect(page.getByTestId('knowledge-content')).toContainText('We sell coffee.')
  await page.screenshot({ path: `test-results/${info.project.name}-knowledge.png`, fullPage: true })

  await page.getByTestId('knowledge-new').click()
  await expect(page.getByTestId('knowledge-save')).toBeDisabled()
  await page.getByLabel('Title').fill('Opening hours')
  await expect(page.getByLabel('Page name')).toHaveValue('opening-hours')
  await page.getByLabel('Summary').fill('When the shop is open')
  await page.getByLabel('Content (Markdown)').fill('Every day.')
  await page.getByTestId('knowledge-save').click()
  await expect(page.getByTestId('knowledge-content')).toContainText('Every day.')
  expect(writes.at(-1)).toMatchObject({ method: 'PUT', slug: 'opening-hours', body: { title: 'Opening hours', category: 'product', area: null } })
  expect(writes.at(-1)?.body).not.toHaveProperty('expectedVersion')

  await page.getByTestId('knowledge-edit').click()
  await page.getByLabel('Content (Markdown)').fill('Weekdays only.')
  await page.getByTestId('knowledge-save').click()
  await expect(page.getByTestId('knowledge-content')).toContainText('Weekdays only.')
  expect(writes.at(-1)?.body).toMatchObject({ expectedVersion: 1 })

  await page.getByTestId('knowledge-index').click()
  await expect(page.getByTestId('knowledge-index-preview')).toContainText('pages/shop.md')

  await page.getByTestId('knowledge-item-opening-hours').click()
  await page.getByTestId('knowledge-delete').click()
  await page.getByTestId('knowledge-delete-dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page.getByTestId('knowledge-item-opening-hours')).toHaveCount(0)
  expect(writes.at(-1)).toMatchObject({ method: 'DELETE', slug: 'opening-hours' })
  // No horizontal scroll at phone width.
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
})

test('a new page cannot take the name of an existing one, and a refused publish keeps the text', async ({ page }) => {
  await openAs(page, { conflict: true })
  await page.getByTestId('knowledge-new').click()
  await page.getByLabel('Title').fill('Shop')
  await expect(page.getByText('A page with this name already exists.')).toBeVisible()
  await expect(page.getByTestId('knowledge-save')).toBeDisabled()

  await page.getByTestId('knowledge-item-shop').click()
  await page.getByTestId('knowledge-edit').click()
  await page.getByLabel('Content (Markdown)').fill('My careful text.')
  await page.getByTestId('knowledge-save').click()
  await expect(page.getByTestId('knowledge-editor')).toContainText('Someone else saved this page.')
  await expect(page.getByLabel('Content (Markdown)')).toHaveValue('My careful text.')
})

test('a reader without write rights sees the pages and no write actions', async ({ page }) => {
  await openAs(page, { canWrite: { all: false, areas: [] } })
  await expect(page.getByTestId('knowledge-content')).toContainText('We sell coffee.')
  for (const id of ['knowledge-new', 'knowledge-edit', 'knowledge-delete']) await expect(page.getByTestId(id)).toHaveCount(0)
})

test('a frontend engineer only writes the frontend architecture page', async ({ page }) => {
  await openAs(page, { canWrite: { all: false, areas: ['frontend'] } })
  await expect(page.getByTestId('knowledge-content')).toBeVisible()
  await expect(page.getByTestId('knowledge-edit')).toHaveCount(0)
  await page.getByTestId('knowledge-new').click()
  await expect(page.getByTestId('knowledge-category')).toBeDisabled()
  await expect(page.getByTestId('knowledge-category')).toContainText('Architecture')
  await expect(page.getByTestId('knowledge-area')).toContainText('Frontend')
})
