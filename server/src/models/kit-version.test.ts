import { describe, expect, test } from 'bun:test'
import type { KitItemRow } from '@/models/kit-item'
import { bundleContent, contentHash, nextVersion } from '@/models/kit-version'

const persona = (text: string): KitItemRow => ({
  kind: 'role',
  role: 'backend',
  name: 'backend',
  description: '',
  uses: [],
  steps: [],
  appliesTo: [],
  files: { 'AGENTS.md': text, 'rules.md': '# Rules' },
  updatedAt: new Date(0),
  updatedBy: null,
})

const skill = (name: string, body: string): KitItemRow => ({
  kind: 'skill',
  role: 'backend',
  name,
  description: 'Use when testing.',
  uses: [],
  steps: [],
  appliesTo: [],
  files: { 'SKILL.md': body },
  updatedAt: new Date(0),
  updatedBy: null,
})

describe('role content and version', () => {
  test('the same content gives the same hash whatever order the items arrive in', () => {
    const a = bundleContent([persona('# P'), skill('backend-test', 'x')], 'backend')
    const b = bundleContent([skill('backend-test', 'x'), persona('# P')], 'backend')
    expect(contentHash(a)).toBe(contentHash(b))
  })

  test('saving an item again with the same text, by someone else, does not change the content', () => {
    const before = bundleContent([skill('backend-test', 'x')], 'backend')
    const after = bundleContent([{ ...skill('backend-test', 'x'), updatedAt: new Date(5), updatedBy: 'u1' }], 'backend')
    expect(after).toBe(before)
  })

  test('a changed file changes the hash', () => {
    const before = contentHash(bundleContent([skill('backend-test', 'x')], 'backend'))
    const after = contentHash(bundleContent([skill('backend-test', 'y')], 'backend'))
    expect(after).not.toBe(before)
  })

  test('changing a picked stack rule or reference changes the role bundle hash', () => {
    const stack = (files: Record<string, string>): KitItemRow => ({
      kind: 'stack',
      role: 'common',
      name: 'go',
      description: '',
      uses: [],
      steps: [],
      appliesTo: ['backend'],
      files,
      updatedAt: new Date(0),
      updatedBy: null,
    })
    const role = [persona('# P')]
    const a = contentHash(bundleContent(role, 'backend', [stack({ 'rules.md': '# Go', 'references/STYLE.md': 'a' })]))
    const b = contentHash(bundleContent(role, 'backend', [stack({ 'rules.md': '# Go', 'references/STYLE.md': 'b' })]))
    expect(b).not.toBe(a)
  })

  test('the version starts at 1, stays while the content is the same, and rises by one when it changes', () => {
    const first = nextVersion(undefined, 'h1')
    expect(first).toEqual({ version: 1, hash: 'h1' })
    expect(nextVersion(first, 'h1')).toEqual(first)
    expect(nextVersion(first, 'h2')).toEqual({ version: 2, hash: 'h2' })
  })
})
