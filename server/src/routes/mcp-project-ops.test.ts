import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { listWorkEpics } from '@/repositories/work.repository'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

type Body = Record<string, any>

// The project processes of the web app that agents run through MCP: releases and the activity of an issue.
describe.skipIf(!databaseEnabled)('MCP tools of the project processes', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let owner: TestAccount
  let pm: TestAccount
  let dev: TestAccount
  let workspaceId: string
  const keys: Record<'pm' | 'dev', string> = { pm: '', dev: '' }

  async function keyOf(member: TestAccount, name: string) {
    const created = await http.call('POST', '/api/me/mcp-keys', { token: member.token, body: { name, validDays: 30 } })
    const secret = (created.json.data as { secret: string }).secret
    await http.mcp(secret, 'tools/call', { name: 'planning_guide', arguments: {} })
    return secret
  }
  async function call(key: string, name: string, args: Body = {}) {
    const response = await http.mcp(key, 'tools/call', { name, arguments: { workspaceId, ...args } })
    const result = response.json.result as { content: Array<{ text: string }>; isError: boolean } | undefined
    return { isError: result?.isError ?? true, value: result ? JSON.parse(result.content[0].text) : response.json.error }
  }

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    owner = await http.signUp('ops-owner')
    pm = await http.signUp('ops-pm')
    dev = await http.signUp('ops-dev')
    workspaceId = await http.createWorkspace(owner, 'MCP project ops')
    for (const who of [pm, dev]) await http.inviteAndAccept(owner, workspaceId, who, 'editor')
    const projects = await http.call('GET', `/api/workspaces/${workspaceId}/projects`, { token: owner.token })
    const projectId = (projects.json.data as { projects: Array<{ id: string }> }).projects[0].id
    const members = `/api/workspaces/${workspaceId}/projects/${projectId}/members`
    await http.call('POST', members, { token: owner.token, body: { userId: pm.user.id, disciplines: ['pm'] } })
    await http.call('POST', members, { token: owner.token, body: { userId: dev.user.id, disciplines: ['backend'] } })
    keys.pm = await keyOf(pm, 'pm agent')
    keys.dev = await keyOf(dev, 'dev agent')
  })

  afterAll(async () => {
    await db.close()
  })

  test('a PM key runs a release through reopen, archive and release notes; a developer key cannot', async () => {
    const rel = await call(keys.pm, 'release_save', { name: 'v3.0.0', targetDate: '2026-12-20' })
    expect(rel.isError).toBe(false)
    const releaseId = rel.value.release.id
    expect((await call(keys.pm, 'release_publish', { releaseId })).value.release.status).toBe('released')

    const notes = await call(keys.pm, 'release_notes_generate', { releaseId })
    expect(notes.isError).toBe(false)
    expect(notes.value.release.releaseNotes).toEqual(expect.any(String))

    expect((await call(keys.dev, 'release_notes_generate', { releaseId })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.dev, 'release_reopen', { releaseId })).value.code).toBe('ROLE_NOT_ALLOWED')

    const reopened = await call(keys.pm, 'release_reopen', { releaseId })
    expect(reopened.value.release).toMatchObject({ status: 'planned', releasedAt: null })

    const archived = await call(keys.pm, 'release_archive', { releaseId })
    expect(archived.value.release.status).toBe('archived')
  })

  // A published release with one issue in it, plus a planned release the issue could be moved to.
  async function publishedRelease(label: string) {
    const issue = await call(keys.pm, 'issue_draft', { type: 'task', title: label, clientRequestId: `${label}-issue` })
    await call(keys.pm, 'issue_publish', { issueId: issue.value.id })
    const release = (await call(keys.pm, 'release_save', { name: label })).value.release
    const next = (await call(keys.pm, 'release_save', { name: `${label} next` })).value.release
    expect((await call(keys.pm, 'release_assign_issues', { releaseId: release.id, addIssueIds: [issue.value.id] })).value.release.issues).toHaveLength(1)
    expect((await call(keys.pm, 'release_publish', { releaseId: release.id })).value.release.status).toBe('released')
    return { issueId: issue.value.id as string, projectId: release.projectId as string, releaseId: release.id as string, nextId: next.id as string }
  }
  const issueIdsOf = async (releaseId: string) => ((await call(keys.pm, 'release_read', { releaseId })).value.release.issues as Array<{ id: string }>).map((row) => row.id)

  test('archiving a published release keeps its issues locked until it is reopened', async () => {
    const { issueId, releaseId, nextId } = await publishedRelease('locked')
    expect((await call(keys.pm, 'release_archive', { releaseId })).value.release).toMatchObject({ status: 'archived', releasedAt: expect.any(String) })

    for (const target of [nextId, null]) expect((await call(keys.pm, 'issue_update', { issueId, releaseId: target })).value.code).toBe('RELEASE_NOT_EDITABLE')
    await call(keys.pm, 'release_assign_issues', { releaseId: nextId, addIssueIds: [issueId] })
    expect(await issueIdsOf(releaseId)).toEqual([issueId])

    await call(keys.pm, 'release_reopen', { releaseId })
    expect((await call(keys.pm, 'issue_update', { issueId, releaseId: nextId })).isError).toBe(false)
    expect(await issueIdsOf(nextId)).toEqual([issueId])
  })

  test('adding a sprint or an epic to a release leaves issues of an archived published release alone', async () => {
    const { issueId, releaseId, nextId } = await publishedRelease('bulk')
    const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
    const sprint = await call(keys.pm, 'sprint_create', { name: 'Bulk sprint', startsOn: day(1), endsOn: day(14), clientRequestId: 'bulk-sprint' })
    const epic = await call(keys.pm, 'issue_draft', { type: 'epic', title: 'Bulk epic', featurePrefix: 'BULK', clientRequestId: 'bulk-epic' })
    await db`UPDATE issues SET sprint_id = ${sprint.value.sprint.id}, parent_id = ${epic.value.id} WHERE id = ${issueId}`
    await call(keys.pm, 'release_archive', { releaseId })

    expect((await call(keys.pm, 'release_assign_issues', { releaseId: nextId, addFromSprintId: sprint.value.sprint.id })).isError).toBe(false)
    expect((await call(keys.pm, 'release_assign_issues', { releaseId: nextId, addFromEpicId: epic.value.id })).isError).toBe(false)

    expect(await issueIdsOf(releaseId)).toEqual([issueId])
  })

  test('only a planned release is published, so publishing cannot empty one that already shipped', async () => {
    const { issueId, releaseId } = await publishedRelease('once')
    const publish = () => call(keys.pm, 'release_publish', { releaseId, incompleteAction: 'unassign' })

    expect((await publish()).value.code).toBe('RELEASE_NOT_EDITABLE')
    await call(keys.pm, 'release_archive', { releaseId })
    expect((await publish()).value.code).toBe('RELEASE_NOT_EDITABLE')

    expect(await issueIdsOf(releaseId)).toEqual([issueId])
  })

  test('tickets of an archived published release still count as released', async () => {
    const { issueId, projectId, releaseId } = await publishedRelease('shipped')
    const epic = await call(keys.pm, 'issue_draft', { type: 'epic', title: 'Shipped epic', featurePrefix: 'SHIP', clientRequestId: 'shipped-epic' })
    await db`UPDATE issues SET role = 'backend', parent_id = ${epic.value.id} WHERE id = ${issueId}`
    await call(keys.pm, 'release_archive', { releaseId })

    const row = (await listWorkEpics(db, projectId)).find((one) => one.id === epic.value.id)
    expect(row).toMatchObject({ buildTickets: 1, unreleasedBuildTickets: 0 })
  })

  test('a PM key plans sprints, orders the backlog and sets limits; a developer key cannot', async () => {
    const now = new Date()
    const day = (offset: number) => new Date(now.getTime() + offset * 86_400_000).toISOString().slice(0, 10)
    const first = await call(keys.pm, 'sprint_create', { name: 'Sprint A', startsOn: day(1), endsOn: day(14), clientRequestId: 'sprint-a' })
    expect(first.isError).toBe(false)
    const second = await call(keys.pm, 'sprint_create', { name: 'Sprint B', startsOn: day(15), endsOn: day(28), clientRequestId: 'sprint-b' })
    expect(second.isError).toBe(false)
    expect((await call(keys.dev, 'sprint_create', { name: 'Nope', startsOn: day(1), endsOn: day(2) })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.pm, 'sprint_update', { sprintId: first.value.sprint.id, goal: 'Sign in' })).value.sprint.goal).toBe('Sign in')

    const one = await call(keys.pm, 'issue_draft', { type: 'task', title: 'Ranked one', points: 3, clientRequestId: 'rank-1' })
    const two = await call(keys.pm, 'issue_draft', { type: 'task', title: 'Ranked two', points: 2, clientRequestId: 'rank-2' })
    await call(keys.pm, 'issue_publish', { issueId: one.value.id })
    await call(keys.pm, 'issue_publish', { issueId: two.value.id })
    expect((await call(keys.dev, 'backlog_rank', { issueId: two.value.id, afterId: one.value.id })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.pm, 'backlog_rank', { issueId: two.value.id, afterId: one.value.id })).isError).toBe(false)

    const added = await call(keys.pm, 'sprint_add_item', { sprintId: first.value.sprint.id, issueId: one.value.id })
    expect(added.isError).toBe(false)
    expect((await call(keys.pm, 'sprint_remove_item', { sprintId: first.value.sprint.id, issueId: one.value.id })).isError).toBe(false)
    expect((await call(keys.pm, 'sprint_add_item', { sprintId: first.value.sprint.id, issueId: one.value.id })).isError).toBe(false)
    expect((await call(keys.pm, 'sprint_start', { sprintId: first.value.sprint.id })).value.sprint.status).toBe('active')
        const closed = await call(keys.pm, 'sprint_close', { sprintId: first.value.sprint.id, carryTo: second.value.sprint.id })
    expect(closed.value.sprint.status).toBe('closed')

    expect((await call(keys.pm, 'wip_limit_set', { status: 'in_progress', limit: 3 })).value.limits).toEqual(expect.any(Array))
    expect((await call(keys.dev, 'wip_limit_set', { status: 'in_progress', limit: 2 })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.pm, 'project_settings_update', { productGoal: 'Stay signed in' })).value.productGoal).toBe('Stay signed in')
    expect((await call(keys.dev, 'project_settings_update', { productGoal: 'x' })).value.code).toBe('ROLE_NOT_ALLOWED')
  })

  test('a PM key sets a member\'s disciplines; a developer key cannot, and an unknown discipline is refused', async () => {
    expect((await call(keys.pm, 'project_member_disciplines_set', { userId: dev.user.id, disciplines: ['backend', 'qa'] })).value.disciplines).toEqual(['backend', 'qa'])
    expect((await call(keys.dev, 'project_member_disciplines_set', { userId: pm.user.id, disciplines: ['pm'] })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(keys.pm, 'project_member_disciplines_set', { userId: dev.user.id, disciplines: ['wizard'] })).value.code).toBe('PROJECT_INPUT_INVALID')
  })

  test('an issue shows its activity to a member who can see it', async () => {
    const draft = await call(keys.pm, 'issue_draft', { type: 'bug', title: 'Activity probe', clientRequestId: 'probe-1' })
    expect(draft.isError).toBe(false)
    const activity = await call(keys.pm, 'issue_activity_read', { issueId: draft.value.id })
    expect(activity.isError).toBe(false)
    expect(Array.isArray(activity.value.events)).toBe(true)
    expect(activity.value.events.length).toBeGreaterThan(0)
  })
})
