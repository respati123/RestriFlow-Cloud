import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

type Json = { code: string; data: Record<string, unknown> }
type Item = { kind: string; role: string; name: string; source?: string; pending?: boolean; files?: Record<string, string> }

// The defaults are shared by every run on this database, so each run uses its own names.
const name = (label: string) => `${label}-${crypto.randomUUID().slice(0, 8)}`
const skillFiles = (skillName: string, body: string) => ({ 'SKILL.md': `---\nname: ${skillName}\ndescription: "Use when testing publishing."\n---\n\n${body}\n` })
const skillBody = (skillName: string, body: string) => ({ kind: 'skill', role: 'mobile', files: skillFiles(skillName, body) })

describe.skipIf(!databaseEnabled)('kit publishing', () => {
  let db: SQL
  let http: ReturnType<typeof createTestHttp>
  let admin: TestAccount
  let owner: TestAccount
  let editor: TestAccount
  let workspaceId: string

  beforeAll(async () => {
    db = await openTestDatabase()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '')
    admin = await http.signInAdmin()
    owner = await http.signUp('publish-owner')
    editor = await http.signUp('publish-editor')
    workspaceId = await http.createWorkspace(owner, `Publish ${crypto.randomUUID()}`)
    await http.inviteAndAccept(owner, workspaceId, editor, 'editor')
  })

  afterAll(async () => {
    await db.close()
  })

  const ws = (path = '') => `/api/workspaces/${workspaceId}${path}`
  const get = (token: string, path: string) => http.call('GET', ws(path), { token })
  const data = (response: { json: unknown }) => (response.json as unknown as Json).data
  const items = (response: { json: unknown }) => data(response).items as Item[]
  const publishDefaults = () => http.call('POST', '/api/admin/kit/publish', { token: admin.token })
  const publishWorkspace = () => http.call('POST', ws('/kit/publish'), { token: owner.token })

  test('a draft is not in the list agents and members read, only in the owner view, and it is marked pending', async () => {
    const skillName = name('mobile-draft')
    await http.call('PUT', `/api/admin/kit/${skillName}`, { token: admin.token, body: skillBody(skillName, 'Draft.') })
    expect(items(await get(editor.token, '/kit')).some((item) => item.name === skillName)).toBe(false)
    expect(items(await get(owner.token, '/kit?view=draft')).find((item) => item.name === skillName)).toMatchObject({ pending: true })
    expect((await get(editor.token, '/kit?view=draft')).json as unknown as Json).toMatchObject({ code: 'ROLE_NOT_ALLOWED' })

    await publishDefaults()
    expect(items(await get(editor.token, '/kit')).some((item) => item.name === skillName)).toBe(true)
    expect(items(await get(owner.token, '/kit?view=draft')).find((item) => item.name === skillName)).toMatchObject({ pending: false })
    await http.call('DELETE', `/api/admin/kit/${skillName}`, { token: admin.token })
    await publishDefaults()
  })

  test('a stack reaches a role only after the owner picks it and publishes, and it only adds to the rules of the roles it applies to', async () => {
    const stackName = name('go')
    await http.call('PUT', '/api/admin/kit/backend', { token: admin.token, body: { kind: 'role', role: 'backend', files: { 'AGENTS.md': '# BE', 'rules.md': '# BE rules' } } })
    const stack = { kind: 'stack', role: 'common', appliesTo: ['backend'], files: { 'rules.md': '# Go rules\n\nUse gofmt.' } }
    expect((await http.call('PUT', `/api/admin/kit/${stackName}`, { token: admin.token, body: stack })).status).toBe(200)
    expect((await http.call('PUT', `/api/admin/kit/${name('bad')}`, { token: admin.token, body: { ...stack, role: 'backend' } })).json as unknown as Json).toMatchObject({
      code: 'KIT_INPUT_INVALID',
    })

    expect((await http.call('PUT', ws('/kit/stacks'), { token: owner.token, body: { role: 'qa', names: [stackName] } })).json as unknown as Json).toMatchObject({
      code: 'KIT_INPUT_INVALID',
    })
    expect((await http.call('PUT', ws('/kit/stacks'), { token: owner.token, body: { role: 'backend', names: ['no-such-stack'] } })).json as unknown as Json).toMatchObject({
      code: 'KIT_INPUT_INVALID',
    })
    // A role takes one stack or none.
    const otherStack = name('rust')
    await http.call('PUT', `/api/admin/kit/${otherStack}`, { token: admin.token, body: { ...stack, files: { 'rules.md': '# Rust rules' } } })
    expect((await http.call('PUT', ws('/kit/stacks'), { token: owner.token, body: { role: 'backend', names: [stackName, otherStack] } })).json as unknown as Json).toMatchObject({
      code: 'KIT_INPUT_INVALID',
    })
    await http.call('DELETE', `/api/admin/kit/${otherStack}`, { token: admin.token })
    expect(data(await http.call('PUT', ws('/kit/stacks'), { token: owner.token, body: { role: 'backend', names: [stackName] } }))).toMatchObject({ picks: [stackName] })
    // The owner's tree shows the draft pick at once; members only see it after publish.
    expect(data(await http.call('GET', ws('/kit/stacks?role=backend'), { token: owner.token }))).toMatchObject({
      pickedStacks: [{ name: stackName, files: { 'rules.md': '# Go rules\n\nUse gofmt.' } }],
    })
    expect(data(await http.call('GET', ws('/kit/stacks?role=backend'), { token: editor.token }))).toMatchObject({ pickedStacks: [] })
    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
    const before = items(await http.call('GET', ws('/kit/bundle?role=backend'), { token: editor.token }))
    expect(before.find((item) => item.name === 'backend')?.files?.['rules.md']).toBe('# BE rules')

    await publishWorkspace()
    const after = items(await http.call('GET', ws('/kit/bundle?role=backend'), { token: editor.token }))
    expect(after.find((item) => item.name === 'backend')?.files?.['rules.md']).toBe(
      `# BE rules\n\n## Stacks\n\nThis folder does not install the stacks picked for this workspace. At the start of the work, read each stack's rules.md with the kit_stack_read tool (workspaceId, role: backend, name: the stack, optional path; see common.md for CLI fallback): ${stackName}. Read its other files only when the task needs them.`,
    )
    expect(items(await http.call('GET', ws('/kit/bundle?role=frontend'), { token: editor.token })).some((item) => item.kind === 'stack')).toBe(false)
    // The picked stack also comes on its own, so an install can keep it out of the role's files.
    expect(data(await http.call('GET', ws('/kit/bundle?role=backend'), { token: editor.token }))).toMatchObject({
      stacks: [{ name: stackName, files: { 'rules.md': '# Go rules\n\nUse gofmt.' } }],
    })
    expect(data(await http.call('GET', ws('/kit/bundle?role=frontend'), { token: editor.token }))).toMatchObject({ stacks: [] })
    expect(items(await get(editor.token, '/kit')).find((item) => item.name === stackName)).toMatchObject({ kind: 'stack' })
    await http.call('DELETE', `/api/admin/kit/${stackName}`, { token: admin.token })
    await http.call('DELETE', '/api/admin/kit/backend', { token: admin.token })
    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
  })

  test('a default that changes under a role the workspace overrides leaves a notice for the owner until the owner publishes', async () => {
    const roleName = 'devops'
    await http.call('PUT', `/api/admin/kit/${roleName}`, { token: admin.token, body: { kind: 'role', role: roleName, files: { 'AGENTS.md': '# Default', 'rules.md': '# Default rules' } } })
    await publishDefaults()
    expect((await http.call('PUT', ws(`/kit/${roleName}`), { token: owner.token, body: { kind: 'role', role: roleName, files: { 'AGENTS.md': '# Ours', 'rules.md': '# Our rules' } } })).status).toBe(200)
    await publishWorkspace()
    expect(data(await get(owner.token, '/kit/notices'))).toMatchObject({ roles: [] })

    await http.call('PUT', `/api/admin/kit/${roleName}`, { token: admin.token, body: { kind: 'role', role: roleName, files: { 'AGENTS.md': '# Default 2', 'rules.md': '# Default rules 2' } } })
    await publishDefaults()
    expect(data(await get(owner.token, '/kit/notices'))).toMatchObject({ roles: [roleName] })
    expect((await get(editor.token, '/kit/notices')).json as unknown as Json).toMatchObject({ code: 'ROLE_NOT_ALLOWED' })

    await publishWorkspace()
    expect(data(await get(owner.token, '/kit/notices'))).toMatchObject({ roles: [] })
    await http.call('DELETE', ws(`/kit/${roleName}`), { token: owner.token })
    await http.call('DELETE', `/api/admin/kit/${roleName}`, { token: admin.token })
    await publishDefaults()
  })

  test('each publish that changes a role keeps the old version, which an install can still read', async () => {
    const skillName = name('mobile-history')
    await http.call('PUT', ws(`/kit/${skillName}`), { token: owner.token, body: skillBody(skillName, 'Version one.') })
    await publishWorkspace()
    const first = data(await http.call('GET', ws('/kit/bundle?role=mobile'), { token: editor.token })).version as number

    await http.call('PUT', ws(`/kit/${skillName}`), { token: owner.token, body: skillBody(skillName, 'Version two.') })
    await publishWorkspace()
    const second = data(await http.call('GET', ws('/kit/bundle?role=mobile'), { token: editor.token })).version as number
    expect(second).toBe(first + 1)

    const versions = data(await get(editor.token, '/kit/versions?role=mobile')).versions as Array<{ version: number }>
    expect(versions.map((version) => version.version).slice(0, 2)).toEqual([second, first])
    const old = items(await http.call('GET', ws(`/kit/bundle?role=mobile&version=${first}`), { token: editor.token }))
    expect(old.find((item) => item.name === skillName)?.files?.['SKILL.md']).toContain('Version one.')
    expect((await http.call('GET', ws('/kit/bundle?role=mobile&version=99999'), { token: editor.token })).json as unknown as Json).toMatchObject({
      code: 'KIT_NOT_FOUND',
    })
    await http.call('DELETE', ws(`/kit/${skillName}`), { token: owner.token })
    await publishWorkspace()
  })

  test('the command line checks versions through MCP and reads an older version', async () => {
    const keyOf = async (member: TestAccount) => {
      const created = await http.call('POST', '/api/me/mcp-keys', { token: member.token, body: { name: 'kit agent', validDays: 30 } })
      return (created.json.data as { secret: string }).secret
    }
    const call = async (key: string, tool: string, args: Record<string, unknown>) => {
      const result = (await http.mcp(key, 'tools/call', { name: tool, arguments: args })).json.result as { content: Array<{ text: string }>; isError: boolean }
      return { isError: result.isError, value: JSON.parse(result.content[0].text) }
    }
    const editorKey = await keyOf(editor)
    const current = data(await http.call('GET', ws('/kit/bundle?role=mobile'), { token: editor.token })).version as number

    expect((await call(editorKey, 'kit_version_check', { workspaceId, installed: { mobile: 0 } })).isError).toBe(true)
    const check = await call(editorKey, 'kit_version_check', { workspaceId, installed: { mobile: current - 1 } })
    expect(check.isError).toBe(false)
    expect(check.value.roles).toEqual([expect.objectContaining({ role: 'mobile', installed: current - 1, latest: current, updateAvailable: true })])
    const older = await call(editorKey, 'kit_bundle', { workspaceId, role: 'mobile', version: current - 1 })
    expect(older.value.version).toBe(current - 1)
  })

  test('reads that race right after a default publish all get the same new version, and a publish with no change keeps it', async () => {
    const roleName = 'ui_ux'
    await http.call('PUT', `/api/admin/kit/${roleName}`, { token: admin.token, body: { kind: 'role', role: roleName, files: { 'AGENTS.md': '# UX', 'rules.md': '# UX rules' } } })
    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
    const versionOf = async (token: string) => data(await http.call('GET', ws(`/kit/bundle?role=${roleName}`), { token })).version as number
    const before = await versionOf(editor.token)

    await http.call('PUT', `/api/admin/kit/${roleName}`, { token: admin.token, body: { kind: 'role', role: roleName, files: { 'AGENTS.md': '# UX', 'rules.md': '# UX rules 2' } } })
    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
    const raced = await Promise.all([versionOf(editor.token), versionOf(owner.token), versionOf(editor.token), versionOf(owner.token)])
    expect(raced).toEqual([before + 1, before + 1, before + 1, before + 1])
    expect(await versionOf(editor.token)).toBe(before + 1)

    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
    expect(await versionOf(editor.token)).toBe(before + 1)
    await http.call('DELETE', `/api/admin/kit/${roleName}`, { token: admin.token })
    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
  })

  test('a version that a default publish causes is dated by that publish and names its publisher, not by the first read after it', async () => {
    const roleName = 'ui_ux'
    await http.call('PUT', `/api/admin/kit/${roleName}`, { token: admin.token, body: { kind: 'role', role: roleName, files: { 'AGENTS.md': '# UX', 'rules.md': `# UX ${crypto.randomUUID()}` } } })
    const publishedAt = Date.now()
    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
    await Bun.sleep(1100)
    const version = data(await http.call('GET', ws(`/kit/bundle?role=${roleName}`), { token: editor.token })).version as number

    const [row] = await db`SELECT published_at, published_by FROM kit_role_versions WHERE workspace_id = ${workspaceId} AND role = ${roleName} AND version = ${version}`
    expect(row.published_at.getTime()).toBeLessThan(publishedAt + 1000)
    expect(row.published_by).toBe(admin.user.id)
    await http.call('DELETE', `/api/admin/kit/${roleName}`, { token: admin.token })
    await http.call('POST', '/api/admin/kit/publish', { token: admin.token })
  })
})
