import { describe, expect, test } from 'bun:test'
import { exportPKCS8, generateKeyPair, importJWK, importPKCS8, jwtVerify, SignJWT } from 'jose'
import { createOidcKeys } from './oidc-keys'

const issuer = 'https://docs.example.test/api/oidc'

async function testPem(): Promise<string> {
  const { privateKey } = await generateKeyPair('ES256', { extractable: true })
  return exportPKCS8(privateKey)
}

const user = { id: 'user-1', email: 'ana@example.test', isAdmin: false }

describe('OIDC keys', () => {
  test('the published key set has one ES256 signing key and no private part', async () => {
    const keys = createOidcKeys({ signingKeyPem: await testPem(), keyId: '2026-11', issuer })
    const jwks = await keys.publicJwks()
    expect(jwks.keys).toHaveLength(1)
    const [key] = jwks.keys
    expect(key).toMatchObject({ kid: '2026-11', alg: 'ES256', use: 'sig', kty: 'EC', crv: 'P-256' })
    expect(key).not.toHaveProperty('d')
  })

  test('a sync token verifies for its app and names no user', async () => {
    const keys = createOidcKeys({ signingKeyPem: await testPem(), keyId: '2026-11', issuer })
    const token = await keys.signSyncToken({ audience: 'dbdesign' })
    const publicKey = await importJWK((await keys.publicJwks()).keys[0]!, 'ES256')
    const { payload } = await jwtVerify(token, publicKey, { issuer, audience: 'dbdesign', algorithms: ['ES256'] })
    expect(payload).toMatchObject({ token_use: 'sync' })
    expect(payload).not.toHaveProperty('email')
    await expect(jwtVerify(token, publicKey, { issuer, audience: 'stitchkit', algorithms: ['ES256'] })).rejects.toThrow()
  })

  test('an ID token verifies with the published key and carries the expected claims', async () => {
    const keys = createOidcKeys({ signingKeyPem: await testPem(), keyId: '2026-11', issuer })
    const token = await keys.signIdToken({ user, clientId: 'dbdesign', nonce: 'n-123' })
    const publicKey = await importJWK((await keys.publicJwks()).keys[0]!, 'ES256')
    const { payload, protectedHeader } = await jwtVerify(token, publicKey, { issuer, audience: 'dbdesign', algorithms: ['ES256'] })

    expect(protectedHeader.kid).toBe('2026-11')
    expect(payload).toMatchObject({ sub: 'user-1', email: 'ana@example.test', nonce: 'n-123', is_admin: false })
    const lifetime = (payload.exp ?? 0) - (payload.iat ?? 0)
    expect(lifetime).toBe(5 * 60)
  })

  test('an access token is accepted only for the user info endpoint', async () => {
    const pem = await testPem()
    const keys = createOidcKeys({ signingKeyPem: pem, keyId: '2026-11', issuer })
    const token = await keys.signAccessToken({ user, clientId: 'dbdesign', scope: 'openid email' })
    const claims = await keys.verifyAccessToken(token)
    expect(claims.sub).toBe('user-1')
    expect(claims.client_id).toBe('dbdesign')

    const otherAudience = await new SignJWT({ sub: 'user-1' })
      .setProtectedHeader({ alg: 'ES256', kid: '2026-11' })
      .setIssuer(issuer)
      .setAudience('https://docs.example.test/api/mcp')
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(await importPKCS8(pem, 'ES256'))
    await expect(keys.verifyAccessToken(otherAudience)).rejects.toThrow()
  })

  test('a token signed by another key is refused', async () => {
    const ours = createOidcKeys({ signingKeyPem: await testPem(), keyId: '2026-11', issuer })
    const theirs = createOidcKeys({ signingKeyPem: await testPem(), keyId: '2026-11', issuer })
    const foreign = await theirs.signAccessToken({ user, clientId: 'dbdesign', scope: 'openid' })
    await expect(ours.verifyAccessToken(foreign)).rejects.toThrow()
  })
})

describe('OIDC service tokens', () => {
  test('a service token names one app, says it is a service token, and lives one minute', async () => {
    const keys = createOidcKeys({ signingKeyPem: await testPem(), keyId: '2026-11', issuer })
    const token = await keys.signServiceToken({ user: { id: 'user-1', email: 'ana@example.test', isAdmin: true }, audience: 'stitchkit' })
    const publicKey = await importJWK((await keys.publicJwks()).keys[0]!, 'ES256')
    const { payload } = await jwtVerify(token, publicKey, { issuer, audience: 'stitchkit', algorithms: ['ES256'] })
    expect(payload).toMatchObject({ sub: 'user-1', email: 'ana@example.test', is_admin: true, token_use: 'service' })
    expect((payload.exp ?? 0) - (payload.iat ?? 0)).toBe(60)
  })

  test('a service token is not accepted as an access token for user info', async () => {
    const keys = createOidcKeys({ signingKeyPem: await testPem(), keyId: '2026-11', issuer })
    const token = await keys.signServiceToken({ user, audience: 'dbdesign' })
    await expect(keys.verifyAccessToken(token)).rejects.toThrow()
  })
})
