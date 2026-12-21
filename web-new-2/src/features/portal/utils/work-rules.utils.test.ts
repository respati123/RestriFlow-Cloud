import { describe, expect, it } from 'vitest'
import { type WorkRoles, workRules } from './work-rules.utils'

const rules = (roles: Partial<WorkRoles> = {}) =>
  workRules({ userId: 'me', isPm: false, isTechLead: false, isQa: false, isBackend: false, ...roles })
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
