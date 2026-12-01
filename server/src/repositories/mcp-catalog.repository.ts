import type { SQL } from 'bun'

export interface McpCatalogRow {
  app: string
  name: string
  title: string
  description: string
  category: string
  inputSchema: Record<string, unknown>
  annotations: Record<string, unknown>
  roles: string[]
}

// The longest description a tool may have. The sync refuses a longer one before it writes anything.
export const MCP_DESCRIPTION_MAX = 500

// Writes the catalog in one transaction: each tool is upserted, and a tool that no longer exists for its app is removed.
export async function replaceMcpCatalog(db: SQL, rows: McpCatalogRow[]): Promise<void> {
  for (const row of rows) {
    if (row.description.length > MCP_DESCRIPTION_MAX) {
      throw new Error(`${row.app}:${row.name} has a description of ${row.description.length} characters; the limit is ${MCP_DESCRIPTION_MAX}.`)
    }
  }
  await db.begin(async (tx) => {
    for (const row of rows) {
      await tx`INSERT INTO mcp_tools (app, name, title, description, category, input_schema, annotations, roles, synced_at)
        VALUES (${row.app}, ${row.name}, ${row.title}, ${row.description}, ${row.category}, (${JSON.stringify(row.inputSchema)}::text)::jsonb, (${JSON.stringify(row.annotations)}::text)::jsonb, ARRAY(SELECT jsonb_array_elements_text((${JSON.stringify(row.roles)}::text)::jsonb)), now())
        ON CONFLICT (app, name) DO UPDATE SET title = EXCLUDED.title, description = EXCLUDED.description, category = EXCLUDED.category,
          input_schema = EXCLUDED.input_schema, annotations = EXCLUDED.annotations, roles = EXCLUDED.roles, synced_at = EXCLUDED.synced_at`
    }
    for (const app of new Set(rows.map((row) => row.app))) {
      const names = rows.filter((row) => row.app === app).map((row) => row.name)
      await tx`DELETE FROM mcp_tools WHERE app = ${app} AND NOT (name = ANY(ARRAY(SELECT jsonb_array_elements_text((${JSON.stringify(names)}::text)::jsonb))))`
    }
  })
}

export async function listMcpCatalog(db: SQL): Promise<McpCatalogRow[]> {
  return db<McpCatalogRow[]>`SELECT app, name, title, description, category, input_schema AS "inputSchema", annotations, roles
    FROM mcp_tools ORDER BY app, category, name`
}
