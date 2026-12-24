import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { EPIC_DOCUMENT_SECTIONS } from '@/models/epic-document'
import { databaseEnabled } from '@/testing/database'
import { type IssueWorld, openIssueWorld } from '@/testing/issue-world'
import { addEpicCriterion } from '@/services/acceptance-criteria'
import { approveEpicDocument, createEpicDocument, listEpicDocuments, reviseEpicDocument } from '@/services/epic-documents'
import { approveEpicUiDesign, attachEpicUiDesign, listEpicUiDesigns, markLegacyUiDesignsStale } from '@/services/epic-ui-designs'
import { publishIssue } from '@/services/issue-backlog'
import { createIssue } from '@/services/issues'

const sections = Object.fromEntries(EPIC_DOCUMENT_SECTIONS.spec.map((name) => [name, `${name} text`]))
const screen = { title: 'Sign in screen', url: 'https://stitch.example/s/1', note: '390 and 1280' }

// The UI design of an epic: screens from Stitchkit, attached by UI/UX after the spec, approved by the PM.
describe.skipIf(!databaseEnabled)('epic UI designs', () => {
  let world: IssueWorld

  beforeAll(async () => {
    world = await openIssueWorld()
  })

  afterAll(async () => {
    await world.close()
  })

  const epicWithSpec = async (prefix: string, approve = true) => {
    const epic = await createIssue(world.db, world.scope, world.as('pm'), { type: 'epic', title: `Epic ${prefix}`, featurePrefix: prefix })
    await publishIssue(world.db, world.scope, world.as('pm'), epic.id)
    const spec = await createEpicDocument(world.db, world.scope, world.as('pm'), epic.id, { kind: 'spec', sections })
    await addEpicCriterion(world.db, world.scope, world.as('pm'), epic.id, { title: 'Signs in', given: 'rina@contoh.id', when: 'she signs in', then: ['the home page opens'] })
    if (approve) await approveEpicDocument(world.db, world.scope, world.as('pm'), epic.id, spec.id)
    return epic
  }

  test('UI/UX attaches a screen once the spec is approved', async () => {
    const draft = await epicWithSpec('UIA', false)
    await expect(attachEpicUiDesign(world.db, world.scope, world.as('ux'), draft.id, screen)).rejects.toMatchObject({ code: 'EPIC_DOCUMENT_BLOCKED', details: { needs: 'spec_approved' } })
    const epic = await epicWithSpec('UIB')
    await attachEpicUiDesign(world.db, world.scope, world.agent('pm'), epic.id, screen)
    await attachEpicUiDesign(world.db, world.scope, world.as('ux'), epic.id, { ...screen, title: 'Error state' })
    const list = await listEpicUiDesigns(world.db, world.scope, world.as('fe'), epic.id)
    expect(list.designs.map((design) => design.title)).toEqual(['Sign in screen', 'Error state'])
    expect(list).toMatchObject({ approvedAt: null, stale: false })
  })

  test('only UI/UX or the PM attach, with an http or https link', async () => {
    const epic = await epicWithSpec('UIC')
    await world.rejectsWith(() => attachEpicUiDesign(world.db, world.scope, world.as('dev'), epic.id, screen), 'ROLE_NOT_ALLOWED')
    await world.rejectsWith(() => attachEpicUiDesign(world.db, world.scope, world.as('ux'), epic.id, { ...screen, url: 'javascript:alert(1)' }), 'ISSUE_INPUT_INVALID')
  })

  test('a viewer who holds the UI/UX role still only reads', async () => {
    const epic = await epicWithSpec('UIV')
    await world.rejectsWith(() => attachEpicUiDesign(world.db, world.scope, world.as('viewerUx'), epic.id, screen), 'ROLE_NOT_ALLOWED')
  })

  test('only the PM approves, in the web app or through an agent key, with at least one screen', async () => {
    const epic = await epicWithSpec('UID')
    await world.rejectsWith(() => approveEpicUiDesign(world.db, world.scope, world.as('pm'), epic.id), 'ISSUE_INPUT_INVALID')
    await attachEpicUiDesign(world.db, world.scope, world.as('ux'), epic.id, screen)
    await world.rejectsWith(() => approveEpicUiDesign(world.db, world.scope, world.as('lead'), epic.id), 'ROLE_NOT_ALLOWED')
    await world.rejectsWith(() => approveEpicUiDesign(world.db, world.scope, world.as('ux'), epic.id), 'ROLE_NOT_ALLOWED')
    await world.rejectsWith(() => approveEpicUiDesign(world.db, world.scope, world.agent('ux'), epic.id), 'ROLE_NOT_ALLOWED')
    expect((await approveEpicUiDesign(world.db, world.scope, world.agent('pm'), epic.id)).approvedBy).toBe(world.people.pm)
  })

  test('a new screen takes the approval away, and a newer spec makes it stale until approved again', async () => {
    const epic = await epicWithSpec('UIE')
    await attachEpicUiDesign(world.db, world.scope, world.as('ux'), epic.id, screen)
    await approveEpicUiDesign(world.db, world.scope, world.as('pm'), epic.id)
    await attachEpicUiDesign(world.db, world.scope, world.as('ux'), epic.id, { ...screen, title: 'Locked account' })
    expect((await listEpicUiDesigns(world.db, world.scope, world.as('pm'), epic.id)).approvedAt).toBeNull()
    await approveEpicUiDesign(world.db, world.scope, world.as('pm'), epic.id)
    const spec = (await listEpicDocuments(world.db, world.scope, world.as('pm'), epic.id)).documents.find((document) => document.kind === 'spec')
    const revised = await reviseEpicDocument(world.db, world.scope, world.as('pm'), epic.id, spec?.id as string, { expectedVersion: 1, sections })
    await approveEpicDocument(world.db, world.scope, world.as('pm'), epic.id, revised.id)
    expect((await listEpicUiDesigns(world.db, world.scope, world.as('pm'), epic.id)).stale).toBe(true)
    expect((await approveEpicUiDesign(world.db, world.scope, world.as('pm'), epic.id)).stale).toBe(false)
  })

  test('the move-day script drops the approval of epics that still link to the old host', async () => {
    const old = await epicWithSpec('UIL')
    await attachEpicUiDesign(world.db, world.scope, world.as('ux'), old.id, { ...screen, url: 'https://stitchkit.old.example/p/1/screens/2?x=1' })
    await approveEpicUiDesign(world.db, world.scope, world.as('pm'), old.id)
    const fresh = await epicWithSpec('UIM')
    await attachEpicUiDesign(world.db, world.scope, world.as('ux'), fresh.id, screen)
    await approveEpicUiDesign(world.db, world.scope, world.as('pm'), fresh.id)

    expect((await markLegacyUiDesignsStale(world.db, 'Stitchkit.OLD.example', { apply: false })).map((e) => e.id)).toEqual([old.id])
    expect((await listEpicUiDesigns(world.db, world.scope, world.as('fe'), old.id)).approvedAt).not.toBeNull()
    await markLegacyUiDesignsStale(world.db, 'stitchkit.old.example', { apply: true })
    expect((await listEpicUiDesigns(world.db, world.scope, world.as('fe'), old.id)).approvedAt).toBeNull()
    expect((await listEpicUiDesigns(world.db, world.scope, world.as('fe'), fresh.id)).approvedAt).not.toBeNull()
    await expect(markLegacyUiDesignsStale(world.db, 'https://stitchkit.old.example', { apply: false })).rejects.toThrow(/without https/)
  })
})
