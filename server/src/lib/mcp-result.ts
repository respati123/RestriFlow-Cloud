import type { CallToolResult } from '@modelcontextprotocol/server'
import { isRecord } from '@/lib/validation'

// A tool answer as MCP wants it: the JSON as text, and as structured content when it is an object.
export function textResult(value: unknown, isError = false): CallToolResult {
  const content = [{ type: 'text' as const, text: JSON.stringify(value) }]
  if (isError) return { content, isError }
  return { content, structuredContent: isRecord(value) ? value : Array.isArray(value) ? { items: value } : { value }, isError }
}
