import { describe, expect, test } from 'bun:test'
import { AppError } from '@/lib/errors/app-error'
import { readUserName, requireUserName, USER_NAME_MAX_LENGTH } from '@/lib/user-name'

function codeOf(run: () => unknown): string | undefined {
  try {
    run()
  } catch (error) {
    return error instanceof AppError ? error.code : 'NOT_AN_APP_ERROR'
  }
  return undefined
}

describe('readUserName', () => {
  test('a missing or blank name means no name, so old clients still register', () => {
    expect(readUserName(undefined)).toBeNull()
    expect(readUserName(null)).toBeNull()
    expect(readUserName('   ')).toBeNull()
  })

  test('the name is trimmed', () => {
    expect(readUserName('  Rina Putri ')).toBe('Rina Putri')
  })

  test('1 to 80 characters are accepted', () => {
    expect(readUserName('R')).toBe('R')
    expect(readUserName('x'.repeat(USER_NAME_MAX_LENGTH))).toBe('x'.repeat(80))
  })

  test('a longer name, or a value that is not text, is NAME_INVALID', () => {
    expect(codeOf(() => readUserName('x'.repeat(USER_NAME_MAX_LENGTH + 1)))).toBe('NAME_INVALID')
    expect(codeOf(() => readUserName(42))).toBe('NAME_INVALID')
  })

  test('the length counts characters, not bytes', () => {
    expect(readUserName('é'.repeat(80))).toBe('é'.repeat(80))
    expect(codeOf(() => readUserName('é'.repeat(81)))).toBe('NAME_INVALID')
  })
})

describe('requireUserName', () => {
  test('a name is required when the person changes it', () => {
    expect(requireUserName(' Budi ')).toBe('Budi')
    expect(codeOf(() => requireUserName(''))).toBe('NAME_INVALID')
    expect(codeOf(() => requireUserName(undefined))).toBe('NAME_INVALID')
  })
})
