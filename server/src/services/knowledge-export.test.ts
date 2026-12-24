import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { EPIC_DOCUMENT_SECTIONS, type EpicDocumentKind } from '@/models/epic-document'
import { databaseEnabled } from '@/testing/database'
import { type IssueWorld, openIssueWorld, type Person } from '@/testing/issue-world'
import { addEpicCriterion } from '@/services/acceptance-criteria'
import { approveEpicDocument, createEpicDocument } from '@/services/epic-documents'
import { publishIssue } from '@/services/issue-backlog'
import { createIssue } from '@/services/issues'
import { deleteKnowledgePage, saveKnowledgePage } from '@/services/knowledge'
import { exportKnowledge } from '@/services/knowledge-export'
import { createProductFlow } from '@/services/product-flows'

const sections = (kind: EpicDocumentKind) => Object.fromEntries(EPIC_DOCUMENT_SECTIONS[kind].map((name) => [name, `${kind} ${name} text`]))

describe.skipIf(!databaseEnabled)('knowledge export', () => {
  let world: IssueWorld

  beforeAll(async () => {
    world = await openIssueWorld()
  })

  afterAll(async () => {
    await world.close()
  })

  const run = (who: Person) => exportKnowledge(world.db, world.workspaceId, world.as(who))
  const page = (title: string) => ({ title, summary: `About ${title}`, category: 'product', body: `${title} body` })

  test('puts the written pages, the published documents, the flows and the request list behind one index', async () => {
    const { db, scope } = world
    await saveKnowledgePage(db, world.workspaceId, world.as('pm'), 'shop', page('Shop'))
    await saveKnowledgePage(db, world.workspaceId, world.as('pm'), 'gone', page('Gone'))
    await deleteKnowledgePage(db, world.workspaceId, world.as('pm'), 'gone')

    const epic = await createIssue(db, scope, world.as('pm'), { type: 'epic', title: 'Sign in', featurePrefix: 'AUTH' })
    const spec = await createEpicDocument(db, scope, world.as('pm'), epic.id, { kind: 'spec', sections: sections('spec') })
    await publishIssue(db, scope, world.as('pm'), epic.id)
    await addEpicCriterion(db, scope, world.as('pm'), epic.id, { title: 'Signs up', given: 'a new email', when: 'the user signs up', then: ['the home page opens'] })
    await approveEpicDocument(db, scope, world.as('pm'), epic.id, spec.id)
    await createEpicDocument(db, scope, world.as('dev'), epic.id, { kind: 'contract', sections: sections('contract') })
    const draft = await createIssue(db, scope, world.as('pm'), { type: 'epic', title: 'Secret plan', featurePrefix: 'PLAN' })
    await createEpicDocument(db, scope, world.as('pm'), draft.id, { kind: 'spec', sections: sections('spec') })
    const flow = await createProductFlow(db, scope, world.as('pm'), { name: 'Checkout', description: 'From cart to paid', nodes: [{ id: 'a', kind: 'start', label: 'Cart' }] })

    const tree = [{ id: 'f1', kind: 'folder', name: 'Auth', children: [{ id: 'r1', kind: 'request', name: 'Log in', method: 'post', url: 'https://admin:hunter2@api.internal.test/login?token=abc123', headers: [{ id: 'h1', name: 'Authorization', value: 'Bearer live-secret', enabled: true }], body: '{"password":"p4ss"}' }] }]
    await db`UPDATE commits SET snapshot = (${JSON.stringify({ tree, variables: { globals: [], environments: [] } })}::text)::jsonb WHERE workspace_id = ${world.workspaceId}`

    const { files } = await run('pm')
    const epicFile = `epics/${epic.key}.md`
    expect(Object.keys(files).sort()).toEqual(['INDEX.md', 'api-requests.md', epicFile, `flows/${flow.id}.md`, 'pages/shop.md'].sort())
    expect(files['INDEX.md']).toContain('- [Shop](pages/shop.md): About Shop')
    expect(files['INDEX.md']).toContain(`(${epicFile}): spec`)
    expect(files['INDEX.md']).not.toContain('Gone')
    expect(files['INDEX.md']).not.toContain('Secret plan')
    expect(files['pages/shop.md']).toContain('Shop body')
    expect(files[epicFile]).toContain('## spec\n\nspec body text')
    expect(files[epicFile]).toContain('the home page opens')
    // A contract that is not published yet stays out.
    expect(files[epicFile]).not.toContain('contract endpoints text')
    expect(files[`flows/${flow.id}.md`]).toContain('flowchart')
    expect(files['api-requests.md']).toContain('POST /login Log in')
    for (const secret of ['hunter2', 'abc123', 'live-secret', 'p4ss', 'api.internal.test']) expect(JSON.stringify(files)).not.toContain(secret)
  })

  test('the version is the same for every member and changes with the content', async () => {
    const first = (await run('pm')).version
    expect((await run('viewer')).version).toBe(first)
    await saveKnowledgePage(world.db, world.workspaceId, world.as('pm'), 'more', page('More'))
    expect((await run('pm')).version).not.toBe(first)
    await world.rejectsWith(() => run('outsider'), 'WORKSPACE_NOT_FOUND')
  })
})
