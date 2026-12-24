import { describe, expect, test } from 'bun:test'
import { createShutdownHandler } from './shutdown'

describe('createShutdownHandler', () => {
  test('closes sockets with 1001, awaits server.stop before db.close, and exits once', async () => {
    const events: string[] = []
    const closedSockets: Array<{ code?: number; reason?: string }> = []
    const syncSockets = new Set([
      { close: (code?: number, reason?: string) => { closedSockets.push({ code, reason }); events.push('socket1.close') } },
      { close: () => { throw new Error('already closed') } },
      { close: (code?: number, reason?: string) => { closedSockets.push({ code, reason }); events.push('socket2.close') } },
    ])

    const shutdown = createShutdownHandler({
      logger: { info: (msg, fields) => events.push(`log:${msg}:${String(fields?.signal)}`) },
      syncSockets,
      server: { stop: async () => { await Promise.resolve(); events.push('server.stop') } },
      db: { close: async () => { await Promise.resolve(); events.push('db.close') } },
      exit: (code) => events.push(`exit:${code}`),
    })

    await shutdown('SIGTERM')
    await shutdown('SIGINT')

    expect(closedSockets).toEqual([
      { code: 1001, reason: 'Server restarting' },
      { code: 1001, reason: 'Server restarting' },
    ])
    expect(events).toEqual([
      'log:server.stopping:SIGTERM',
      'socket1.close',
      'socket2.close',
      'server.stop',
      'db.close',
      'exit:0',
    ])
  })

  test('sends the remaining telemetry after the database closes, and still exits when that fails', async () => {
    const events: string[] = []
    const shutdown = createShutdownHandler({
      logger: { info: () => undefined },
      syncSockets: [],
      server: { stop: async () => undefined },
      db: { close: async () => { events.push('db.close') } },
      telemetry: { shutdown: async () => { events.push('telemetry.shutdown'); throw new Error('collector is down') } },
      exit: (code) => events.push(`exit:${code}`),
    })

    await shutdown('SIGTERM')

    expect(events).toEqual(['db.close', 'telemetry.shutdown', 'exit:0'])
  })
})
