import { trace } from '@opentelemetry/api'
import { currentRequest } from '@/lib/request-context'

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LoggerOptions {
  level: LogLevel
  service: string
  version: string
  sink?: (line: string) => void
}

export interface Logger {
  debug: (msg: string, fields?: Record<string, unknown>) => void
  info: (msg: string, fields?: Record<string, unknown>) => void
  warn: (msg: string, fields?: Record<string, unknown>) => void
  error: (msg: string, fields?: Record<string, unknown>) => void
}

export interface SerializedError {
  name: string
  message: string
  code?: string
  stack?: string
  cause?: SerializedError
}

const levelRank: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 }
const redactedKeys = new Set(['password', 'passwordhash', 'token', 'authorization', 'secret', 'cookie', 'databaseurl'])
const maxCauseDepth = 5

export const writeStdout = (line: string) => { process.stdout.write(`${line}\n`) }

export function createLogger(options: LoggerOptions): Logger {
  const sink = options.sink ?? writeStdout
  const write = (level: LogLevel, msg: string, fields: Record<string, unknown> = {}) => {
    if (levelRank[level] < levelRank[options.level]) return
    const traceId = trace.getActiveSpan()?.spanContext().traceId
    const line = { time: new Date().toISOString(), level, service: options.service, version: options.version, msg, ...(traceId ? { traceId } : {}), ...currentRequest(), ...redact(fields) }
    sink(JSON.stringify(line))
  }
  return {
    debug: (msg, fields) => write('debug', msg, fields),
    info: (msg, fields) => write('info', msg, fields),
    warn: (msg, fields) => write('warn', msg, fields),
    error: (msg, fields) => write('error', msg, fields),
  }
}

// An SMTP or database error can quote an address. The domain is enough to find the cause.
const hideEmails = (text: string) => text.replace(/[^\s<>"'(),:;=]+@(?=[\w-]+\.)/g, '***@')

export function serializeError(error: Error, depth = 0): SerializedError {
  const code = (error as { code?: unknown }).code
  const serialized: SerializedError = {
    name: error.name,
    message: hideEmails(error.message),
    ...(typeof code === 'string' ? { code } : {}),
    ...(error.stack ? { stack: hideEmails(error.stack) } : {}),
  }
  if (error.cause instanceof Error && depth < maxCauseDepth) serialized.cause = serializeError(error.cause, depth + 1)
  return serialized
}

function redact(value: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, redactValue(key, entry)]))
}

function redactValue(key: string, value: unknown): unknown {
  if (redactedKeys.has(key.toLowerCase())) return '[REDACTED]'
  if (value instanceof Error) return serializeError(value)
  if (Array.isArray(value)) return value.map((item) => redactValue('', item))
  if (value && typeof value === 'object') return redact(value as Record<string, unknown>)
  return value
}

let current: Logger = createLogger({ level: 'info', service: 'api', version: 'dev' })

/** Set once at startup. Services that do not get the app context log through `log()`. */
export function setLogger(logger: Logger): void {
  current = logger
}

export function log(): Logger {
  return current
}
