import { SQL } from 'bun'
import { loadConfig } from '@/config'
import { createApp } from '@/app'
import { createAppContext } from '@/context'
import { openDatabase } from '@/lib/database'
import { createLogger, setLogger, writeStdout } from '@/lib/logger'
import { startTelemetry, traceQueries } from '@/lib/telemetry'
import { runMigrations } from '@/migrate'
import { startDbdesignReconcile } from '@/services/dbdesign-members'
import { createShutdownHandler } from '@/shutdown'

// Bootstrap only: read the config, apply migrations, then start the server.
const config = loadConfig()
const logOptions = { level: config.logLevel, service: 'api', version: config.appVersion }
const stdoutLogger = createLogger(logOptions)
const telemetry = config.telemetry ? startTelemetry(config.telemetry, config.appVersion, stdoutLogger) : undefined
const logger = telemetry ? createLogger({ ...logOptions, sink: (line) => { writeStdout(line); telemetry.sendLog(line) } }) : stdoutLogger
setLogger(logger)

// Migrations get their own connection without the statement timeout: a backfill or an index build may take longer than a request.
const migrationDb = new SQL(config.databaseUrl, { max: 1 })
const applied = await runMigrations(migrationDb, new URL('../migrations/', import.meta.url), logger)
await migrationDb.close()
if (applied > 0) logger.info('db.migrated', { count: applied })

const db = openDatabase(config)
const ctx = createAppContext({ db: traceQueries(db), config, logger })
const app = createApp(ctx)
const server = Bun.serve({ port: config.port, websocket: app.websocket, fetch: app.fetch })
logger.info('server.listening', { port: config.port, corsOrigins: config.corsOrigins.length })

const shutdown = createShutdownHandler({ logger, syncSockets: ctx.syncSockets, server, db, telemetry })
process.on('SIGTERM', () => { void shutdown('SIGTERM') })
process.on('SIGINT', () => { void shutdown('SIGINT') })

startDbdesignReconcile(ctx)
