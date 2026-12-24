import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiError, request } from './api'

const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))

describe('request', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('keeps the code and details the server sent with a refusal', async () => {
    answer(403, { code: 'ROLE_NOT_ALLOWED', error: 'Not allowed', details: { needs: 'pm' } })
    const error = (await request('/x').catch((caught) => caught)) as ApiError
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 403, message: 'Not allowed', code: 'ROLE_NOT_ALLOWED', details: { needs: 'pm' } })
  })

  it('has no code when the answer is not from the server', async () => {
    answer(502, 'bad gateway')
    const error = (await request('/x').catch((caught) => caught)) as ApiError
    expect(error).toMatchObject({ status: 502, message: 'Request failed (502)' })
    expect(error.code).toBeNull()
  })
})
