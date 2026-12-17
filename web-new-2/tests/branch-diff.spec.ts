import { expect, test, type Page } from '@playwright/test'

const workspace = { id: 'test-workspace', name: 'Test API workspace', role: 'owner', createdAt: '2026-01-01', updatedAt: null, usesBranches: true }
const branches = [
  { id: 'b-users-main', collectionKey: 'users', name: 'main', description: '', headCommitId: 'c-main' },
  { id: 'b-users-login', collectionKey: 'users', name: 'login', description: 'Add the login request', headCommitId: 'c-login' },
]
const mainTree = [
  {
    id: 'users',
    kind: 'folder',
    name: 'Users',
    children: [{ id: 'req-list', kind: 'request', name: 'List users', method: 'GET', url: '{{baseUrl}}/users', body: '' }],
  },
]
// The branch has a request main does not have yet. It must not show in the collection until the branch is merged.
const branchTree = [
  {
    id: 'users',
    kind: 'folder',
    name: 'Users',
    children: [
      { id: 'req-list', kind: 'request', name: 'List users', method: 'GET', url: '{{baseUrl}}/users', body: '' },
      { id: 'req-login', kind: 'request', name: 'Login', method: 'POST', url: '{{baseUrl}}/login', body: '' },
    ],
  },
]
const diff = {
  branch: branches[1],
  mainHeadCommitId: 'c-main',
  branchHeadCommitId: 'c-login',
  changes: [{ id: 'req-login', name: 'Login', status: 'added', method: 'POST', folder: 'Users' }],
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
    else if (path.endsWith('/sync/pull')) payload = { workspace: { ...workspace, tree: [] } }
    else if (path.endsWith('/branches/b-users-main/pull')) payload = { tree: mainTree }
    else if (path.endsWith('/branches/b-users-login/pull')) payload = { tree: branchTree }
    else if (path.endsWith('/branches/b-users-login/diff')) payload = diff
    else if (path.endsWith('/branches/b-users-login/history')) payload = { commits: [] }
    else if (path.endsWith('/branches')) payload = { branches }
    else if (path.endsWith('/members')) payload = { members: [{ id: 'm1', email: 'fixture@example.test', role: 'owner', joinedAt: '2026-01-01' }] }
    else if (path.endsWith('/notifications')) payload = { notifications: [], unreadCount: 0 }
    await route.fulfill({ json: { data: payload, meta: { nextCursor: null } } })
  })
}

test('history shows what a branch changes against main, and the collection does not show unmerged requests', async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await mockApi(page)

  await page.goto(`/w/${workspace.id}/api/history?branch=b-users-login`)
  await expect(page.getByTestId('history-branch-select')).toBeVisible()
  const table = page.getByTestId('branch-diff-table')
  await expect(table).toBeVisible()
  await expect(page.getByTestId('branch-diff-req-login')).toContainText('POST Login')
  await expect(page.getByTestId('branch-diff-req-login')).toContainText('Added')

  await page.goto(`/w/${workspace.id}/api/collections`)
  await expect(page.getByRole('button', { name: 'Expand Users' })).toContainText('1')
  await page.getByRole('button', { name: 'Expand Users' }).click()
  await expect(page.getByText('List users').first()).toBeVisible()
  await expect(page.getByText('Login', { exact: true })).toHaveCount(0)

  expect(errors).toEqual([])
})
