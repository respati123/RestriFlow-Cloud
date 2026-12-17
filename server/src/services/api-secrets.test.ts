import { describe, expect, test } from 'bun:test'
import { findLiteralSecret, hasRedactedMarker, maskSecretLiterals, redactedMarker } from '@/services/api-secrets'

describe('literal secrets in text', () => {
  test('a literal password in a JSON body is found', () => {
    expect(findLiteralSecret('{"username":"ana","password":"abc123"}')).toBe('abc123')
  })

  test('a {{variable}} reference is not a literal secret', () => {
    expect(findLiteralSecret('{"token":"{{accessToken}}"}')).toBeNull()
    expect(findLiteralSecret('Authorization: Bearer {{accessToken}}')).toBeNull()
  })

  test('a literal api key in a URL query is found', () => {
    expect(findLiteralSecret('{{baseUrl}}/orders?api_key=123456')).toBe('123456')
  })

  test('text without a sensitive name has no literal secret', () => {
    expect(findLiteralSecret('Lists the orders of the caller. Returns 200.')).toBeNull()
  })

  test('masking replaces the literal value and keeps the reference', () => {
    expect(maskSecretLiterals('{"password":"abc123","token":"{{accessToken}}"}')).toBe(`{"password":"${redactedMarker}","token":"{{accessToken}}"}`)
  })
})

describe('the redaction marker', () => {
  test('text that contains the marker is detected, so it cannot overwrite a secret', () => {
    expect(hasRedactedMarker(`{"token":"${redactedMarker}"}`)).toBe(true)
    expect(hasRedactedMarker('{"token":"{{accessToken}}"}')).toBe(false)
  })
})
