import { describe, expect, test } from 'bun:test'
import { hasRedactedMarker, holdsSecret, redactedMarker } from '@/services/api-secrets'

describe('literal secrets in text', () => {
  test.each([
    '{"username":"ana","password":"abc123"}',
    '{{baseUrl}}/orders?api_key=123456',
    'https://admin:abc123@example.test/x',
    JSON.stringify([{ statusCode: '200', content: [{ example: '{"accessToken":"abc123"}' }] }]),
  ])('finds one in %s', (text) => {
    expect(holdsSecret(text)).toBe(true)
  })

  test.each([
    '{"token":"{{accessToken}}"}',
    'Authorization: Bearer {{accessToken}}',
    'https://{{user}}:{{password}}@example.test/x',
    JSON.stringify([{ statusCode: '200', content: [{ schema: '{"properties":{"password":{"type":"string"}}}', example: '{"token_type":"Bearer","accessToken":"{{accessToken}}"}' }] }]),
    'Lists the orders of the caller. Returns 200.',
  ])('finds none in %s', (text) => {
    expect(holdsSecret(text)).toBe(false)
  })
})

describe('the redaction marker', () => {
  test('text that contains the marker is detected, so it cannot overwrite a secret', () => {
    expect(hasRedactedMarker(`{"token":"${redactedMarker}"}`)).toBe(true)
    expect(hasRedactedMarker('{"token":"{{accessToken}}"}')).toBe(false)
  })
})
