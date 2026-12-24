import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { databaseEnabled } from '@/testing/database'
import { type IssueWorld, openIssueWorld, type Person } from '@/testing/issue-world'
import { deleteKnowledgePage, knowledgeHistory, listKnowledge, readKnowledgePage, saveKnowledgePage } from '@/services/knowledge'

const page = (patch: Record<string, unknown> = {}) => ({ title: 'Product', summary: 'What the product is', category: 'product', body: 'A shop.', ...patch })

describe.skipIf(!databaseEnabled)('knowledge pages', () => {
  let world: IssueWorld

  beforeAll(async () => {
    world = await openIssueWorld()
  })

  afterAll(async () => {
    await world.close()
  })

  const save = (who: Person, slug: string, input: Record<string, unknown>) => saveKnowledgePage(world.db, world.workspaceId, world.as(who), slug, input)
  const read = (who: Person, slug: string, version?: number) => readKnowledgePage(world.db, world.workspaceId, world.as(who), slug, version)

  test('the PM, tech lead and backend write any page, and everyone in the workspace reads it', async () => {
    for (const who of ['pm', 'lead', 'dev'] as const) await save(who, `page-${who}`, page())
    for (const who of ['qa', 'viewer', 'plain'] as const) expect((await read(who, 'page-pm')).body).toBe('A shop.')
    await world.rejectsWith(() => read('outsider', 'page-pm'), 'WORKSPACE_NOT_FOUND')
    for (const who of ['qa', 'ux', 'plain', 'viewer'] as const) await world.rejectsWith(() => save(who, 'nope', page()), 'ROLE_NOT_ALLOWED')
  })

  test('frontend writes only the architecture of its own area', async () => {
    await save('fe', 'web-architecture', page({ category: 'architecture', area: 'frontend' }))
    for (const input of [page(), page({ category: 'architecture' }), page({ category: 'architecture', area: 'mobile' })]) {
      await world.rejectsWith(() => save('fe', 'other', input), 'ROLE_NOT_ALLOWED')
    }
    // Nor may it take over a page that belongs to someone else by relabelling it.
    await world.rejectsWith(() => save('fe', 'page-pm', page({ category: 'architecture', area: 'frontend', expectedVersion: 1 })), 'ROLE_NOT_ALLOWED')
    await world.rejectsWith(() => deleteKnowledgePage(world.db, world.workspaceId, world.as('fe'), 'page-pm'), 'ROLE_NOT_ALLOWED')
  })

  test('every save is a version, and a change must name the version it read', async () => {
    await save('pm', 'glossary', page({ category: 'glossary', body: 'first' }))
    await world.rejectsWith(() => save('pm', 'glossary', page({ category: 'glossary', body: 'blind' })), 'KNOWLEDGE_CONFLICT')
    const second = await save('lead', 'glossary', page({ category: 'glossary', body: 'second', expectedVersion: 1 }))
    expect(second.version).toBe(2)
    await world.rejectsWith(() => save('pm', 'glossary', page({ category: 'glossary', body: 'late', expectedVersion: 1 })), 'KNOWLEDGE_CONFLICT')
    expect((await knowledgeHistory(world.db, world.workspaceId, world.as('qa'), 'glossary')).map((entry) => entry.version)).toEqual([2, 1])
    expect((await read('qa', 'glossary', 1)).body).toBe('first')
  })

  test('a deleted page keeps its history and comes back under the same slug', async () => {
    await save('pm', 'old', page({ body: 'keep me' }))
    await deleteKnowledgePage(world.db, world.workspaceId, world.as('pm'), 'old')
    await world.rejectsWith(() => read('pm', 'old'), 'KNOWLEDGE_PAGE_NOT_FOUND')
    expect((await listKnowledge(world.db, world.workspaceId, world.as('pm'))).pages.map((entry) => entry.slug)).not.toContain('old')
    const revived = await save('pm', 'old', page({ body: 'again' }))
    expect(revived.version).toBe(2)
    expect((await read('pm', 'old', 1)).body).toBe('keep me')
  })

  test('the list says what the caller may write', async () => {
    const rights = async (who: Person) => (await listKnowledge(world.db, world.workspaceId, world.as(who))).canWrite
    expect(await rights('dev')).toEqual({ all: true, areas: [] })
    expect(await rights('fe')).toEqual({ all: false, areas: ['frontend'] })
    expect(await rights('viewer')).toEqual({ all: false, areas: [] })
  })

  test('refuses a bad slug, category or size', async () => {
    for (const [slug, input] of [['Bad Slug', page()], ['ok', page({ category: 'recipe' })], ['ok', page({ body: 'x'.repeat(50_001) })], ['ok', page({ title: ' ' })], ['ok', page({ area: 'frontend' })]] as const) {
      await world.rejectsWith(() => save('pm', slug, input), 'KNOWLEDGE_INPUT_INVALID')
    }
  })
})
