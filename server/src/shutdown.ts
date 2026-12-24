import type { Logger } from '@/lib/logger'

interface CloseableSocket {
  close: (code?: number, reason?: string) => void
}

export interface ShutdownDeps {
  logger: Pick<Logger, 'info'>
  syncSockets: Iterable<CloseableSocket>
  server: { stop: (closeActiveConnections?: boolean) => Promise<void> }
  db: { close: () => Promise<void> }
  telemetry?: { shutdown: () => Promise<void> }
  exit?: (code: number) => void
}

/** Creates an idempotent signal handler that drains HTTP requests and closes live sockets before exit. */
export function createShutdownHandler({ logger, syncSockets, server, db, telemetry, exit = (code) => process.exit(code) }: ShutdownDeps) {
  let shuttingDown = false

  return async function shutdown(signal: string): Promise<void> {
    if (shuttingDown) return
    shuttingDown = true
    logger.info('server.stopping', { signal })

    // Long-lived sync sockets keep server.stop() waiting unless closed explicitly; 1001 prompts immediate reconnect.
    for (const socket of syncSockets) {
      try { socket.close(1001, 'Server restarting') } catch {}
    }

    try {
      await server.stop()
      await db.close()
      // Last, so the spans and logs of the drained requests are sent. A collector that is down must not fail the shutdown.
      await telemetry?.shutdown().catch(() => undefined)
    } finally {
      exit(0)
    }
  }
}
