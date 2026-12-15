import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { createDecipheriv, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, type KeyObject } from 'node:crypto'
import type { SQL } from 'bun'
import { EPIC_DOCUMENT_SECTIONS } from '@/models/epic-document'
import type { McpPrincipal } from '@/models/mcp'
import { createSession } from '@/services/auth'
import { isAgent } from '@/services/issues'
import { asAgent } from '@/services/mcp-access'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

describe('asAgent / isAgent for session vs key principals', () => {
  const basePrincipal: Omit<McpPrincipal, 'kind' | 'keyId'> = {
    userId: 'user-1',
    roles: ['pm'],
    tools: [],
    guideVersion: '1',
    guideReadAt: null,
  }

  test('CLI session principals emit null apiKeyId while staying recognized as agents', () => {
    const actor = asAgent({ ...basePrincipal, kind: 'session', keyId: 'sess-123' })
    expect(actor).toEqual({ userId: 'user-1', apiKeyId: null, agent: true })
    expect(isAgent(actor)).toBe(true)
  })

  test('MCP key principals keep their keyId as apiKeyId and remain recognized as agents', () => {
    const actor = asAgent({ ...basePrincipal, kind: 'key', keyId: 'key-123' })
    expect(actor).toEqual({ userId: 'user-1', apiKeyId: 'key-123', agent: true })
    expect(isAgent(actor)).toBe(true)
  })

  test('MCP principals with omitted kind preserve keyId as apiKeyId', () => {
    const actor = asAgent({ ...basePrincipal, keyId: 'key-456' })
    expect(actor).toEqual({ userId: 'user-1', apiKeyId: 'key-456', agent: true })
    expect(isAgent(actor)).toBe(true)
  })
})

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

  test('a cli session can call acceptance_criterion_add with clientRequestId without hitting api_key_id FKs', async () => {
    const token = await cliTokenFor(owner)
    const projects = await http.call('GET', `/api/workspaces/${workspaceId}/projects`, { token: owner.token })
    const projectId = (projects.json.data as { projects: Array<{ id: string }> }).projects[0].id
    await http.call('POST', `/api/workspaces/${workspaceId}/projects/${projectId}/members`, {
      token: owner.token,
      body: { userId: owner.user.id, disciplines: ['pm'] },
    })
    const epic = await http.call('POST', `/api/workspaces/${workspaceId}/projects/${projectId}/issues`, {
      token: owner.token,
      body: { type: 'epic', title: 'CLI Acceptance Criteria', featurePrefix: 'CLIA' },
    })
    expect(epic.status).toBe(201)
    const spec = Object.fromEntries(EPIC_DOCUMENT_SECTIONS.spec.map((name) => [name, `${name} text`]))
    await http.call('POST', `/api/workspaces/${workspaceId}/projects/${projectId}/issues/CLIA-001/documents`, {
      token: owner.token,
      body: { kind: 'spec', sections: spec },
    })

    await http.mcp(token, 'tools/call', { name: 'planning_guide', arguments: { workspaceId } })
    const added = await http.mcp(token, 'tools/call', {
      name: 'acceptance_criterion_add',
      arguments: {
        workspaceId,
        epicId: 'CLIA-001',
        flow: 'CLI Sync',
        title: 'Adds criterion from CLI session',
        given: 'a signed-in CLI session with PM discipline',
        when: 'the agent calls acceptance_criterion_add',
        then: ['criterion AC1 is saved with null api_key_id'],
        clientRequestId: 'cli-ac-req-1',
      },
    })
    expect(added.status).toBe(200)
    const result = added.json.result as { isError?: boolean; content: Array<{ text: string }> }
    expect(result.isError).not.toBe(true)
    expect(JSON.parse(result.content[0].text)).toMatchObject({ code: 'AC1', ref: 'CLIA-001/AC1' })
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
