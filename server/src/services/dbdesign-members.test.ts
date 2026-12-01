import { describe, expect, test } from 'bun:test'
import { dbdesignMembersFrom } from '@/services/dbdesign-members'

describe('dbdesignMembersFrom', () => {
  test('each member of a linked workspace gets the DBDesign role that workspace gives', () => {
    const team = [
      { id: 'u1', email: 'backend@t.dev', role: 'editor', disciplines: ['backend'] },
      { id: 'u2', email: 'pm@t.dev', role: 'editor', disciplines: ['pm'] },
      { id: 'u3', email: 'owner@t.dev', role: 'owner', disciplines: [] },
    ]
    expect(dbdesignMembersFrom([team])).toEqual([
      { sub: 'u1', email: 'backend@t.dev', role: 'editor' },
      { sub: 'u2', email: 'pm@t.dev', role: 'viewer' },
      { sub: 'u3', email: 'owner@t.dev', role: 'viewer' },
    ])
  })

  test('someone in two linked workspaces gets the stronger role, whichever workspace gives it', () => {
    const first = [{ id: 'u1', email: 'a@t.dev', role: 'editor', disciplines: ['pm'] }]
    const second = [{ id: 'u1', email: 'a@t.dev', role: 'editor', disciplines: ['tech_lead'] }]
    expect(dbdesignMembersFrom([first, second])).toEqual([{ sub: 'u1', email: 'a@t.dev', role: 'editor' }])
    expect(dbdesignMembersFrom([second, first])).toEqual([{ sub: 'u1', email: 'a@t.dev', role: 'editor' }])
  })

  test('workspace viewers are left out', () => {
    const team = [{ id: 'u1', email: 'v@t.dev', role: 'viewer', disciplines: ['backend'] }]
    expect(dbdesignMembersFrom([team])).toEqual([])
  })

  test('no linked workspaces means no members', () => {
    expect(dbdesignMembersFrom([])).toEqual([])
  })
})
