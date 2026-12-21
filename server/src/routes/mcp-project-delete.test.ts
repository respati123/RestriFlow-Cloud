import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { EPIC_DOCUMENT_SECTIONS } from '@/models/epic-document'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

type Body = Record<string, any>

const sections = (kind: 'spec' | 'design') => Object.fromEntries(EPIC_DOCUMENT_SECTIONS[kind].map((name) => [name, `${name} text`]))

describe.skipIf(!databaseEnabled)('MCP delete of project items', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let owner: TestAccount
  let pm: TestAccount
  let workspaceId: string
  const keys = { owner: '', pm: '' }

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
  async function ok(name: string, args: Body) {
    const result = await call(keys.owner, name, args)
    if (result.isError) throw new Error(`${name}: ${JSON.stringify(result.value)}`)
    return result.value
  }
  const count = async (table: string, column: string, id: string) => Number((await db`SELECT count(*) AS n FROM ${db(table)} WHERE ${db(column)} = ${id}`)[0].n)

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    owner = await http.signUp('del-owner')
    pm = await http.signUp('del-pm')
    workspaceId = await http.createWorkspace(owner, 'MCP delete')
    await http.inviteAndAccept(owner, workspaceId, pm, 'editor')
    const projects = await http.call('GET', `/api/workspaces/${workspaceId}/projects`, { token: owner.token })
    const projectId = (projects.json.data as { projects: Array<{ id: string }> }).projects[0].id
    await http.call('POST', `/api/workspaces/${workspaceId}/projects/${projectId}/members`, { token: owner.token, body: { userId: pm.user.id, disciplines: ['pm', 'tech_lead'] } })
    keys.owner = await keyOf(owner, 'owner agent')
    keys.pm = await keyOf(pm, 'pm agent')
  })

  afterAll(async () => {
    await db.close()
  })

  test('the owner previews, then deletes an epic with everything under it', async () => {
    const epic = await ok('issue_draft', { type: 'epic', title: 'Sign in', featurePrefix: 'AUTH' })
    const story = await ok('issue_draft', { type: 'story', title: 'Register', parentId: epic.id })
    const task = await ok('issue_draft', { type: 'task', title: 'Endpoint', parentId: epic.id })
    const subtask = await ok('subtask_add', { ticketId: task.id, title: 'Handler' })
    const spec = await ok('epic_document_draft', { epicId: epic.id, kind: 'spec', sections: sections('spec') })
    await ok('acceptance_criterion_add', { epicId: epic.id, flow: 'Sign in', title: 'Signs up', given: 'a', when: 'b', then: ['c'] })
    await ok('issue_comment', { issueId: story.id, body: 'On the story' })
    const other = await ok('issue_draft', { type: 'epic', title: 'Billing', featurePrefix: 'BILL' })
    const waiting = await ok('issue_draft', { type: 'task', title: 'Invoice', parentId: other.id })
    await db`INSERT INTO issue_links (id, from_id, to_id, kind, created_by) VALUES (${crypto.randomUUID()}, ${task.id}, ${waiting.id}, 'blocks', ${owner.user.id})`

    const preview = await ok('issue_delete', { issueIds: ['AUTH-001'] })
    expect(preview).toMatchObject({ deleted: false, total: 4, documents: 1, acceptanceCriteria: 1, comments: 1, unblocked: [waiting.key] })
    expect(preview.items.map((item: Body) => item.title).sort()).toEqual(['Endpoint', 'Handler', 'Register', 'Sign in'])
    expect(await count('issues', 'id', epic.id)).toBe(1)

    // Neither a PM nor a tech lead may delete, nor even list what would go.
    for (const args of [{ issueIds: [epic.id] }, { issueIds: [epic.id], confirm: preview.confirm }]) {
      expect((await call(keys.pm, 'issue_delete', args)).value.code).toBe('ROLE_NOT_ALLOWED')
    }

    // Something added after the preview makes its confirm value stale.
    await ok('issue_draft', { type: 'story', title: 'Reset password', parentId: epic.id })
    expect((await call(keys.owner, 'issue_delete', { issueIds: [epic.id], confirm: preview.confirm })).value.code).toBe('DELETE_PREVIEW_OUTDATED')
    expect(await count('issues', 'id', epic.id)).toBe(1)

    const fresh = await ok('issue_delete', { issueIds: [epic.id] })
    const done = await ok('issue_delete', { issueIds: [epic.id], confirm: fresh.confirm })
    expect(done).toMatchObject({ deleted: true, total: 5 })
    for (const id of [epic.id, story.id, task.id, subtask.id]) expect(await count('issues', 'id', id)).toBe(0)
    expect(await count('planning_documents', 'id', spec.id)).toBe(0)
    expect(await count('planning_comments', 'target_id', story.id)).toBe(0)
    expect(await count('issues', 'id', waiting.id)).toBe(1)
    expect((await call(keys.owner, 'issue_read', { issueId: epic.id })).value.code).toBe('ISSUE_NOT_FOUND')
  })

  test('several issues go in one call, and an unknown one stops the whole call', async () => {
    const first = await ok('issue_draft', { type: 'bug', title: 'One' })
    const second = await ok('issue_draft', { type: 'bug', title: 'Two' })

    expect((await call(keys.owner, 'issue_delete', { issueIds: [first.id, 'missing'] })).value.code).toBe('ISSUE_NOT_FOUND')
    expect((await call(keys.owner, 'issue_delete', { issueIds: [] })).value.code).toBe('ISSUE_INPUT_INVALID')

    const preview = await ok('issue_delete', { issueIds: [first.key, second.key] })
    expect((await ok('issue_delete', { issueIds: [first.key, second.key], confirm: preview.confirm })).total).toBe(2)
    expect(await count('issues', 'id', first.id)).toBe(0)
    expect(await count('issues', 'id', second.id)).toBe(0)
  })

  test('an approved spec is deleted only together with what was built on it', async () => {
    const epic = await ok('issue_draft', { type: 'epic', title: 'Reports', featurePrefix: 'REP' })
    const spec = await ok('epic_document_draft', { epicId: epic.id, kind: 'spec', sections: sections('spec') })
    await ok('acceptance_criterion_add', { epicId: epic.id, flow: 'Export', title: 'Exports', given: 'a', when: 'b', then: ['c'] })
    await ok('epic_document_approve', { epicId: epic.id, documentId: spec.id })
    const design = await ok('epic_document_draft', { epicId: epic.id, kind: 'design', sections: sections('design') })

    const refused = await call(keys.owner, 'epic_document_delete', { epicId: epic.id, documentIds: [spec.id] })
    expect(refused.value).toMatchObject({ code: 'PLANNING_DOCUMENT_IN_USE', details: { documentIds: [design.id] } })

    const documentIds = [spec.id, design.id]
    const preview = await ok('epic_document_delete', { epicId: epic.id, documentIds })
    expect(preview).toMatchObject({ deleted: false, documents: [{ id: spec.id, kind: 'spec', status: 'approved' }, { id: design.id, kind: 'design', status: 'draft' }] })
    expect((await call(keys.pm, 'epic_document_delete', { epicId: epic.id, documentIds, confirm: preview.confirm })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await ok('epic_document_delete', { epicId: epic.id, documentIds, confirm: preview.confirm })).deleted).toBe(true)

    expect(await count('planning_documents', 'epic_id', epic.id)).toBe(0)
    expect(await count('issues', 'id', epic.id)).toBe(1)
    // The slot is free again.
    await ok('epic_document_draft', { epicId: epic.id, kind: 'spec', sections: sections('spec') })
  })
})
