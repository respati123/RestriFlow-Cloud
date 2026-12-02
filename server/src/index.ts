import { SQL } from 'bun'
import { loadConfig } from '@/config'
import { createApp } from '@/app'
import { createAppContext } from '@/context'
import { createLogger } from '@/lib/logger'
import { runMigrations } from '@/migrate'
import { startDbdesignReconcile } from '@/services/dbdesign-members'
import { createShutdownHandler } from '@/shutdown'

// Bootstrap only: read the config, apply migrations, then start the server.
const config = loadConfig()
const logger = createLogger({ level: config.logLevel, service: 'api', version: config.appVersion })
const db = new SQL(config.databaseUrl)

const applied = await runMigrations(db, new URL('../migrations/', import.meta.url), logger)
if (applied > 0) logger.info('migrations applied', { count: applied })

const ctx = createAppContext({ db, config, logger })
const app = createApp(ctx)
const server = Bun.serve({ port: config.port, websocket: app.websocket, fetch: app.fetch })
logger.info('API server listening', { port: config.port, corsOrigins: config.corsOrigins.length })

const shutdown = createShutdownHandler({ logger, syncSockets: ctx.syncSockets, server, db })
process.on('SIGTERM', () => { void shutdown('SIGTERM') })
process.on('SIGINT', () => { void shutdown('SIGINT') })

startDbdesignReconcile(ctx)
