import { describe, expect, it } from 'vitest'
import { type WorkRoles, workRules } from './work-rules.utils'

const rules = (roles: Partial<WorkRoles> = {}) =>
  workRules({ userId: 'me', isPm: false, isTechLead: false, isQa: false, isBackend: false, holds: () => false, ...roles })
const mine = { type: 'task', status: 'todo', assigneeId: 'me' } as const

describe('workRules', () => {
  it('lets the PM create work and QA only bugs', () => {
    expect(rules({ isPm: true }).createTypes).toEqual(['epic', 'task', 'bug'])
    expect(rules({ isQa: true }).createTypes).toEqual(['bug'])
    expect(rules({ isTechLead: true }).createTypes).toEqual([])
  })

  it('lets the tech lead assign, and QA assign a bug', () => {
    expect(rules({ isTechLead: true }).canAssign('task')).toBe(true)
    expect(rules({ isPm: true }).canAssign('task')).toBe(false)
    expect(rules({ isQa: true }).canAssign('bug')).toBe(true)
    expect(rules({ isQa: true }).canAssign('task')).toBe(false)
  })

  it('offers an assignee every step up to review, and done only to the tech lead', () => {
    expect(rules().statusOptions(mine)).toEqual(['todo', 'in_progress', 'in_review'])
    expect(rules({ isTechLead: true }).statusOptions(mine)).toContain('done')
    expect(rules().statusOptions({ ...mine, assigneeId: 'other' })).toEqual(['todo'])
    expect(rules().statusOptions({ ...mine, status: 'done' })).toEqual(['done'])
  })

  it('lets QA send a bug back', () => {
    expect(rules({ isQa: true }).statusOptions({ type: 'bug', status: 'done', assigneeId: 'other' })).toEqual(['todo', 'done'])
  })

  it('offers a story move only to the PM, the tech lead and QA, and done only to the PM and QA', () => {
    const story = { type: 'story', status: 'in_qa', assigneeId: null } as const
    expect(rules().statusOptions(story)).toEqual(['in_qa'])
    expect(rules({ isTechLead: true }).statusOptions(story)).toEqual(['draft', 'in_design', 'ready', 'in_progress', 'in_qa'])
    expect(rules({ isPm: true }).statusOptions(story)).toContain('done')
    expect(rules({ isQa: true }).statusOptions(story)).toContain('done')
  })

  it('offers a sub-task move to its assignee, to the approvers and to members of its role', () => {
    const step = { type: 'subtask', status: 'todo', assigneeId: 'other', role: 'backend' } as const
    expect(rules().statusOptions(step)).toEqual(['todo'])
    expect(rules({ holds: (role) => role === 'backend' }).statusOptions(step)).toContain('done')
    expect(rules({ isTechLead: true }).statusOptions(step)).toContain('done')
    expect(rules().statusOptions({ ...step, assigneeId: 'me' })).toContain('done')
  })

  it('keeps content to the PM, and QA for a bug', () => {
    expect(rules({ isTechLead: true }).canEditContent({ type: 'task' })).toBe(false)
    expect(rules({ isPm: true }).canEditContent({ type: 'task' })).toBe(true)
    expect(rules({ isQa: true }).canEditContent({ type: 'bug' })).toBe(true)
  })

  it('gives the contract to the backend', () => {
    expect(rules({ isBackend: true }).canAuthorDocument('contract')).toBe(true)
    expect(rules({ isTechLead: true }).canAuthorDocument('contract')).toBe(false)
    expect(rules({ isTechLead: true }).canAuthorDocument('design')).toBe(true)
  })
})
