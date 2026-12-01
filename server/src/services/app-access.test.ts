import { describe, expect, test } from 'bun:test'
import { appRoleFor, dbdesignRoleFor, workspaceAppAllowed } from '@/services/app-access'

describe('dbdesignRoleFor', () => {
  test('backend and tech lead edit DBDesign projects; other members read them', () => {
    expect(dbdesignRoleFor('editor', ['backend'])).toBe('editor')
    expect(dbdesignRoleFor('editor', ['tech_lead'])).toBe('editor')
    expect(dbdesignRoleFor('editor', ['pm'])).toBe('viewer')
    expect(dbdesignRoleFor('owner', [])).toBe('viewer')
    expect(dbdesignRoleFor('editor', ['ui_ux', 'qa'])).toBe('viewer')
  })

  test('a workspace viewer has no DBDesign access, and neither has a non-member', () => {
    expect(dbdesignRoleFor('viewer', ['backend'])).toBeNull()
    expect(dbdesignRoleFor(undefined, [])).toBeNull()
  })
})

describe('appRoleFor', () => {
  test('DBDesign: the account is an editor when any workspace gives editing, a viewer when it only reads', () => {
    expect(appRoleFor('dbdesign', [{ role: 'editor', disciplines: ['backend'] }])).toBe('editor')
    expect(appRoleFor('dbdesign', [{ role: 'owner', disciplines: [] }])).toBe('viewer')
    expect(appRoleFor('dbdesign', [{ role: 'editor', disciplines: ['pm'] }])).toBe('viewer')
  })

  test('DBDesign: a viewer membership or no membership gives no access', () => {
    expect(appRoleFor('dbdesign', [{ role: 'viewer', disciplines: ['backend'] }])).toBe('none')
    expect(appRoleFor('dbdesign', [])).toBe('none')
  })

  test('Stitchkit: UI/UX edits, every other member reads, and a non-member has no access', () => {
    expect(appRoleFor('stitchkit', [{ role: 'editor', disciplines: ['ui_ux'] }])).toBe('editor')
    expect(appRoleFor('stitchkit', [{ role: 'owner', disciplines: [] }])).toBe('viewer')
    expect(appRoleFor('stitchkit', [{ role: 'editor', disciplines: ['backend'] }])).toBe('viewer')
    expect(appRoleFor('stitchkit', [{ role: 'viewer', disciplines: [] }])).toBe('viewer')
    expect(appRoleFor('stitchkit', [])).toBe('none')
  })

  test('Stitchkit: UI/UX in one workspace makes the account an editor everywhere', () => {
    const memberships = [
      { role: 'editor', disciplines: ['backend'] },
      { role: 'editor', disciplines: ['ui_ux'] },
    ]
    expect(appRoleFor('stitchkit', memberships)).toBe('editor')
  })
})

describe('workspaceAppAllowed', () => {
  test('DBDesign: every non-viewer reads, only backend and tech lead write', () => {
    expect(workspaceAppAllowed('dbdesign', 'editor', ['tech_lead'], true)).toBe(true)
    expect(workspaceAppAllowed('dbdesign', 'editor', ['frontend'], false)).toBe(true)
    expect(workspaceAppAllowed('dbdesign', 'editor', ['frontend'], true)).toBe(false)
    expect(workspaceAppAllowed('dbdesign', 'editor', ['pm'], true)).toBe(false)
    expect(workspaceAppAllowed('dbdesign', 'owner', [], false)).toBe(true)
    expect(workspaceAppAllowed('dbdesign', 'owner', [], true)).toBe(false)
  })

  test('Stitchkit: anyone not a viewer reads, only UI/UX writes', () => {
    expect(workspaceAppAllowed('stitchkit', 'editor', ['frontend'], false)).toBe(true)
    expect(workspaceAppAllowed('stitchkit', 'editor', ['frontend'], true)).toBe(false)
    expect(workspaceAppAllowed('stitchkit', 'editor', ['ui_ux'], true)).toBe(true)
    expect(workspaceAppAllowed('stitchkit', 'owner', [], true)).toBe(false)
  })

  test('a viewer of the workspace is refused for both apps', () => {
    expect(workspaceAppAllowed('stitchkit', 'viewer', ['ui_ux'], false)).toBe(false)
    expect(workspaceAppAllowed('dbdesign', 'viewer', ['backend'], false)).toBe(false)
  })
})
