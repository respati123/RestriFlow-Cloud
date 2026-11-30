import type { MemberOption } from '../models/portal.model'
import { extractMentionHandle } from './realtime-events.utils'

// A handle is the part of an email before the @, so it may hold letters, digits, dots, plus, dash and underscore.
const HANDLE = '[\\w.+-]'

// The @query the caret is in, if any: an @ at the start or after whitespace, followed by handle characters only.
export function findMentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const match = new RegExp(`(^|\\s)@(${HANDLE}*)$`).exec(text.slice(0, caret))
  if (!match) return null
  return { start: caret - match[2].length - 1, query: match[2] }
}

// Replaces the @query between start and caret with the full handle and a space, and returns where the caret goes.
export function applyMention(text: string, start: number, caret: number, handle: string): { text: string; caret: number } {
  const token = `@${handle} `
  return { text: `${text.slice(0, start)}${token}${text.slice(caret)}`, caret: start + token.length }
}

// Members whose handle or email matches the query, handles that start with it first.
export function suggestMembers(members: MemberOption[], query: string, limit = 8): MemberOption[] {
  const needle = query.toLowerCase()
  const scored = members
    .map((member) => {
      const handle = extractMentionHandle(member.email).toLowerCase()
      const score = handle.startsWith(needle) ? 0 : handle.includes(needle) || member.email.toLowerCase().includes(needle) ? 1 : -1
      return { member, score, handle }
    })
    .filter((item) => item.score >= 0)
  scored.sort((a, b) => a.score - b.score || a.handle.localeCompare(b.handle))
  return scored.slice(0, limit).map((item) => item.member)
}

// The members mentioned in the final text. Reading the text at send time also covers mentions typed by hand or deleted.
export function mentionedMemberIds(body: string, members: MemberOption[]): string[] {
  return members
    .filter((member) => {
      const handle = extractMentionHandle(member.email).replace(/[.+-]/g, '\\$&')
      // Punctuation right after a handle ends the sentence, so "@budi." still mentions budi but "@budiman" does not.
      return new RegExp(`(^|\\s)@${handle}(?!${HANDLE}*\\w)`, 'i').test(body)
    })
    .map((member) => member.id)
}

// Splits a comment into plain text and @mention parts, so mentions can be shown with emphasis.
export function splitMentions(body: string): Array<{ text: string; mention: boolean }> {
  return body
    .split(new RegExp(`((?:^|(?<=\\s))@${HANDLE}+)`))
    .filter((part) => part !== '')
    .map((part) => ({ text: part, mention: part.startsWith('@') && part.length > 1 }))
}

// "3 minutes ago", "yesterday", "2 days ago" in the reader's language. Older than a week shows the date.
export function formatRelativeTime(iso: string, locale: string, now: number = Date.now()): string {
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return iso
  const seconds = Math.round((time - now) / 1000)
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  const steps: Array<[Intl.RelativeTimeFormatUnit, number]> = [
    ['second', 60],
    ['minute', 60],
    ['hour', 24],
    ['day', 7],
  ]
  let value = seconds
  for (const [unit, size] of steps) {
    if (Math.abs(value) < size) return format.format(unit === 'second' ? 0 : value, unit === 'second' ? 'second' : unit)
    value = Math.round(value / size)
  }
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(time))
}
