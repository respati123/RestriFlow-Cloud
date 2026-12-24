import { context, diag, DiagLogLevel, SpanKind, SpanStatusCode, trace } from '@opentelemetry/api'
import { SeverityNumber } from '@opentelemetry/api-logs'
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks'
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
import { resourceFromAttributes } from '@opentelemetry/resources'
import { BatchLogRecordProcessor, LoggerProvider } from '@opentelemetry/sdk-logs'
import { BatchSpanProcessor, TracerProvider } from '@opentelemetry/sdk-trace'
import type { SQL } from 'bun'
import type { TelemetryConfig } from '@/config'
import type { Logger, LogLevel } from '@/lib/logger'

export interface Telemetry {
  sendLog: (line: string) => void
  shutdown: () => Promise<void>
}

const severity: Record<LogLevel, SeverityNumber> = { debug: SeverityNumber.DEBUG, info: SeverityNumber.INFO, warn: SeverityNumber.WARN, error: SeverityNumber.ERROR }
// Below the 15 seconds that production gives the container to stop.
const exportTimeoutMs = 3000
// Without a started provider this tracer does nothing, so callers need no on/off check.
const tracer = trace.getTracer('api')

/** Sends traces and logs over OTLP. `localLogger` reports export failures and must not feed `sendLog`, or a failure would report itself forever. */
export function startTelemetry(config: TelemetryConfig, version: string, localLogger: Logger): Telemetry {
  const report = (message: string, ...details: unknown[]) => localLogger.warn('telemetry.export_failed', { message, details })
  diag.setLogger({ error: report, warn: report, info: () => undefined, debug: () => undefined, verbose: () => undefined }, DiagLogLevel.WARN)

  const resource = resourceFromAttributes({ 'service.name': 'restriflow-api', 'service.version': version })
  const exporterOptions = (signal: string) => ({
    url: `${config.endpoint}/v1/${signal}`,
    headers: config.authorization ? { Authorization: config.authorization } : undefined,
    timeoutMillis: exportTimeoutMs,
  })
  const traces = new TracerProvider({ resource, spanProcessors: [new BatchSpanProcessor({ exporter: new OTLPTraceExporter(exporterOptions('traces')) })] })
  const logs = new LoggerProvider({ resource, processors: [new BatchLogRecordProcessor({ exporter: new OTLPLogExporter(exporterOptions('logs')) })] })
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable())
  trace.setGlobalTracerProvider(traces)

  const otelLogger = logs.getLogger('api')
  return {
    // Takes the finished JSON line, so what leaves the server has the same redaction as stdout.
    sendLog(line) {
      const { time, level, msg, service: _service, version: _version, ...attributes } = JSON.parse(line)
      otelLogger.emit({ timestamp: new Date(time), severityNumber: severity[level as LogLevel], severityText: level, body: msg, attributes })
    },
    async shutdown() {
      await Promise.all([traces.shutdown(), logs.shutdown()])
    },
  }
}

/** Runs one request inside a span. The span carries the route pattern, never the raw URL, which can hold ids and tokens. */
export function traceRequest<T extends Response | undefined>(method: string, route: string, handle: () => Promise<T>): Promise<T> {
  const attributes = { 'http.request.method': method, 'http.route': route }
  return tracer.startActiveSpan(`${method} ${route}`, { kind: SpanKind.SERVER, attributes }, async (span) => {
    try {
      const response = await handle()
      if (response) {
        span.setAttributes({ 'http.response.status_code': response.status, requestId: response.headers.get('X-Request-Id') ?? '' })
        if (response.status >= 500) span.setStatus({ code: SpanStatusCode.ERROR })
      }
      return response
    } finally {
      span.end()
    }
  })
}

/** Records a span for each tagged-template query that runs inside a request, in transactions too. Only the SQL text is recorded, never the values. */
export function traceQueries<T extends SQL>(db: T): T {
  return new Proxy(db, {
    apply(target, self, args) {
      const result = Reflect.apply(target as unknown as (...input: unknown[]) => unknown, self, args)
      const strings = args[0]
      // db`...` is a query. db(object) is an insert or IN helper and does not run by itself.
      return Array.isArray(strings) && 'raw' in strings ? traceQuery(result as Promise<unknown>, strings.join('?')) : result
    },
    get(target, key) {
      if (key === 'begin') return (run: (tx: SQL) => Promise<unknown>) => target.begin((tx) => run(traceQueries(tx)))
      const value = Reflect.get(target, key, target)
      return typeof value === 'function' ? value.bind(target) : value
    },
  })
}

// Bun runs a query on its first then(). A query embedded in another one is never awaited, so it gets no span of its own.
function traceQuery(query: Promise<unknown>, text: string): Promise<unknown> {
  const then = query.then.bind(query) as typeof query.then
  let started = false
  query.then = (onDone, onError) => {
    if (!started && trace.getActiveSpan()) {
      started = true
      const sql = text.replace(/\s+/g, ' ').trim()
      const span = tracer.startSpan(`db ${sql.split(' ', 1)[0]}`, { kind: SpanKind.CLIENT, attributes: { 'db.system.name': 'postgresql', 'db.query.text': sql } })
      void then(
        () => span.end(),
        (error) => {
          span.setAttribute('error.type', String(error?.errno ?? error?.name))
          span.setStatus({ code: SpanStatusCode.ERROR })
          span.end()
        },
      )
    }
    return then(onDone, onError)
  }
  return query
}
