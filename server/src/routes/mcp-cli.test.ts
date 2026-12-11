import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { createDecipheriv, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, type KeyObject } from 'node:crypto'
import type { SQL } from 'bun'
import { createSession } from '@/services/auth'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

// The command line signs in through the browser, like the desktop app, and then talks to MCP with its session token.
describe.skipIf(!databaseEnabled)('the command line sign-in and MCP access', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let owner: TestAccount
  let workspaceId: string

  function publicKey(): string {
    const pair = generateKeyPairSync('x25519')
    return pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(12).toString('base64url')
  }

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    owner = await http.signUp('cli-owner')
    workspaceId = await http.createWorkspace(owner, 'Command line')
  })

  afterAll(async () => {
    await db.close()
  })

  test('approving a command line sign-in creates a session of client cli', async () => {
    const approved = await http.call('POST', '/api/desktop-login/approve', { token: owner.token, body: { publicKey: publicKey(), deviceName: 'laptop', client: 'cli' } })
    expect(approved.status).toBe(201)
    expect(typeof (approved.json.data as { box: string }).box).toBe('string')
    const sessions = await http.call('GET', '/api/me/sessions', { token: owner.token })
    expect((sessions.json.data as { sessions: Array<{ client: string }> }).sessions.some((session) => session.client === 'cli')).toBe(true)
  })

  test('a cli session token lists and calls MCP tools; a browser session token is refused', async () => {
    const token = await cliTokenFor(owner)

    const listed = await http.mcp(token, 'tools/list', {})
    const names = (listed.json.result as { tools: Array<{ name: string }> }).tools.map((tool) => tool.name)
    expect(names).toContain('planning_list')
    expect(names).toContain('member_add')

    const refused = await http.mcp(await createSession(db, owner.user.id, 'web', 'browser'), 'tools/list', {})
    expect(refused.status).toBe(401)
  })

  test('a cli session must read the playbook before it writes, as a key does', async () => {
    const token = await cliTokenFor(owner)
    const early = await http.mcp(token, 'tools/call', { name: 'issue_comment', arguments: { workspaceId } })
    expect(JSON.parse((early.json.result as { content: Array<{ text: string }> }).content[0].text).code).toBe('MCP_GUIDE_REQUIRED')
    await http.mcp(token, 'tools/call', { name: 'planning_guide', arguments: { workspaceId } })
    const later = await http.mcp(token, 'tools/call', { name: 'issue_comment', arguments: { workspaceId } })
    expect(JSON.stringify(later.json)).not.toContain('MCP_GUIDE_REQUIRED')
  })

  // The desktop app and the command line share one stored sign-in, so a desktop session reaches MCP too.
  test('a desktop session token lists MCP tools', async () => {
    expect((await http.mcp(owner.token, 'tools/list', {})).status).toBe(200)
  })

  // Signs in as the command line would: approve with a key of its own, and keep the session token it gets back.
  async function cliTokenFor(account: TestAccount): Promise<string> {
    const pair = generateKeyPairSync('x25519')
    const key = pair.publicKey.export({ format: 'der', type: 'spki' }).subarray(12).toString('base64url')
    const approved = await http.call('POST', '/api/desktop-login/approve', { token: account.token, body: { publicKey: key, client: 'cli' } })
    return openBox(pair.privateKey, (approved.json.data as { box: string }).box)
  }
})

// The desktop and command line open the same box format; see services/desktop-box.ts.
function openBox(privateKey: KeyObject, box: string): string {
  const spki = Buffer.from('302a300506032b656e032100', 'hex')
  const data = Buffer.from(box, 'base64url')
  const serverRaw = data.subarray(1, 33)
  const iv = data.subarray(33, 45)
  const tag = data.subarray(45, 61)
  const serverKey = createPublicKey({ key: Buffer.concat([spki, serverRaw]), format: 'der', type: 'spki' })
  const clientRaw = createPublicKey(privateKey).export({ format: 'der', type: 'spki' }).subarray(12)
  const shared = diffieHellman({ privateKey, publicKey: serverKey })
  const key = Buffer.from(hkdfSync('sha256', shared, Buffer.concat([serverRaw, clientRaw]), Buffer.from('api-docs desktop sign-in v1'), 32))
  const decipher = createDecipheriv('aes-256-gcm', key, iv)
  decipher.setAAD(Buffer.concat([Buffer.from([1]), serverRaw]))
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data.subarray(61)), decipher.final()]).toString('utf8')
}
