import { expect, type Page, test } from '@playwright/test'

const workspace = { id: 'ws', name: 'Team', role: 'editor', createdAt: '2026-01-01', updatedAt: null }
const project = { id: 'p1', workspaceId: 'ws', name: 'App', description: '', key: 'AD', mode: 'kanban', productGoal: '', createdAt: '2026-01-01', taskCount: 1 }
const base = {
  projectId: 'p1', description: '', acceptanceCriteria: '', points: null, priority: 'medium', rank: 1, sprintId: null,
  startDate: null, dueDate: null, publishedAt: '2026-01-01', createdBy: 'other', createdAt: '2026-01-01', updatedAt: '2026-01-01',
}
const epic = { ...base, id: 'epic', number: 1, key: 'AD-1', type: 'epic', parentId: null, title: 'Sign in', status: null, role: null, assigneeId: null, assigneeEmail: null, featureCode: 'AUTH-001' }
const ticket = { ...base, id: 'task', number: 2, key: 'AD-2', type: 'task', parentId: 'epic', title: 'Session endpoint', status: 'todo', role: 'backend', assigneeId: 'me', assigneeEmail: 'me@example.test', isTicket: true }
const spec = { id: 'doc', epicId: 'epic', kind: 'spec', title: 'Spec', status: 'approved', version: 1, sections: {}, sourceDocumentId: null, sourceVersion: null, stale: false, approvedBy: 'other', approvedAt: '2026-01-01', createdBy: 'other', updatedAt: '2026-01-01' }
const contract = { ...spec, id: 'contract', kind: 'contract', title: 'Contract', status: 'draft', approvedBy: null, approvedAt: null }
const details = { repo: '', goal: 'Create a session', scope: '', designNotes: '', codeFollow: '', codeTouch: '', ticketAcs: [], requiredTests: [], outOfScope: '', skills: [], size: null, usesApi: true, openQuestions: '' }
const readiness = { ready: false, failing: [{ item: 4, rule: 'Contract', reason: 'The API contract is not published' }], override: null, startable: false, canStart: false, startMissing: [] }

// The project screen as one member sees it; every endpoint it does not need answers empty.
async function openAs(page: Page, disciplines: string[], query: string, notifications: unknown[] = []) {
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    const tail = path.split('/projects/p1')[1]
    let data: unknown = {}
    if (path === '/api/me') data = { user: { id: 'me', email: 'me@example.test' } }
    else if (path === '/api/workspaces') data = { workspaces: [workspace] }
    else if (path.endsWith('/notifications')) data = { notifications, unreadCount: notifications.length }
    else if (path === '/api/workspaces/ws/members') data = { members: [{ id: 'me', email: 'me@example.test', role: 'editor', joinedAt: '2026-01-01' }] }
    else if (path === '/api/workspaces/ws/projects') data = { projects: [project] }
    else if (tail === '/members') data = { members: [{ userId: 'me', email: 'me@example.test', disciplines }] }
    else if (tail === '/issues') data = { issues: new URL(route.request().url()).searchParams.get('type') === 'epic' ? [epic] : [epic, ticket] }
    else if (tail === '/issues/task' || tail === '/issues/AD-2') data = { issue: ticket }
    else if (tail === '/issues/epic' || tail === '/issues/AD-1') data = { issue: epic }
    else if (tail?.endsWith('/ticket')) data = { ticket: { issue: ticket, details, readiness } }
    else if (tail?.endsWith('/documents')) data = { documents: [spec, contract], blocked: { spec: null, design: null, contract: null } }
    else if (tail?.endsWith('/criteria')) data = { criteria: [] }
    else if (tail?.endsWith('/tickets')) data = { tickets: [], load: [] }
    else if (tail?.endsWith('/ui-designs')) data = { designs: [], approvedAt: null, approvedBy: null, stale: false }
    else if (tail?.endsWith('/comments')) data = { comments: [] }
    else if (tail?.endsWith('/checklist')) data = { items: [] }
    else if (tail?.endsWith('/activity')) data = { events: [] }
    else if (tail?.endsWith('/links')) data = { links: [] }
    else if (tail === '/sprints') data = { sprints: [] }
    else if (tail === '/releases') data = { releases: [] }
    else if (tail === '/wip-limits') data = { limits: [] }
    else if (tail === '/backlog') data = { sprints: [], backlog: { items: [ticket], nextCursor: null } }
    await route.fulfill({ json: { data, meta: { nextCursor: null } } })
  })
  await page.goto(`/w/ws/projects?project=p1&${query}`)
}

