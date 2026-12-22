import { describe, expect, it } from 'vitest'
import { memberRoles } from './member-roles.utils'

const roles = (workspaceRole: 'owner' | 'editor' | 'viewer', disciplines: Parameters<typeof memberRoles>[0]['disciplines'] = []) =>
  memberRoles({ workspaceRole, userId: 'me', disciplines })

describe('memberRoles', () => {
  it('gives the owner every role, as the server does', () => {
    expect(roles('owner')).toMatchObject({ isOwner: true, isPm: true, isTechLead: true, isApprover: true, isUiUx: true, isQa: true })
    expect(roles('owner').rules.createTypes).toEqual(['epic', 'task', 'bug'])
    expect(roles('owner').rules.canAuthorDocument('contract')).toBe(true)
  })

  it('gives a viewer no role, whatever disciplines they hold', () => {
    expect(roles('viewer', ['pm', 'tech_lead', 'qa', 'ui_ux', 'backend'])).toMatchObject({
      isPm: false,
      isTechLead: false,
      isApprover: false,
      isUiUx: false,
      isQa: false,
    })
    expect(roles('viewer', ['qa']).rules.createTypes).toEqual([])
  })

  it('follows the project roles of an editor', () => {
    expect(roles('editor', ['pm'])).toMatchObject({ isPm: true, isTechLead: false, isApprover: true, isQa: false })
    expect(roles('editor', ['ui_ux'])).toMatchObject({ isUiUx: true, isApprover: false })
    expect(roles('editor', ['qa']).rules.createTypes).toEqual(['bug'])
    expect(roles('editor', ['backend']).rules.canAuthorDocument('contract')).toBe(true)
  })
})
