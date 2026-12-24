import { expect, type Page, test } from '@playwright/test'

const workspace = { id: 'ws', name: 'Team', role: 'editor', createdAt: '2026-01-01', updatedAt: null }
const project = { id: 'p1', workspaceId: 'ws', name: 'App', description: '', key: 'AD', mode: 'kanban', productGoal: '', createdAt: '2026-01-01', taskCount: 0 }
const epic = {
  id: 'epic', number: 1, key: 'AD-1', type: 'epic', parentId: null, title: 'Sign in', status: null, role: null, assigneeId: null, assigneeEmail: null, featureCode: 'AUTH-001',
  projectId: 'p1', description: '', acceptanceCriteria: '', points: null, priority: 'medium', rank: 1, sprintId: null,
  startDate: null, dueDate: null, publishedAt: '2026-01-01', createdBy: 'me', createdAt: '2026-01-01', updatedAt: '2026-01-01',
}
const specOf = (body: string, version = 1) => ({
  id: 'doc', epicId: 'epic', kind: 'spec', title: 'Spec', status: 'draft', version, sections: { body }, sourceDocumentId: null, sourceVersion: null,
  stale: false, approvedBy: null, approvedAt: null, createdBy: 'me', updatedAt: '2026-01-01',
})

// The spec tab as the PM sees it. Writes are kept, so a saved spec is read back. The first refuseSaves saves conflict.
async function openSpec(page: Page, body: string | null, refuseSaves = 0) {
  let spec = body === null ? null : specOf(body)
  const writes: Array<{ method: string; body: unknown }> = []
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const path = new URL(request.url()).pathname
    const tail = path.split('/projects/p1')[1]
    if (request.method() !== 'GET' && tail?.includes('/documents')) {
      const sent = request.postDataJSON()
      writes.push({ method: request.method(), body: sent })
      if (writes.length <= refuseSaves) {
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
  return writes
}

test('the PM starts a spec from an empty text, previews it, and saves it as it was typed', async ({ page }) => {
  const writes = await openSpec(page, null)
  await page.getByTestId('epic-doc-draft-button').click()
  const editor = page.getByRole('textbox', { name: 'Spec', exact: true })
  await expect(editor).toHaveValue('')
  await expect(page.getByTestId('epic-doc-save-button')).toBeDisabled()

  const text = '## Any heading I like\n\nBR1: one\nBR2: two\n\n- a point'
  await editor.fill(text)
  await page.getByTestId('epic-spec-preview-tab').click()
  await expect(page.getByTestId('epic-spec-preview').getByRole('heading', { name: 'Any heading I like' })).toBeVisible()
  await expect(page.getByTestId('epic-spec-preview').getByRole('listitem')).toHaveText('a point')
  await page.getByTestId('epic-spec-write-tab').click()
  await expect(editor).toHaveValue(text)

  await page.getByTestId('epic-doc-save-button').click()
  await expect(editor).toHaveCount(0)
  expect(writes).toEqual([{ method: 'POST', body: { kind: 'spec', title: 'Spec', sections: { body: text } } }])
  // Lines typed one per row stay one per row.
  const rules = page.getByTestId('epic-spec-preview').getByText('BR1: one')
  expect(await rules.evaluate((node) => (node as HTMLElement).innerText)).toBe('BR1: one\nBR2: two')
})

test('a refused save keeps what the PM typed', async ({ page }) => {
  const writes = await openSpec(page, '## Problem\n\nToo slow', 1)
  await page.getByTestId('epic-doc-edit-button').click()
  const editor = page.getByTestId('epic-doc-section-body')
  await expect(editor).toHaveValue('## Problem\n\nToo slow')
  await editor.fill('## Problem\n\nToo slow on old phones')
  await page.getByTestId('epic-doc-save-button').click()
  await expect(page.getByTestId('epic-doc-inline-editor').locator('[data-slot="field-error"]')).toBeVisible()
  await expect(editor).toHaveValue('## Problem\n\nToo slow on old phones')
  await page.getByTestId('epic-doc-save-button').click()
  await expect(page.getByTestId('epic-spec-preview')).toContainText('Too slow on old phones')
  expect(writes.at(-1)).toEqual({ method: 'PATCH', body: { expectedVersion: 1, title: 'Spec', sections: { body: '## Problem\n\nToo slow on old phones' } } })
})
