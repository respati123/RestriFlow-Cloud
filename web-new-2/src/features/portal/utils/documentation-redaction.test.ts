import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isSensitiveName, redactText, shownValue } from './documentation-redaction'

describe('documentation redaction', () => {
  // The cases live with the server rules; this file is a copy of them.
  it('uses the same rules file as the server', () => {
    expect(readFileSync('src/features/portal/utils/redaction.ts', 'utf8')).toBe(readFileSync('../server/src/lib/redaction.ts', 'utf8'))
  })

  it('hides a token inside the value of an ordinary header', () => {
    expect(shownValue('Referer', '/x?token=sample')).toBe('/x?token=••••••')
    expect(shownValue('Accept', 'application/json')).toBe('application/json')
  })

  it('shows JSON indented, keeps references, and hides a key', () => {
    expect(redactText('{"token":"{{accessToken}}","key":"sample"}')).toBe('{\n  "token": "{{accessToken}}",\n  "key": "••••••"\n}')
    expect(isSensitiveName('key')).toBe(true)
  })
})
