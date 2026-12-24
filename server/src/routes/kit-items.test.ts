import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

type Item = { kind: string; role: string; name: string; description: string; source?: string; uses: string[]; files?: Record<string, string> }

describe.skipIf(!databaseEnabled)('kit items', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let admin: TestAccount
  let owner: TestAccount
  let editor: TestAccount
  let workspaceId: string
  // The defaults are shared by every test run on this database, so each run uses its own skill names.
  const name = (label: string) => `${label}-${crypto.randomUUID().slice(0, 8)}`
  const skillFiles = (skillName: string, body = 'Write tests first.') => ({ 'SKILL.md': `---\nname: ${skillName}\ndescription: "Use when adding an endpoint."\n---\n\n${body}\n` })
  const skillBody = (skillName: string, body?: string) => ({ kind: 'skill', role: 'backend', files: skillFiles(skillName, body) })
  const workflowBody = (workflowName: string, uses: string[]) => ({
    kind: 'workflow',
    role: 'backend',
    files: {
      'SKILL.md': `---\nname: ${workflowName}\ndescription: "Implement one ticket."\nuses: [${uses.join(', ')}]\nsteps:\n  - title: "Write the code"\n    skill: ${uses[0]}\n---\n\n# /${workflowName}\n`,
    },
  })

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    admin = await http.signInAdmin()
    owner = await http.signUp('kit-owner')
    editor = await http.signUp('kit-editor')
    workspaceId = await http.createWorkspace(owner, `Kit ${crypto.randomUUID()}`)
    await http.inviteAndAccept(owner, workspaceId, editor, 'editor')
  })

  afterAll(async () => {
    await db.close()
  })

  const kit = (token: string, query = '') => http.call('GET', `/api/workspaces/${workspaceId}/kit${query}`, { token })
  const items = (response: { json: unknown }) => (response.json as unknown as { data: { items: Item[] } }).data.items
  const one = (response: { json: unknown }) => (response.json as unknown as { data: { item: Item } }).data.item
  const code = (response: { json: unknown }) => (response.json as unknown as { code: string }).code
  const bundle = (token: string, role: string) => http.call('GET', `/api/workspaces/${workspaceId}/kit/bundle?role=${role}`, { token })
  const versionOf = (response: { json: unknown }) => (response.json as unknown as { data: { version: number } }).data.version
  const publish = (token: string) => http.call('POST', `/api/workspaces/${workspaceId}/kit/publish`, { token })
  const keyOf = async (member: TestAccount) => {
    const created = await http.call('POST', '/api/me/mcp-keys', { token: member.token, body: { name: 'kit agent', validDays: 30 } })
    const { secret } = created.json.data as { secret: string }
    await http.mcp(secret, 'tools/call', { name: 'planning_guide', arguments: {} })
    return secret
  }
  const call = async (key: string, tool: string, args: Record<string, unknown>) => {
    const result = (await http.mcp(key, 'tools/call', { name: tool, arguments: args })).json.result as { content: Array<{ text: string }>; isError: boolean }
    return { isError: result.isError, value: JSON.parse(result.content[0].text) }
  }

  test('only the app admin writes defaults, and a member sees them in the list and the bundle', async () => {
    const skillName = name('backend-api')
    expect(code(await http.call('PUT', `/api/admin/kit/${skillName}`, { token: owner.token, body: skillBody(skillName) }))).toBe('ADMIN_REQUIRED')
    expect((await http.call('PUT', `/api/admin/kit/${skillName}`, { token: admin.token, body: skillBody(skillName) })).status).toBe(200)
    expect(items(await kit(editor.token, '?role=backend')).some((item) => item.name === skillName)).toBe(false)
    expect((await http.call('POST', '/api/admin/kit/publish', { token: admin.token })).status).toBe(200)
    expect(items(await kit(editor.token, '?role=backend')).find((item) => item.name === skillName)).toMatchObject({ kind: 'skill', source: 'global', description: 'Use when adding an endpoint.' })
    const bundle = await http.call('GET', `/api/workspaces/${workspaceId}/kit/bundle?role=backend`, { token: editor.token })
    expect(items(bundle).find((item) => item.name === skillName)?.files?.['SKILL.md']).toContain(`name: ${skillName}`)
    expect((await http.call('DELETE', `/api/admin/kit/${skillName}`, { token: admin.token })).status).toBe(204)
  })

  test('the admin reads the defaults of one role with their files', async () => {
    const skillName = name('backend-cache')
    await http.call('PUT', `/api/admin/kit/${skillName}`, { token: admin.token, body: skillBody(skillName) })
    const bundle = await http.call('GET', '/api/admin/kit/bundle?role=backend', { token: admin.token })
    expect(items(bundle).find((item) => item.name === skillName)?.files?.['SKILL.md']).toContain(`name: ${skillName}`)
    expect(code(await http.call('GET', '/api/admin/kit/bundle?role=backend', { token: owner.token }))).toBe('ADMIN_REQUIRED')
    await http.call('DELETE', `/api/admin/kit/${skillName}`, { token: admin.token })
  })

  test('the admin defaults bundle lists the default stacks that apply to the role, in its stacks field', async () => {
    const stackName = name('go-default')
    const stack = { kind: 'stack', role: 'common', appliesTo: ['backend'], files: { 'rules.md': '# Go rules' } }
    await http.call('PUT', `/api/admin/kit/${stackName}`, { token: admin.token, body: stack })
    const backend = (await http.call('GET', '/api/admin/kit/bundle?role=backend', { token: admin.token })).json as unknown as { data: { stacks: Item[] } }
    expect(backend.data.stacks.find((item) => item.name === stackName)?.files).toEqual({ 'rules.md': '# Go rules' })
    const frontend = (await http.call('GET', '/api/admin/kit/bundle?role=frontend', { token: admin.token })).json as unknown as { data: { stacks: Item[] } }
    expect(frontend.data.stacks.some((item) => item.name === stackName)).toBe(false)
    await http.call('DELETE', `/api/admin/kit/${stackName}`, { token: admin.token })
  })

  test('the owner overrides a default in the workspace, and removing the override brings the default back', async () => {
    const skillName = name('backend-db')
    await http.call('PUT', `/api/admin/kit/${skillName}`, { token: admin.token, body: skillBody(skillName, 'Default.') })
    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
    expect(code(await http.call('PUT', `/api/workspaces/${workspaceId}/kit/${skillName}`, { token: editor.token, body: skillBody(skillName, 'Ours.') }))).toBe('ROLE_NOT_ALLOWED')
    expect(one(await http.call('PUT', `/api/workspaces/${workspaceId}/kit/${skillName}`, { token: owner.token, body: skillBody(skillName, 'Ours.') })).source).toBe('override')
    expect(one(await kit(editor.token, `/${skillName}`)).files?.['SKILL.md']).toContain('Default.')
    await publish(owner.token)
    expect(one(await kit(editor.token, `/${skillName}`)).files?.['SKILL.md']).toContain('Ours.')
    expect((await http.call('DELETE', `/api/workspaces/${workspaceId}/kit/${skillName}`, { token: owner.token })).status).toBe(204)
    await publish(owner.token)
    expect(one(await kit(editor.token, `/${skillName}`))).toMatchObject({ source: 'global' })
    await http.call('DELETE', `/api/admin/kit/${skillName}`, { token: admin.token })
  })

  test('a workflow may use only skills of its role that exist, and its frontmatter must name the folder', async () => {
    const skillName = name('backend-review')
    const workflowName = `rf-backend-${skillName}`
    await http.call('PUT', `/api/admin/kit/${skillName}`, { token: admin.token, body: skillBody(skillName) })
    expect(code(await http.call('PUT', `/api/admin/kit/${workflowName}`, { token: admin.token, body: workflowBody(workflowName, ['no-such-skill']) }))).toBe('KIT_INPUT_INVALID')
    expect((await http.call('PUT', `/api/admin/kit/${workflowName}`, { token: admin.token, body: workflowBody(workflowName, [skillName]) })).status).toBe(200)
    expect(code(await http.call('PUT', `/api/admin/kit/${name('other')}`, { token: admin.token, body: workflowBody(workflowName, [skillName]) }))).toBe('KIT_INPUT_INVALID')
    await http.call('DELETE', `/api/admin/kit/${workflowName}`, { token: admin.token })
    await http.call('DELETE', `/api/admin/kit/${skillName}`, { token: admin.token })
  })

  test('input is checked on the server: a path-like name, a script file, or an unknown role is refused', async () => {
    const path = `/api/workspaces/${workspaceId}/kit`
    expect(code(await http.call('PUT', `${path}/..%2Fetc`, { token: owner.token, body: skillBody('x') }))).toBe('KIT_INPUT_INVALID')
    expect(code(await http.call('PUT', `${path}/${name('x')}`, { token: owner.token, body: { kind: 'skill', role: 'devops', files: {} } }))).toBe('KIT_INPUT_INVALID')
    const scripted = { kind: 'skill', role: 'backend', files: { ...skillFiles(name('y')), 'run.sh': 'rm -rf /' } }
    expect(code(await http.call('PUT', `${path}/${name('y')}`, { token: owner.token, body: scripted }))).toBe('KIT_INPUT_INVALID')
    expect(code(await kit(owner.token, '?role=nope'))).toBe('KIT_INPUT_INVALID')
  })

  test('a stranger cannot tell the workspace exists', async () => {
    const stranger = await http.signUp('kit-stranger')
    expect(code(await kit(stranger.token))).toBe('WORKSPACE_NOT_FOUND')
  })

  test('agents read the published kit: a draft waits for a publish, and a publish raises a role version only when its content changed', async () => {
    const skillName = name('backend-queue')
    await http.call('PUT', `/api/admin/kit/${skillName}`, { token: admin.token, body: skillBody(skillName, 'First.') })
    expect(items(await bundle(editor.token, 'backend')).some((item) => item.name === skillName)).toBe(false)
    expect((await bundle(owner.token, 'backend')).json.data).toMatchObject({ canManage: true })
    expect((await bundle(editor.token, 'backend')).json.data).toMatchObject({ canManage: false })

    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
    const first = await bundle(editor.token, 'backend')
    expect(items(first).find((item) => item.name === skillName)?.files?.['SKILL.md']).toContain('First.')
    const version = versionOf(first)

    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
    expect(versionOf(await bundle(editor.token, 'backend'))).toBe(version)

    await http.call('PUT', `/api/admin/kit/${skillName}`, { token: admin.token, body: skillBody(skillName, 'Second.') })
    expect(versionOf(await bundle(editor.token, 'backend'))).toBe(version)
    expect((await publish(owner.token)).status).toBe(200)
    expect(versionOf(await bundle(editor.token, 'backend'))).toBe(version)

    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
    const second = await bundle(editor.token, 'backend')
    expect(versionOf(second)).toBe(version + 1)
    expect(items(second).find((item) => item.name === skillName)?.files?.['SKILL.md']).toContain('Second.')
    await http.call('DELETE', `/api/admin/kit/${skillName}`, { token: admin.token })
  })

  test('an agent reads a picked stack with kit_stack_read: its rules, one file by path, and only the picked stack', async () => {
    const stackName = name('go-read')
    const files = { 'rules.md': '# Go rules', 'references/API-CONTRACTS.md': '# Contracts' }
    await http.call('PUT', `/api/admin/kit/${stackName}`, { token: admin.token, body: { kind: 'stack', role: 'common', appliesTo: ['backend'], files } })
    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
    const editorKey = await keyOf(editor)
    const read =(args: Record<string, unknown>) => call(editorKey, 'kit_stack_read', { workspaceId, role: 'backend', name: stackName, ...args })

    expect((await read({})).value.code).toBe('KIT_NOT_FOUND')
    await http.call('PUT', `/api/workspaces/${workspaceId}/kit/stacks`, { token: owner.token, body: { role: 'backend', names: [stackName] } })
    expect((await read({})).value.code).toBe('KIT_NOT_FOUND')
    await publish(owner.token)
    expect(await read({})).toEqual({ isError: false, value: { name: stackName, path: 'rules.md', text: '# Go rules' } })
    expect(await read({ path: 'references/API-CONTRACTS.md' })).toEqual({
      isError: false,
      value: { name: stackName, path: 'references/API-CONTRACTS.md', text: '# Contracts' },
    })
    expect((await read({ path: '../../etc/passwd' })).value.code).toBe('KIT_NOT_FOUND')
    expect((await call(editorKey, 'kit_stack_read', { workspaceId, role: 'frontend', name: stackName })).value.code).toBe('KIT_NOT_FOUND')
    const stranger = await http.signUp('kit-stack-stranger')
    expect((await call(await keyOf(stranger), 'kit_stack_read', { workspaceId, role: 'backend', name: stackName })).isError).toBe(true)

    const listed = (await call(editorKey, 'kit_bundle', { workspaceId, role: 'backend' })).value.stacks.find((item: Item) => item.name === stackName)
    expect(listed).toEqual({ name: stackName, files: { 'rules.md': '# Go rules' }, more: ['references/API-CONTRACTS.md'] })

    await http.call('PUT', `/api/workspaces/${workspaceId}/kit/stacks`, { token: owner.token, body: { role: 'backend', names: [] } })
    await publish(owner.token)
    await http.call('DELETE', `/api/admin/kit/${stackName}`, { token: admin.token })
    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
  })

  test('the command line publishes and installs the kit through MCP, with the same checks', async () => {
    const ownerKey = await keyOf(owner)
    const editorKey = await keyOf(editor)
    const skillName = name('frontend-component')
    const published = await call(ownerKey, 'kit_item_save', { scope: 'workspace', workspaceId, kind: 'skill', role: 'frontend', name: skillName, files: skillFiles(skillName, 'Use the house components.') })
    expect(published.isError).toBe(false)
    expect(published.value.item.source).toBe('workspace')
    expect((await call(editorKey, 'kit_item_save', { scope: 'workspace', workspaceId, kind: 'skill', role: 'frontend', name: skillName, files: skillFiles(skillName) })).value.code).toBe('ROLE_NOT_ALLOWED')
    expect((await call(ownerKey, 'kit_item_save', { scope: 'global', kind: 'skill', role: 'frontend', name: skillName, files: skillFiles(skillName) })).value.code).toBe('ADMIN_REQUIRED')

    expect((await call(editorKey, 'kit_items_list', { workspaceId, role: 'frontend', kind: 'skill' })).value.items.some((item: Item) => item.name === skillName)).toBe(false)
    expect((await publish(owner.token)).status).toBe(200)
    expect((await call(editorKey, 'kit_items_list', { workspaceId, role: 'frontend', kind: 'skill' })).value.items.some((item: Item) => item.name === skillName)).toBe(true)
    const bundle = await call(editorKey, 'kit_bundle', { workspaceId, role: 'frontend' })
    expect(bundle.value.items.find((item: Item) => item.name === skillName)?.files?.['SKILL.md']).toContain('Use the house components.')

    expect((await call(ownerKey, 'kit_item_delete', { scope: 'workspace', workspaceId, name: skillName })).value.deleted).toBe(true)
    expect((await publish(owner.token)).status).toBe(200)
    expect((await call(editorKey, 'kit_bundle', { workspaceId, role: 'frontend' })).value.items.some((item: Item) => item.name === skillName)).toBe(false)
  })
})
