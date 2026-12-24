import { afterAll, describe, expect, test } from 'bun:test'
import { openDatabase } from '@/lib/database'
import { databaseEnabled } from '@/testing/database'

describe.skipIf(!databaseEnabled)('openDatabase', () => {
  const db = openDatabase({ databaseUrl: process.env.TEST_DATABASE_URL ?? '', dbPoolMax: 2, dbStatementTimeoutMs: 150 })
  afterAll(() => db.close())

  test('cancels a statement that runs longer than the timeout', async () => {
    const error = await db`SELECT pg_sleep(2)`.catch((cause: unknown) => cause)
    expect(error).toMatchObject({ errno: '57014' })
  })

  test('opens no more connections than the pool size', async () => {
    const rows = await Promise.all(Array.from({ length: 8 }, () => db`SELECT pg_backend_pid() AS pid, pg_sleep(0.02)`))
    expect(new Set(rows.map(([row]) => row.pid)).size).toBe(2)
  })
})
