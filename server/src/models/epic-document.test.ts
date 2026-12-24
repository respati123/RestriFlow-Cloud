import { describe, expect, test } from 'bun:test'
import { blockedBy, checkSections, EPIC_DOCUMENT_SECTIONS, joinOldSpec, normalizeSections, parseSections } from '@/models/epic-document'

const full = (kind: 'spec' | 'design' | 'contract') => Object.fromEntries(EPIC_DOCUMENT_SECTIONS[kind].map((name) => [name, `  ${name} text  `]))

describe('checkSections', () => {
  test('a document with every section filled in passes', () => {
    expect(checkSections('spec', full('spec'))).toEqual({ missing: [], unknown: [] })
  })

  test('missing and blank sections are named in the order of the standard', () => {
    const sections = { ...full('design'), options: '   ', summary: undefined }
    expect(checkSections('design', sections).missing).toEqual(['summary', 'options'])
  })

  test('a section the kind does not have is reported apart', () => {
    expect(checkSections('contract', { ...full('contract'), acceptanceCriteria: 'x' }).unknown).toEqual(['acceptanceCriteria'])
  })
})

describe('normalizeSections and parseSections', () => {
  test('sections are trimmed, kept in order, and read back the same', () => {
    const stored = normalizeSections('contract', { breakingChanges: ' None ', errors: 'e', endpoints: 'p', summary: 's' })
    expect(Object.keys(stored)).toEqual(['summary', 'endpoints', 'errors', 'breakingChanges'])
    expect(stored.breakingChanges).toBe('None')
    expect(parseSections('contract', JSON.stringify(stored))).toEqual(stored)
  })

  test('content that is not a JSON object reads as no sections, such as an old Markdown document', () => {
    expect(parseSections('contract', '# PRD')).toEqual({})
    expect(parseSections('contract', '[1, 2]')).toEqual({})
  })
})

describe('joinOldSpec', () => {
  test('the named sections of an old spec become one text in their old order, without the empty ones', () => {
    const old = { goals: ' Fewer drop-offs ', problem: 'BR1: a\nBR2: b', users: 'None', flows: '—', impact: '' }
    const body = '## Problem\n\nBR1: a\nBR2: b\n\n## Goals\n\nFewer drop-offs'
    expect(joinOldSpec('spec', old)).toEqual({ body })
    expect(parseSections('spec', JSON.stringify(old))).toEqual({ body })
  })

  test('a spec with a body, and every other kind, stay as they are', () => {
    expect(joinOldSpec('spec', { body: 'None', problem: 'x' })).toEqual({ body: 'None', problem: 'x' })
    expect(joinOldSpec('design', { openQuestions: 'x' })).toEqual({ openQuestions: 'x' })
  })

  test('a spec with nothing written, or with an unknown section, is still caught', () => {
    expect(checkSections('spec', joinOldSpec('spec', { problem: 'None' }))).toEqual({ missing: ['body'], unknown: [] })
    expect(checkSections('spec', joinOldSpec('spec', { problem: 'x', extra: 'y' })).unknown).toEqual(['extra'])
  })
})

describe('blockedBy', () => {
  test('the spec is never blocked', () => {
    expect(blockedBy('spec', {})).toBeNull()
  })

  test('a design waits for an approved spec that has not moved on', () => {
    expect(blockedBy('design', {})).toBe('spec_approved')
    expect(blockedBy('design', { spec: { status: 'draft', stale: false } })).toBe('spec_approved')
    expect(blockedBy('design', { spec: { status: 'approved', stale: false } })).toBeNull()
  })

  test('a contract waits for the same as a design, not for the design', () => {
    expect(blockedBy('contract', {})).toBe('spec_approved')
    expect(blockedBy('contract', { spec: { status: 'approved', stale: false } })).toBeNull()
  })
})
