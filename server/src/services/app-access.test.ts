import { describe, expect, test } from 'bun:test'
import { appRoleFor, dbdesignRoleFor, workspaceAppAllowed } from '@/services/app-access'

describe('dbdesignRoleFor', () => {
  test('the workspace role decides: owners and editors change the linked projects, whatever their discipline', () => {
    expect(dbdesignRoleFor('owner')).toBe('editor')
    expect(dbdesignRoleFor('editor')).toBe('editor')
  })

  test('a workspace viewer reads the linked projects', () => {
    expect(dbdesignRoleFor('viewer')).toBe('viewer')
  })

  test('a non-member has no DBDesign access', () => {
    expect(dbdesignRoleFor(undefined)).toBeNull()
  })
})

describe('appRoleFor', () => {
  test('DBDesign: the account is an editor when any workspace gives editing, a viewer when it only reads', () => {
    expect(appRoleFor('dbdesign', [{ role: 'editor', disciplines: ['pm'] }])).toBe('editor')
    expect(appRoleFor('dbdesign', [{ role: 'owner', disciplines: [] }])).toBe('editor')
    expect(appRoleFor('dbdesign', [{ role: 'viewer', disciplines: ['backend'] }])).toBe('viewer')
    expect(appRoleFor('dbdesign', [{ role: 'viewer', disciplines: [] }, { role: 'editor', disciplines: ['frontend'] }])).toBe('editor')
  })

  test('DBDesign: no membership gives no access', () => {
    expect(appRoleFor('dbdesign', [])).toBe('none')
  })

  test('Stitchkit: workspace owners and UI/UX edit, every other member reads, and a non-member has no access', () => {
    expect(appRoleFor('stitchkit', [{ role: 'editor', disciplines: ['ui_ux'] }])).toBe('editor')
    expect(appRoleFor('stitchkit', [{ role: 'owner', disciplines: [] }])).toBe('editor')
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
  test('DBDesign: owners and editors read and write, viewers only read', () => {
    expect(workspaceAppAllowed('dbdesign', 'editor', ['frontend'], true)).toBe(true)
    expect(workspaceAppAllowed('dbdesign', 'owner', [], true)).toBe(true)
    expect(workspaceAppAllowed('dbdesign', 'viewer', ['backend'], false)).toBe(true)
    expect(workspaceAppAllowed('dbdesign', 'viewer', ['backend'], true)).toBe(false)
  })

  test('Stitchkit: anyone not a viewer reads, workspace owners and UI/UX write', () => {
    expect(workspaceAppAllowed('stitchkit', 'editor', ['frontend'], false)).toBe(true)
    expect(workspaceAppAllowed('stitchkit', 'editor', ['frontend'], true)).toBe(false)
    expect(workspaceAppAllowed('stitchkit', 'editor', ['ui_ux'], true)).toBe(true)
    expect(workspaceAppAllowed('stitchkit', 'owner', [], true)).toBe(true)
  })

  test('a viewer of the workspace cannot write to Stitchkit, and a non-member is refused for both apps', () => {
    expect(workspaceAppAllowed('stitchkit', 'viewer', ['ui_ux'], true)).toBe(false)
    expect(workspaceAppAllowed('dbdesign', undefined, [], false)).toBe(false)
  })
})
