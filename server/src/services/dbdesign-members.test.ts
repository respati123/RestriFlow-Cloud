import { describe, expect, test } from 'bun:test'
import { dbdesignMembersFrom } from '@/services/dbdesign-members'

describe('dbdesignMembersFrom', () => {
  test('each member of a linked workspace gets the DBDesign role that their workspace role gives', () => {
    const team = [
      { id: 'u1', email: 'backend@t.dev', role: 'editor', disciplines: ['backend'] },
      { id: 'u2', email: 'pm@t.dev', role: 'editor', disciplines: ['pm'] },
      { id: 'u3', email: 'owner@t.dev', role: 'owner', disciplines: [] },
      { id: 'u4', email: 'reader@t.dev', role: 'viewer', disciplines: ['frontend'] },
    ]
    expect(dbdesignMembersFrom([team])).toEqual([
      { sub: 'u1', email: 'backend@t.dev', role: 'editor' },
      { sub: 'u2', email: 'pm@t.dev', role: 'editor' },
      { sub: 'u3', email: 'owner@t.dev', role: 'editor' },
      { sub: 'u4', email: 'reader@t.dev', role: 'viewer' },
    ])
  })

  test('someone in two linked workspaces gets the stronger role, whichever workspace gives it', () => {
    const reader = [{ id: 'u1', email: 'a@t.dev', role: 'viewer', disciplines: ['pm'] }]
    const editor = [{ id: 'u1', email: 'a@t.dev', role: 'editor', disciplines: ['frontend'] }]
    expect(dbdesignMembersFrom([reader, editor])).toEqual([{ sub: 'u1', email: 'a@t.dev', role: 'editor' }])
    expect(dbdesignMembersFrom([editor, reader])).toEqual([{ sub: 'u1', email: 'a@t.dev', role: 'editor' }])
  })

  test('no linked workspaces means no members', () => {
    expect(dbdesignMembersFrom([])).toEqual([])
  })
})
