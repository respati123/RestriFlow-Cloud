// Both the Electron (`api-docs://`) and Rust GPUI (`restriflow://`) desktop apps register custom-scheme redirects.
const defaultDesktopSignInRedirect = 'api-docs://auth/finish'
const allowedDesktopRedirects = new Set([defaultDesktopSignInRedirect, 'restriflow://auth/finish'])

// The command line listens on 127.0.0.1 for the browser to come back to. Only that exact shape is accepted.
const loopbackRedirect = /^http:\/\/127\.0\.0\.1:(\d{4,5})\/callback$/

export interface DesktopLoginRequest {
  state: string
  publicKey: string
  redirect: string
  client: 'desktop' | 'cli'
  valid: boolean
}

export function readDesktopLoginRequest(search: string): DesktopLoginRequest | null {
  const params = new URLSearchParams(search)
  const state = params.get('desktopLoginState')
  if (state === null) return null
  const publicKey = params.get('pk') ?? ''
  const redirect = params.get('redirect') ?? ''
  const loopback = loopbackRedirect.test(redirect)
  return {
    state,
    publicKey,
    redirect,
    client: loopback ? 'cli' : 'desktop',
    valid: state !== '' && publicKey !== '' && (allowedDesktopRedirects.has(redirect) || loopback),
  }
}

export function desktopSignInLink(state: string, box: string, redirect = defaultDesktopSignInRedirect): string {
  const link = new URL(redirect)
  link.searchParams.set('state', state)
  link.searchParams.set('box', box)
  return link.toString()
}