test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'desktop', 'The rules do not depend on the viewport')
})

test('a developer moves their own ticket up to review and changes nothing else', async ({ page }) => {
  await openAs(page, ['backend'], 'view=issues&issue=task')
  await expect(page.getByTestId('project-detail-ticket-summary')).toContainText('The API contract is not published')
  await expect(page.getByTestId('project-detail-ticket-approve')).toHaveCount(0)
  await expect(page.getByTestId('project-detail-priority')).toBeDisabled()
  await expect(page.getByTestId('project-detail-assignee')).toBeDisabled()
  await expect(page.getByTestId('project-sidebar-new-issue')).toHaveCount(0)
  await page.getByTestId('project-detail-status').click()
  await expect(page.getByRole('option')).toHaveText(['To do', 'In progress', 'In review'])
})

test('the tech lead assigns and finishes a ticket but does not rewrite it', async ({ page }) => {
  await openAs(page, ['tech_lead'], 'view=issues&issue=task')
  await expect(page.getByTestId('project-detail-assignee')).toBeEnabled()
  await expect(page.getByTestId('project-detail-priority')).toBeDisabled()
  await page.getByTestId('project-detail-status').click()
  await expect(page.getByRole('option')).toHaveText(['To do', 'In progress', 'In review', 'Done'])
})

test('the PM writes tickets and leaves assigning to the tech lead', async ({ page }) => {
  await openAs(page, ['pm'], 'view=issues&issue=task')
  await expect(page.getByTestId('project-detail-priority')).toBeEnabled()
  await expect(page.getByTestId('project-detail-assignee')).toBeDisabled()
  await page.keyboard.press('Escape')
  await page.getByTestId('project-sidebar-new-issue').click()
  await page.getByTestId('project-create-issue-type').click()
  await expect(page.getByRole('option')).toHaveText(['Epic', 'Task', 'Bug'])
})

test('QA can report a bug and a developer cannot', async ({ page }) => {
  await openAs(page, ['qa'], 'view=board')
  await page.getByTestId('project-new-issue-button').click()
  await expect(page.getByTestId('project-create-issue-type')).toHaveText('Bug')
  await openAs(page, ['backend'], 'view=board')
  await expect(page.getByTestId('project-board-grid')).toBeVisible()
  await expect(page.getByTestId('project-new-issue-button')).toHaveCount(0)
})

test('only the PM adds tickets to an epic', async ({ page }) => {
  await openAs(page, ['tech_lead'], 'view=specs&epic=epic&tab=tickets')
  await expect(page.getByTestId('epic-pipeline-step-contract')).toBeVisible()
  await expect(page.getByTestId('epic-split-role')).toHaveCount(0)
  await openAs(page, ['pm'], 'view=specs&epic=epic&tab=tickets')
  await expect(page.getByTestId('epic-split-role')).toBeVisible()
})

test('the backend publishes the contract', async ({ page }) => {
  await openAs(page, ['backend'], 'view=specs&epic=epic&tab=contract')
  await expect(page.getByTestId('epic-doc-approve-button')).toHaveText('Publish')
})

test('a handover notification says what happened', async ({ page }) => {
  const notification = { id: 'n1', kind: 'contract_published', link: '/w/ws/projects', data: { actor: 'Ana', key: 'AD-1', title: 'Sign in' }, readAt: null, createdAt: '2026-01-01' }
  await openAs(page, ['frontend'], 'view=issues', [notification])
  await page.getByTestId('portal-notifications-trigger').click()
  await expect(page.getByText('Ana published the API contract of AD-1 · Sign in').first()).toBeVisible()
})

test('the assignee reads which ticket stopped blocking theirs', async ({ page }) => {
  const notification = { id: 'n1', kind: 'ticket_unblocked', link: '/w/ws/projects', data: { actor: 'Ana', key: 'AUTH-001-FE-1', title: 'Sign in page', blocker: 'AUTH-001-BE-1' }, readAt: null, createdAt: '2026-01-01' }
  await openAs(page, ['frontend'], 'view=issues', [notification])
  await page.getByTestId('portal-notifications-trigger').click()
  await expect(page.getByText('AUTH-001-BE-1 is done, so AUTH-001-FE-1 · Sign in page no longer waits for another ticket')).toBeVisible()
})
