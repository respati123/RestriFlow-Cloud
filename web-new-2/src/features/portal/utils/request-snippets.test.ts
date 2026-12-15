import { describe, expect, it } from 'vitest'
import type { ApiNode } from '../models/portal.model'
import { buildAxiosSnippet, buildCurlSnippet, buildFetchSnippet } from './request-snippets'

const samplePost: ApiNode = {
  id: 'req-1',
  kind: 'request',
  name: 'Create order',
  method: 'POST',
  url: 'https://api.example.test/v1/orders',
  auth: { type: 'bearer', token: 'real-secret-token' },
  params: [{ id: 'p1', name: 'dryRun', value: 'true', enabled: true }],
  headers: [
    { id: 'h1', name: 'X-Trace-Id', value: 'abc-123', enabled: true },
    { id: 'h2', name: 'X-Api-Key', value: 'secret-value', enabled: true },
  ],
  bodyMode: 'json',
  body: '{"item":"book","password":"raw-password"}',
}

describe('request-snippets', () => {
  it('generates redacted cURL snippet without leaking secrets', () => {
    const curl = buildCurlSnippet(samplePost)
    expect(curl).toContain("curl -X POST 'https://api.example.test/v1/orders?dryRun=true'")
    expect(curl).toContain("'Authorization: Bearer <token>'")
    expect(curl).toContain("'X-Api-Key: ••••••'")
    expect(curl).not.toContain('real-secret-token')
    expect(curl).not.toContain('secret-value')
    expect(curl).not.toContain('raw-password')
  })

  it('generates JavaScript fetch snippet with parsed JSON body', () => {
    const code = buildFetchSnippet(samplePost)
    expect(code).toContain('fetch("https://api.example.test/v1/orders?dryRun=true"')
    expect(code).toContain('method: "POST"')
    expect(code).toContain('body: JSON.stringify(')
    expect(code).not.toContain('raw-password')
  })

  it('generates Axios snippet with headers and data', () => {
    const code = buildAxiosSnippet(samplePost)
    expect(code).toContain("import axios from 'axios'")
    expect(code).toContain('method: "POST"')
    expect(code).toContain('data: {')
    expect(code).not.toContain('real-secret-token')
  })
})
