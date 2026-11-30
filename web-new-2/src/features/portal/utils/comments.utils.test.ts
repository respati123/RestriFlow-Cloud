import { describe, expect, it } from 'vitest'
import type { MemberOption } from '../models/portal.model'
import { applyMention, findMentionQuery, formatRelativeTime, mentionedMemberIds, splitMentions, suggestMembers } from './comments.utils'

const members: MemberOption[] = [
  { id: 'u1', email: 'ana.dev@corp.test' },
  { id: 'u2', email: 'budi@corp.test' },
  { id: 'u3', email: 'banana@corp.test' },
]

describe('findMentionQuery', () => {
  it('finds the @query the caret is in', () => {
    expect(findMentionQuery('hi @an', 6)).toEqual({ start: 3, query: 'an' })
    expect(findMentionQuery('@', 1)).toEqual({ start: 0, query: '' })
    expect(findMentionQuery('line\n@bu', 8)).toEqual({ start: 5, query: 'bu' })
  })

  it('ignores an @ inside a word or after a space was typed', () => {
    expect(findMentionQuery('mail@corp', 9)).toBeNull()
    expect(findMentionQuery('hi @ana ', 8)).toBeNull()
  })
})

describe('applyMention', () => {
  it('replaces the query with the handle and moves the caret after it', () => {
    expect(applyMention('hi @an there', 3, 6, 'ana.dev')).toEqual({ text: 'hi @ana.dev  there', caret: 12 })
  })
})

describe('suggestMembers', () => {
  it('puts handles that start with the query first and limits the list', () => {
    expect(suggestMembers(members, 'b').map((m) => m.id)).toEqual(['u3', 'u2'])
    expect(suggestMembers(members, 'an').map((m) => m.id)).toEqual(['u1', 'u3'])
    expect(suggestMembers(members, '', 2)).toHaveLength(2)
    expect(suggestMembers(members, 'zzz')).toEqual([])
  })
})

describe('mentionedMemberIds', () => {
  it('reads mentions from the final text only', () => {
    expect(mentionedMemberIds('ping @ana.dev and @budi.', members)).toEqual(['u1', 'u2'])
    expect(mentionedMemberIds('ping @budiman', members)).toEqual([])
    expect(mentionedMemberIds('mail budi@corp.test', members)).toEqual([])
  })
})

describe('splitMentions', () => {
  it('marks @mentions and keeps the rest as text', () => {
    expect(splitMentions('hi @ana.dev, see this')).toEqual([
      { text: 'hi ', mention: false },
      { text: '@ana.dev', mention: true },
      { text: ', see this', mention: false },
    ])
    expect(splitMentions('mail budi@corp.test')).toEqual([{ text: 'mail budi@corp.test', mention: false }])
  })
})

describe('formatRelativeTime', () => {
  const now = Date.parse('2026-11-30T12:00:00Z')
  it('speaks in minutes, hours and days, then falls back to the date', () => {
    expect(formatRelativeTime('2026-11-30T11:59:40Z', 'en-US', now)).toBe('now')
    expect(formatRelativeTime('2026-11-30T11:37:00Z', 'en-US', now)).toBe('23 minutes ago')
    expect(formatRelativeTime('2026-11-30T09:00:00Z', 'en-US', now)).toBe('3 hours ago')
    expect(formatRelativeTime('2026-11-29T10:00:00Z', 'en-US', now)).toBe('yesterday')
    expect(formatRelativeTime('2026-11-01T10:00:00Z', 'en-US', now)).toBe('Nov 1, 2026')
    expect(formatRelativeTime('not a date', 'en-US', now)).toBe('not a date')
  })
})
