import { describe, expect, test } from 'bun:test'
import { createAppsClient } from '@/services/apps-client'
import type { OidcKeys } from '@/services/oidc-keys'
import { dbdesignUpstreamOf } from './dbdesign'

const id = '3264c90d-114b-4a2c-aa15-27b5b3a9bc33'

describe('dbdesign proxy routes', () => {
  test('passes only the editor routes on to the DBDesign server', () => {
    expect(dbdesignUpstreamOf('GET', '/api/dbdesign/projects')).toBe('/api/projects')
    expect(dbdesignUpstreamOf('POST', '/api/dbdesign/projects')).toBe('/api/projects')
    expect(dbdesignUpstreamOf('GET', `/api/dbdesign/projects/${id}`)).toBe(`/api/projects/${id}`)
    expect(dbdesignUpstreamOf('GET', `/api/dbdesign/projects/${id}/sql`)).toBe(`/api/projects/${id}/sql`)
    expect(dbdesignUpstreamOf('POST', `/api/dbdesign/projects/${id}/operations`)).toBe(`/api/projects/${id}/operations`)
  })

  test('passes soft delete, restore, and the trash list on to the DBDesign server', () => {
    expect(dbdesignUpstreamOf('DELETE', `/api/dbdesign/projects/${id}`)).toBe(`/api/projects/${id}`)
    expect(dbdesignUpstreamOf('POST', `/api/dbdesign/projects/${id}/restore`)).toBe(`/api/projects/${id}/restore`)
    expect(dbdesignUpstreamOf('GET', '/api/dbdesign/projects/trash')).toBe('/api/projects/trash')
  })

  test('refuses auth, admin, and malformed paths', () => {
    expect(dbdesignUpstreamOf('POST', '/api/dbdesign/auth/login')).toBeNull()
    expect(dbdesignUpstreamOf('GET', '/api/dbdesign/projects/not-a-uuid')).toBeNull()
    expect(dbdesignUpstreamOf('DELETE', `/api/dbdesign/projects/${id}/operations`)).toBeNull()
    expect(dbdesignUpstreamOf('DELETE', '/api/dbdesign/projects')).toBeNull()
    expect(dbdesignUpstreamOf('GET', `/api/dbdesign/projects/${id}/operations`)).toBeNull()
  })
})

describe('apps client forward', () => {
  test('sends the service token and keeps the app status and body', async () => {
    const seen: { url?: string; authorization?: string; method?: string; body?: string } = {}
    const fetchFn = (async (url: string, init: RequestInit) => {
      seen.url = url
      seen.method = init.method
      seen.authorization = (init.headers as Record<string, string>).authorization
      seen.body = init.body as string | undefined
      return new Response('{"error":"Hanya pemilik."}', { status: 403, headers: { 'content-type': 'application/json' } })
    }) as unknown as typeof fetch
    const keys = { signServiceToken: async () => 'service-token' } as unknown as OidcKeys
    const client = createAppsClient({ apps: { dbdesign: 'http://dbdesign.test', stitchkit: null }, keys, fetchFn })
    const answer = await client.forward('dbdesign', { id: 'u1', email: 'a@example.test', isAdmin: false }, 'POST', '/api/projects/p1/invite', '{"email":"b@example.test"}')
    expect(seen).toEqual({ url: 'http://dbdesign.test/api/projects/p1/invite', method: 'POST', authorization: 'Bearer service-token', body: '{"email":"b@example.test"}' })
    expect(answer.status).toBe(403)
    expect(await answer.text()).toBe('{"error":"Hanya pemilik."}')
  })
})
