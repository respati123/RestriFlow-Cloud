// Writes the MCP tool catalog into the mcp_tools table, for the admin catalog page.
// Run `bun run mcp:catalog` from the cloud folder after a tool changes. The DBDesign tools come from the DBDesign repo's
// catalog file, which its `catalog` script writes first.
import { readFileSync } from 'node:fs'
import { SQL } from 'bun'
import { loadConfig } from '@/config'
import { createLogger } from '@/lib/logger'
import { runMigrations } from '@/migrate'
import { replaceMcpCatalog, type McpCatalogRow } from '@/repositories/mcp-catalog.repository'
import { portalToolCatalog } from '@/routes/mcp-tools'
import { BLOCKED_APP_TOOLS } from '@/services/mcp-app-tools'
import { categoryFor } from '@/services/mcp-tool-catalog'

const config = loadConfig()
const logger = createLogger({ level: config.logLevel, service: 'mcp-catalog', version: config.appVersion })
const dbdesignInput = process.env.DBDESIGN_MCP_CATALOG ?? new URL('../../../../../dbdesign/apps/mcp/catalog.json', import.meta.url).pathname

type CatalogFile = { name: string; title: string; description: string; inputSchema: Record<string, unknown>; annotations?: Record<string, unknown> }
const dbdesign = (JSON.parse(readFileSync(dbdesignInput, 'utf8')) as { tools: CatalogFile[] }).tools

const rows: McpCatalogRow[] = [
  ...portalToolCatalog().map((tool) => ({
    app: 'restriflow',
    name: tool.name,
    title: tool.title,
    description: tool.description,
    category: categoryFor(tool.name),
    inputSchema: tool.inputSchema,
    annotations: tool.annotations,
    roles: tool.roles,
  })),
  // Projects are created, removed, and shared in the app itself, so the portal does not offer those tools.
  ...dbdesign
    .filter((tool) => !BLOCKED_APP_TOOLS.has(tool.name))
    .map((tool) => ({
      app: 'dbdesign',
      name: tool.name,
      title: tool.title,
      description: tool.description,
      category: categoryFor(tool.name),
      inputSchema: tool.inputSchema,
      annotations: tool.annotations ?? {},
      roles: [],
    })),
]

const db = new SQL(config.databaseUrl)
try {
  await runMigrations(db, new URL('../../migrations/', import.meta.url), logger)
  await replaceMcpCatalog(db, rows)
  logger.info('mcp.catalog_synced', { tools: rows.length })
  console.log(`Synced ${rows.length} MCP tools into mcp_tools.`)
} finally {
  await db.close()
}
