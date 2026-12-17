// Secrets in API docs. The agent reads them masked and may write only {{variable}} references in their place.
import type { TreeNode } from '@/models/workspace'

type RequestNode = Extract<TreeNode, { kind: 'request' }>

// The name rules match mcp/src/redact.ts, so the desktop app and the agent see the same fields as secret.
export const redactedMarker = '<redacted>'

const sensitiveName = /authorization|cookie|token|secret|password|\bkey\b|api[-_]?key|client[-_]?secret/i

// key, then a colon or equals sign, then the value. A value is a {{reference}} or a run of characters without a delimiter.
const literalPattern = /(authorization|cookie|token|secret|password|api[-_]?key|client[-_]?secret|\bkey\b)["']?\s*[:=]\s*["']?(?:(?:Bearer|Basic)\s+)?(\{\{[^{}]+\}\}|[^"'\s,;}&\r\n]+)/gi

export function isSensitiveName(name: string): boolean {
  return sensitiveName.test(name)
}

export function isReference(value: string): boolean {
  return /^\s*\{\{[^{}]+\}\}\s*$/.test(value)
}

export function hasRedactedMarker(text: string): boolean {
  return text.includes(redactedMarker)
}

// The first literal value written next to a sensitive name, or null when every such value is a {{reference}}.
export function findLiteralSecret(text: string): string | null {
  for (const match of text.matchAll(literalPattern)) {
    if (!match[2].startsWith('{{')) return match[2]
  }
  return null
}

// The same text with every literal secret value replaced by the marker.
export function maskSecretLiterals(text: string): string {
  return text.replace(literalPattern, (match: string, _key: string, value: string) => (value.startsWith('{{') ? match : `${match.slice(0, match.length - value.length)}${redactedMarker}`))
}

// A request as an agent reads it. Literal secrets are masked, {{references}} stay visible.
export function maskRequest(request: RequestNode): RequestNode {
  const fields: Record<string, unknown> = { ...request }
  const maskItems = (items: Array<{ name: string; value: string }>) => items.map((item) => (isSensitiveName(item.name) ? { ...item, value: maskValue(item.value) } : item))
  for (const field of ['headers', 'params', 'pathParams', 'bodyFields']) {
    const items = fields[field]
    if (Array.isArray(items)) fields[field] = maskItems(items)
  }
  for (const field of ['body', 'documentation', 'bodyVariables', 'url', 'preScript', 'postScript']) {
    const text = fields[field]
    if (typeof text === 'string') fields[field] = maskSecretLiterals(text)
  }
  const auth = fields.auth as Record<string, unknown> | undefined
  const authField = auth && typeof auth.type === 'string' ? secretAuthField[auth.type] : undefined
  if (auth && authField && typeof auth[authField] === 'string') fields.auth = { ...auth, [authField]: maskValue(auth[authField]) }
  return fields as RequestNode
}

const secretAuthField: Record<string, string> = { bearer: 'token', basic: 'password', 'api-key': 'value' }

function maskValue(value: string): string {
  return value === '' || isReference(value) || /^\s*(Bearer|Basic)\s+\{\{[^{}]+\}\}\s*$/.test(value) ? value : redactedMarker
}
