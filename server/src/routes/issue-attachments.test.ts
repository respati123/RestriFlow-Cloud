import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { ConfigError, loadConfig } from '@/config'
import type { ObjectStorage } from '@/lib/object-storage'
import { MAX_ATTACHMENT_BYTES } from '@/services/issue-attachments'
import { databaseEnabled, openTestDatabase } from '@/testing/database'
import { createTestHttp, type TestAccount } from '@/testing/http'

type Body = Record<string, any>

function createMemoryStorage() {
  const objects = new Map<string, number>()
  const putKeys = new Map<string, string>()
  const storage: ObjectStorage = {
    presignPut(key) {
      const url = `https://storage.test/upload/${encodeURIComponent(key)}`
      putKeys.set(url, key)
      return url
    },
    presignGet(key, { fileName }) {
      return `https://storage.test/download/${encodeURIComponent(key)}?name=${encodeURIComponent(fileName)}`
    },
    async stat(key) {
      const size = objects.get(key)
      return size === undefined ? null : { size }
    },
    async delete(key) {
      objects.delete(key)
    },
  }
  return {
    storage,
    objects,
    simulatePut(uploadUrl: string, size: number) {
      const key = putKeys.get(uploadUrl)
      if (!key) throw new Error(`Unknown presigned URL: ${uploadUrl}`)
      objects.set(key, size)
      return key
    },
  }
}

describe('storage config loading', () => {
  const baseEnv = { DATABASE_URL: 'postgres://u:p@localhost:5432/db', PUBLIC_WEB_URL: 'http://localhost:3000' }

  test('returns null when S3 vars are omitted or empty strings', () => {
    expect(loadConfig(baseEnv).storage).toBeNull()
    expect(loadConfig({ ...baseEnv, S3_BUCKET: '', S3_ENDPOINT: '', S3_ACCESS_KEY_ID: '', S3_SECRET_ACCESS_KEY: '' }).storage).toBeNull()
  })

  test('rejects partial S3 config and accepts a complete one', () => {
    expect(() => loadConfig({ ...baseEnv, S3_BUCKET: 'docs' })).toThrow(ConfigError)
    const config = loadConfig({
      ...baseEnv,
      S3_BUCKET: 'docs',
      S3_ENDPOINT: 'http://minio:9000/',
      S3_PUBLIC_ENDPOINT: 'http://127.0.0.1:9000/',
      S3_ACCESS_KEY_ID: 'key',
      S3_SECRET_ACCESS_KEY: 'secret',
    })
    expect(config.storage).toEqual({
      bucket: 'docs',
      region: 'auto',
      endpoint: 'http://minio:9000',
      publicEndpoint: 'http://127.0.0.1:9000',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
    })
  })
})

