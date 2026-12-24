import { describe, expect, test } from 'bun:test'
import { currentRequestId, identifyRequest, runWithRequest } from './request-context'
import { createLogger } from './logger'

describe('request context', () => {
  test('exposes the request id inside the run', async () => {
    const seen = await runWithRequest({ requestId: 'req-1' }, async () => currentRequestId())
    expect(seen).toBe('req-1')
  })

  test('keeps concurrent requests apart', async () => {
    const [first, second] = await Promise.all([
      runWithRequest({ requestId: 'a' }, async () => { await Bun.sleep(5); return currentRequestId() }),
      runWithRequest({ requestId: 'b' }, async () => currentRequestId()),
    ])
    expect([first, second]).toEqual(['a', 'b'])
  })

  test('puts the request, the user, and the workspace on every log line, and only inside the request', async () => {
    const lines: Record<string, unknown>[] = []
    const logger = createLogger({ level: 'info', service: 'api', version: 'test', sink: (line) => lines.push(JSON.parse(line)) })

    await runWithRequest({ requestId: 'req-1', method: 'GET', route: '/api/me' }, async () => {
      identifyRequest({ userId: 'u1' })
      identifyRequest({ workspaceId: 'w1' })
      logger.info('area.event')
    })
    identifyRequest({ userId: 'nobody' })
    logger.info('area.outside')

    expect(lines[0]).toMatchObject({ requestId: 'req-1', method: 'GET', route: '/api/me', userId: 'u1', workspaceId: 'w1' })
    expect(Object.keys(lines[1])).toEqual(['time', 'level', 'service', 'version', 'msg'])
  })

  test('is empty outside a request', () => {
    expect(currentRequestId()).toBe('')
  })
})
