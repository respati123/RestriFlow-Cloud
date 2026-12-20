import { describe, expect, it } from 'vitest'
import { desktopSignInLink, readDesktopLoginRequest } from './desktop-login.utils'

const valid = '?desktopLoginState=abc&redirect=api-docs%3A%2F%2Fauth%2Ffinish&pk=key'

describe('readDesktopLoginRequest', () => {
  it('returns null without a desktop state', () => {
    expect(readDesktopLoginRequest('?foo=1')).toBeNull()
  })

  it('accepts the registered redirect with a key', () => {
    expect(readDesktopLoginRequest(valid)).toEqual({
      state: 'abc',
      publicKey: 'key',
      redirect: 'api-docs://auth/finish',
      client: 'desktop',
      valid: true,
    })
  })

  it('accepts the restriflow:// custom-scheme redirect for the GPUI desktop client', () => {
    const restriflowRedirect = valid.replace('api-docs%3A%2F%2Fauth%2Ffinish', 'restriflow%3A%2F%2Fauth%2Ffinish')
    expect(readDesktopLoginRequest(restriflowRedirect)).toEqual({
      state: 'abc',
      publicKey: 'key',
      redirect: 'restriflow://auth/finish',
      client: 'desktop',
      valid: true,
    })
  })

  it('rejects any other redirect', () => {
    expect(readDesktopLoginRequest(valid.replace('api-docs%3A%2F%2Fauth%2Ffinish', 'https%3A%2F%2Fevil.test')).valid).toBe(false)
  })

  it('accepts a loopback callback of the command line, which is a cli session', () => {
    const loopback = '?desktopLoginState=abc&redirect=http%3A%2F%2F127.0.0.1%3A53124%2Fcallback&pk=key'
    expect(readDesktopLoginRequest(loopback)).toEqual({
      state: 'abc',
      publicKey: 'key',
      redirect: 'http://127.0.0.1:53124/callback',
      client: 'cli',
      valid: true,
    })
  })

  it('rejects other hosts, paths and schemes for the command line', () => {
    for (const redirect of [
      'http%3A%2F%2Flocalhost%3A53124%2Fcallback',
      'http%3A%2F%2F127.0.0.1%3A53124%2Fother',
      'https%3A%2F%2F127.0.0.1%3A53124%2Fcallback',
      'http%3A%2F%2F127.0.0.1.evil.test%2Fcallback',
    ]) {
      expect(readDesktopLoginRequest(`?desktopLoginState=abc&redirect=${redirect}&pk=key`)?.valid).toBe(false)
    }
  })

  it('rejects a request without a key', () => {
    expect(readDesktopLoginRequest('?desktopLoginState=abc&redirect=api-docs%3A%2F%2Fauth%2Ffinish').valid).toBe(false)
  })
})

describe('desktopSignInLink', () => {
  it('builds the custom-scheme link with state and box', () => {
    expect(desktopSignInLink('abc', 'box+1')).toBe('api-docs://auth/finish?state=abc&box=box%2B1')
    expect(desktopSignInLink('abc', 'box+1', 'restriflow://auth/finish')).toBe('restriflow://auth/finish?state=abc&box=box%2B1')
  })

  it('returns to the command line loopback with state and box', () => {
    expect(desktopSignInLink('abc', 'box+1', 'http://127.0.0.1:53124/callback')).toBe(
      'http://127.0.0.1:53124/callback?state=abc&box=box%2B1',
    )
  })
})
