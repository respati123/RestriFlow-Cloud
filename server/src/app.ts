import { onNotification } from '@/services/notification-bus'
import { sendToUser } from '@/services/events'
import type { AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import { negotiateLocale } from '@/lib/locale'
import { routeLabel } from '@/lib/route-label'
import { runWithRequest } from '@/lib/request-context'
import { traceRequest } from '@/lib/telemetry'
import type { SyncSocketData } from '@/models/workspace'
import { errorResponse } from '@/middleware/error-response'
import { resolveRequestId } from '@/middleware/request-id'
import { isSensitivePath, withResponseHeaders } from '@/middleware/response-headers'
import { routeRequest } from '@/router'
import { isRecord } from '@/lib/validation'

// Builds the Bun server handlers: the websocket callbacks and the fetch wrapper that logs each request.
export function createApp(ctx: AppContext) {
  const { logger, config, syncSockets } = ctx
  onNotification((userId, notification) => sendToUser(ctx, userId, JSON.stringify({ type: 'notification.created', notification })))

  // The method, route, ids, and user come from the request context.
  function logRequest(status: number, durationMs: number) {
    const fields = { status, durationMs: Math.round(durationMs) }
    if (status >= 500) logger.error('http.request', fields)
    else if (status >= 400) logger.warn('http.request', fields)
    else logger.info('http.request', fields)
  }

  async function handle(request: Request, path: string, requestId: string, server?: Bun.Server<SyncSocketData>): Promise<Response | undefined> {
    const started = performance.now()
    const locale = negotiateLocale(request.headers.get('Accept-Language'))
    const origin = request.headers.get('Origin')
    let response: Response | undefined
    try {
      response = await routeRequest(ctx, request, server)
    } catch (error) {
      const duplicate = isRecord(error) && error.code === '23505'
      response = errorResponse(duplicate ? new AppError('ALREADY_MEMBER') : error, { requestId, locale, logger })
    }
    if (!response) return undefined
    // The container health check runs every few seconds, so only a failed one is worth a line.
    if (path !== '/health' || response.status >= 400) logRequest(response.status, performance.now() - started)
    return withResponseHeaders(response, { requestId, origin, allowedOrigins: config.corsOrigins, sensitive: isSensitivePath(path) })
  }

  return {
    websocket: {
      data: {} as SyncSocketData,
      open(socket: Bun.ServerWebSocket<SyncSocketData>) { syncSockets.add(socket) },
      message(socket: Bun.ServerWebSocket<SyncSocketData>) { socket.close(1008, 'Client messages are not supported.') },
      close(socket: Bun.ServerWebSocket<SyncSocketData>) { syncSockets.delete(socket) }
    },
    async fetch(request: Request, server?: Bun.Server<SyncSocketData>): Promise<Response | undefined> {
      const path = new URL(request.url).pathname
      const route = routeLabel(path)
      const requestId = resolveRequestId(request.headers.get('X-Request-Id'))
      const run = () => runWithRequest({ requestId, method: request.method, route }, () => handle(request, path, requestId, server))
      return path === '/health' ? run() : traceRequest(request.method, route, run)
    }
  }
}