describe.skipIf(!databaseEnabled)('issue attachment routes', () => {
  let db: SQL
  let mem: ReturnType<typeof createMemoryStorage>
  let http: ReturnType<typeof createTestHttp>
  let httpDisabled: ReturnType<typeof createTestHttp>
  let owner: TestAccount
  let pm: TestAccount
  let editor: TestAccount
  let viewer: TestAccount
  let workspaceId: string
  let base: string
  let taskId: string

  beforeAll(async () => {
    db = await openTestDatabase()
    mem = createMemoryStorage()
    http = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '', { storage: mem.storage })
    httpDisabled = createTestHttp(db, process.env.TEST_DATABASE_URL ?? '', { storage: null })
    owner = await http.signUp('att-owner')
    pm = await http.signUp('att-pm')
    editor = await http.signUp('att-editor')
    viewer = await http.signUp('att-viewer')
    workspaceId = await http.createWorkspace(owner, 'Attachment routes')
    await http.inviteAndAccept(owner, workspaceId, pm, 'editor')
    await http.inviteAndAccept(owner, workspaceId, editor, 'editor')
    await http.inviteAndAccept(owner, workspaceId, viewer, 'viewer')
    const projects = await http.call('GET', `/api/workspaces/${workspaceId}/projects`, { token: owner.token })
    const projectId = (projects.json.data as { projects: Array<{ id: string }> }).projects[0].id
    base = `/api/workspaces/${workspaceId}/projects/${projectId}`
    await http.call('POST', `${base}/members`, { token: owner.token, body: { userId: pm.user.id, disciplines: ['pm'] } })
    const created = await http.call('POST', `${base}/issues`, { token: pm.token, body: { type: 'task', title: 'Attach work' } })
    taskId = (created.json.data as { issue: { id: string } }).issue.id
    await http.call('POST', `${base}/issues/${taskId}/publish`, { token: pm.token })
  })

  afterAll(async () => {
    await db.close()
  })

  const call = (method: string, path: string, who: TestAccount, body?: unknown) =>
    http.call(method, `${base}${path}`, { token: who.token, body })
  const data = (response: { json: Record<string, unknown> }) => response.json.data as Body

  test('presign -> direct upload -> complete -> list -> delete works end to end', async () => {
    const presigned = await call('POST', `/issues/${taskId}/attachments/presign`, pm, {
      fileName: '../evil/spec.png',
      contentType: 'image/png',
      sizeBytes: 2048,
    })
    expect(presigned.status).toBe(201)
    const { attachment, uploadUrl, headers } = data(presigned)
    expect(attachment).toMatchObject({ fileName: 'spec.png', contentType: 'image/png', sizeBytes: 2048, status: 'pending' })
    expect(headers).toEqual({ 'Content-Type': 'image/png' })

    // Pending rows stay invisible and cannot complete before the object is uploaded.
    expect(data(await call('GET', `/issues/${taskId}/attachments`, viewer)).attachments).toHaveLength(0)
    const premature = await call('POST', `/issues/${taskId}/attachments/${attachment.id}/complete`, pm)
    expect(premature.status).toBe(409)
    expect(premature.json.code).toBe('ATTACHMENT_UPLOAD_INCOMPLETE')

    // Simulate direct PUT to object storage, then complete.
    const objectKey = mem.simulatePut(uploadUrl, 2048)
    const completed = await call('POST', `/issues/${taskId}/attachments/${attachment.id}/complete`, pm)
    expect(completed.status).toBe(200)
    expect(data(completed).attachment).toMatchObject({ id: attachment.id, fileName: 'spec.png', sizeBytes: 2048 })
    expect(data(completed).attachment.downloadUrl).toContain('https://storage.test/download/')

    // Viewer can read & download, but cannot upload or delete.
    const listed = await call('GET', `/issues/${taskId}/attachments`, viewer)
    expect(listed.status).toBe(200)
    expect(data(listed)).toMatchObject({ enabled: true })
    expect(data(listed).attachments).toHaveLength(1)
    expect((await call('DELETE', `/issues/${taskId}/attachments/${attachment.id}`, viewer)).status).toBe(403)
    expect((await call('POST', `/issues/${taskId}/attachments/presign`, viewer, { fileName: 'a.txt', sizeBytes: 10 })).status).toBe(403)

    // Another editor cannot delete PM's attachment, but can upload and delete their own.
    expect((await call('DELETE', `/issues/${taskId}/attachments/${attachment.id}`, editor)).status).toBe(403)
    const edPresign = await call('POST', `/issues/${taskId}/attachments/presign`, editor, { fileName: 'note.txt', sizeBytes: 12 })
    expect(edPresign.status).toBe(201)
    const edData = data(edPresign)
    mem.simulatePut(edData.uploadUrl, 12)
    expect((await call('POST', `/issues/${taskId}/attachments/${edData.attachment.id}/complete`, editor)).status).toBe(200)
    expect((await call('DELETE', `/issues/${taskId}/attachments/${edData.attachment.id}`, editor)).status).toBe(204)

    // Delete removes both the object from storage and the DB row.
    const removed = await call('DELETE', `/issues/${taskId}/attachments/${attachment.id}`, pm)
    expect(removed.status).toBe(204)
    expect(mem.objects.has(objectKey)).toBe(false)
    expect(data(await call('GET', `/issues/${taskId}/attachments`, pm)).attachments).toHaveLength(0)
  })

  test('rejects oversize files and reports disabled storage cleanly', async () => {
    const tooBig = await call('POST', `/issues/${taskId}/attachments/presign`, pm, {
      fileName: 'huge.zip',
      contentType: 'application/zip',
      sizeBytes: MAX_ATTACHMENT_BYTES + 1,
    })
    expect(tooBig.status).toBe(400)
    expect(tooBig.json.code).toBe('ATTACHMENT_INPUT_INVALID')

    const disabledList = await httpDisabled.call('GET', `${base}/issues/${taskId}/attachments`, { token: pm.token })
    expect(disabledList.status).toBe(200)
    expect(data(disabledList)).toEqual({ enabled: false, attachments: [] })

    const disabledPresign = await httpDisabled.call('POST', `${base}/issues/${taskId}/attachments/presign`, {
      token: pm.token,
      body: { fileName: 'a.txt', sizeBytes: 10 },
    })
    expect(disabledPresign.status).toBe(503)
    expect(disabledPresign.json.code).toBe('ATTACHMENT_STORAGE_NOT_CONFIGURED')
  })
})
