// The MCP tool catalog the admin page shows. The server reads it from the mcp_tools table, which `bun run mcp:catalog` fills.
export interface CatalogParameter {
  name: string
  type: string
  required: boolean
  description?: string
  values?: string[]
}

export interface CatalogTool {
  app: string
  name: string
  title: string
  description: string
  category: string
  inputSchema: { properties?: Record<string, Record<string, unknown>>; required?: string[] }
  annotations?: { readOnlyHint?: boolean; destructiveHint?: boolean; idempotentHint?: boolean }
  roles?: string[]
}

export interface CatalogApp {
  id: string
  name: string
  endpoint: string
}

export interface CatalogCategory {
  id: string
  title: string
}

export interface CatalogResponse {
  apps: CatalogApp[]
  categories: CatalogCategory[]
  tools: CatalogTool[]
}

export type Access = 'read' | 'write' | 'destructive'
export type AccessFilter = Access | 'all'

export function accessOf(tool: CatalogTool): Access {
  if (tool.annotations?.readOnlyHint) return 'read'
  return tool.annotations?.destructiveHint ? 'destructive' : 'write'
}

export function parametersOf(tool: CatalogTool): CatalogParameter[] {
  const required = new Set(tool.inputSchema.required ?? [])
  return Object.entries(tool.inputSchema.properties ?? {}).map(([name, schema]) => {
    const values = Array.isArray(schema.enum) ? schema.enum.map(String) : undefined
    const type = typeof schema.type === 'string' ? schema.type : values ? 'enum' : 'any'
    return {
      name,
      type,
      required: required.has(name),
      ...(typeof schema.description === 'string' ? { description: schema.description } : {}),
      ...(values ? { values } : {}),
    }
  })
}

// Matches a query against the tool's name, title, and description, ignoring case and extra spaces between words.
export function filterTools(tools: CatalogTool[], query: string, access: AccessFilter, category: string | 'all' = 'all'): CatalogTool[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  return tools.filter((tool) => {
    if (access !== 'all' && accessOf(tool) !== access) return false
    if (category !== 'all' && tool.category !== category) return false
    const haystack = `${tool.name} ${tool.title} ${tool.description}`.toLowerCase()
    return words.every((word) => haystack.includes(word))
  })
}

// The groups that have tools, in the order the server gives them, each with its tools in name order.
export function groupByCategory(
  tools: CatalogTool[],
  categories: CatalogCategory[],
): Array<{ category: CatalogCategory; tools: CatalogTool[] }> {
  return categories
    .map((category) => ({ category, tools: tools.filter((tool) => tool.category === category.id) }))
    .filter((group) => group.tools.length > 0)
}

export function countsOf(tools: CatalogTool[]) {
  const counts = { total: tools.length, read: 0, write: 0, destructive: 0 }
  for (const tool of tools) counts[accessOf(tool)] += 1
  return counts
}
