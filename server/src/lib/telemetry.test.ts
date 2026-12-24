import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { createApp } from '@/app'
import { loadConfig } from '@/config'
import { createAppContext } from '@/context'
import { createLogger } from '@/lib/logger'
import { startTelemetry, traceQueries, type Telemetry } from '@/lib/telemetry'
import { createSession } from '@/services/auth'
import { databaseEnabled, openTestDatabase, seedUser } from '@/testing/database'

interface Attribute { key: string; value: { stringValue?: string; intValue?: number } }
interface Span { name: string; traceId: string; spanId: string; parentSpanId?: string; attributes: Attribute[]; status: { code?: number } }
interface LogRecord { traceId?: string; severityText: string; body: { stringValue: string }; attributes: Attribute[] }

// The real app, database, and exporters, with a local HTTP server standing in for the collector.
describe.skipIf(!databaseEnabled)('telemetry', () => {
  const spans: Span[] = []
  const logs: LogRecord[] = []
  const authorizations = new Set<string | null>()
  const lines: string[] = []
  const collector = Bun.serve({
    port: 0,
    async fetch(request) {
      authorizations.add(request.headers.get('Authorization'))
      const body = await request.json() as { resourceSpans?: { scopeSpans: { spans: Span[] }[] }[]; resourceLogs?: { scopeLogs: { logRecords: LogRecord[] }[] }[] }
      spans.push(...(body.resourceSpans ?? []).flatMap((resource) => resource.scopeSpans.flatMap((scope) => scope.spans)))
      logs.push(...(body.resourceLogs ?? []).flatMap((resource) => resource.scopeLogs.flatMap((scope) => scope.logRecords)))
      return Response.json({})
    },
  })
  let raw: SQL
  let telemetry: Telemetry
  let token = ''
  let userId = ''
  const workspaceId = randomUUID()

  beforeAll(async () => {
    raw = await openTestDatabase()
    const user = await seedUser(raw)
    userId = user.id
    token = await createSession(raw, user.id, 'desktop', 'test')
    const quiet = createLogger({ level: 'error', service: 'api', version: 'test', sink: () => undefined })
    telemetry = startTelemetry({ endpoint: `http://localhost:${collector.port}`, authorization: 'Basic test' }, 'test', quiet)
    const logger = createLogger({ level: 'info', service: 'api', version: 'test', sink: (line) => { lines.push(line); telemetry.sendLog(line) } })
    const config = loadConfig({ ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL, PUBLIC_WEB_URL: 'http://localhost:3000' })
    const app = createApp(createAppContext({ db: traceQueries(raw), config, logger }))
    const headers = { Authorization: `Bearer ${token}` }
    await Promise.all([
      app.fetch(new Request(`http://api.test/api/workspaces/${workspaceId}`, { headers })),
      app.fetch(new Request('http://api.test/api/workspaces', { headers })),
      app.fetch(new Request('http://api.test/health')),
    ])
    await telemetry.shutdown()
  })

  afterAll(async () => {
    await raw.close()
    await collector.stop(true)
  })

  const root = (name: string) => spans.find((span) => span.name === name && !span.parentSpanId)

  test('records one span per request, named by route and without the health check', () => {
    const names = spans.filter((span) => !span.parentSpanId).map((span) => span.name).sort()
    expect(names).toEqual(['GET /api/workspaces', 'GET /api/workspaces/:id'])
    expect([...authorizations]).toEqual(['Basic test'])
  })

  test('nests each query under its own request, also when requests overlap', () => {
    for (const name of ['GET /api/workspaces', 'GET /api/workspaces/:id']) {
      const parent = root(name)
      const queries = spans.filter((span) => span.parentSpanId === parent?.spanId)
      expect(queries.length).toBeGreaterThan(0)
      expect(queries.every((span) => span.traceId === parent?.traceId && span.name.startsWith('db '))).toBe(true)
    }
  })

  test('keeps query values out of the traces, and tokens out of everything it sends', () => {
    expect(JSON.stringify(spans)).not.toContain(workspaceId)
    expect(JSON.stringify([spans, logs])).not.toContain(token)
  })

  test('logs a refused request with its code and context, and leaves out a healthy health check', () => {
    const entries = lines.map((entry) => JSON.parse(entry))
    const refused = entries.find((entry) => entry.msg === 'http.request_rejected')
    expect(refused).toMatchObject({ level: 'warn', route: '/api/workspaces/:id', userId, workspaceId })
    expect(typeof refused.code).toBe('string')
    expect(entries.some((entry) => entry.route === '/health')).toBe(false)
  })

  test('puts the trace id on the log line and on the exported log', () => {
    const traceId = root('GET /api/workspaces')?.traceId
    const line = lines.map((entry) => JSON.parse(entry)).find((entry) => entry.route === '/api/workspaces')
    expect(line).toMatchObject({ msg: 'http.request', status: 200, userId })
    expect(line.traceId).toBe(traceId)
    expect(logs.find((record) => record.traceId === traceId)).toMatchObject({ severityText: 'info', body: { stringValue: 'http.request' } })
  })
})

describe.skipIf(!databaseEnabled)('traceQueries', () => {
  test('leaves fragments, helpers, transactions, and errors working', async () => {
    const raw = await openTestDatabase()
    const db = traceQueries(raw)
    try {
      expect([...await db`SELECT ${db.unsafe('1 AS one')}, ${2}::int AS two WHERE ${db`1 = 1`}`]).toEqual([{ one: 1, two: 2 }])
      const count = await db.begin(async (tx) => {
        await tx`CREATE TEMP TABLE traced (id int) ON COMMIT DROP`
        await tx`INSERT INTO traced ${tx([{ id: 1 }, { id: 2 }])}`
        return tx`SELECT count(*)::int AS n FROM traced`
      })
      expect(count[0].n).toBe(2)
      await expect(db.begin(async (tx) => { await tx`SELECT missing_column` })).rejects.toMatchObject({ errno: '42703' })
    } finally {
      await raw.close()
    }
  })
})
