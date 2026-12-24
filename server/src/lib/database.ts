import { SQL } from 'bun'
import type { AppConfig } from '@/config'

/** Opens the pool that serves requests. A statement over the time limit is cancelled, so it cannot hold a connection. */
export function openDatabase(config: Pick<AppConfig, 'databaseUrl' | 'dbPoolMax' | 'dbStatementTimeoutMs'>): SQL {
  return new SQL(config.databaseUrl, { max: config.dbPoolMax, connection: { statement_timeout: config.dbStatementTimeoutMs } })
}
