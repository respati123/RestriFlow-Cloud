import { describe, expect, test } from 'vitest'
import { canWritePage, emptyDraft, slugOf } from './knowledge.model'

describe('knowledge rules', () => {
  test('a frontend engineer writes only the frontend architecture page', () => {
    const rights = { all: false, areas: ['frontend' as const] }
    expect(canWritePage(rights, { category: 'architecture', area: 'frontend' })).toBe(true)
    expect(canWritePage(rights, { category: 'architecture', area: 'mobile' })).toBe(false)
    expect(canWritePage(rights, { category: 'product', area: null })).toBe(false)
    expect(emptyDraft(rights)).toMatchObject({ category: 'architecture', area: 'frontend' })
  })

  test('a title becomes a slug the server accepts', () => {
    expect(slugOf('  Alur Pembayaran: Café & Kasir! ')).toBe('alur-pembayaran-cafe-kasir')
    expect(slugOf('日本')).toBe('')
  })
})
