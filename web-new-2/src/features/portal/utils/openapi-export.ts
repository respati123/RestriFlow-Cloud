import type { ApiNode } from '../models/portal.model'
import { isSensitiveName, MASKED_VALUE, redactText } from './documentation-redaction'
import { requestBodyMode, visibleKeyValueRows } from './request-documentation.utils'

type OpenApiSpec = {
  openapi: string
  info: { title: string; version: string }
  servers?: Array<{ url: string }>
  paths: Record<string, Record<string, unknown>>
}

const VALID_METHODS = new Set(['get', 'post', 'put', 'patch', 'delete', 'options', 'head', 'trace'])

function parsePathAndServer(rawUrl: string): { server: string | null; path: string } {
  const cleaned = rawUrl.trim()
  if (!cleaned) return { server: null, path: '/' }
  const withoutQuery = cleaned.split('?')[0] ?? cleaned
  // Convert {{var}} placeholders into OpenAPI {var} template syntax.
  const openApiUrl = withoutQuery.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, '{$1}')
  try {
    const parsed = new URL(openApiUrl)
    return { server: parsed.origin, path: parsed.pathname || '/' }
  } catch {
    const strippedBase = openApiUrl.replace(/^\{[^}]+\}/, '')
    const path = strippedBase.startsWith('/') ? strippedBase : `/${strippedBase}`
    return { server: null, path: path.replace(/\/{2,}/g, '/') || '/' }
  }
}

function tryParseJson(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

function buildOperation(request: ApiNode, tag: string | null): Record<string, unknown> {
  const operation: Record<string, unknown> = {
    summary: request.name,
  }
  if (tag) operation.tags = [tag]
  if (request.documentation?.trim()) operation.description = redactText(request.documentation.trim())
  if (request.deprecated) operation.deprecated = true

  const parameters: Array<Record<string, unknown>> = []
  for (const row of visibleKeyValueRows(request.pathParams)) {
    parameters.push({
      name: row.name.trim(),
      in: 'path',
      required: true,
      ...(row.description ? { description: row.description } : {}),
      schema: { type: 'string', ...(row.value ? { example: isSensitiveName(row.name) ? MASKED_VALUE : row.value } : {}) },
    })
  }
  for (const row of visibleKeyValueRows(request.params, true)) {
    parameters.push({
      name: row.name.trim(),
      in: 'query',
      ...(row.description ? { description: row.description } : {}),
      schema: { type: 'string', ...(row.value ? { example: isSensitiveName(row.name) ? MASKED_VALUE : row.value } : {}) },
    })
  }
  for (const row of visibleKeyValueRows(request.headers, true)) {
    parameters.push({
      name: row.name.trim(),
      in: 'header',
      ...(row.description ? { description: row.description } : {}),
      schema: { type: 'string', ...(row.value ? { example: isSensitiveName(row.name) ? MASKED_VALUE : redactText(row.value) } : {}) },
    })
  }
  if (parameters.length) operation.parameters = parameters

  const bodyMode = requestBodyMode(request)
  if (bodyMode !== 'none') {
    if (
      bodyMode === 'form-data' ||
      bodyMode === 'multipart/form-data' ||
      bodyMode === 'urlencoded' ||
      bodyMode === 'x-www-form-urlencoded'
    ) {
      const mediaType = bodyMode.includes('form') ? 'multipart/form-data' : 'application/x-www-form-urlencoded'
      const properties = Object.fromEntries(
        (request.bodyFields ?? [])
          .filter((field) => field.enabled && field.name.trim())
          .map((field) => [
            field.name.trim(),
            field.type === 'file'
              ? { type: 'string', format: 'binary' }
              : { type: 'string', example: isSensitiveName(field.name) ? MASKED_VALUE : field.value },
          ]),
      )
      operation.requestBody = {
        content: { [mediaType]: { schema: { type: 'object', properties } } },
      }
    } else if (bodyMode === 'file') {
      operation.requestBody = {
        content: { [request.bodyMimeType || 'application/octet-stream']: { schema: { type: 'string', format: 'binary' } } },
      }
    } else if (request.body?.trim()) {
      const mediaType = bodyMode === 'json' || bodyMode === 'graphql' ? 'application/json' : request.bodyMimeType || 'text/plain'
      const redacted = redactText(request.body)
      operation.requestBody = {
        content: { [mediaType]: { example: mediaType === 'application/json' ? tryParseJson(redacted) : redacted } },
      }
    }
  }

  const responses: Record<string, unknown> = {}
  for (const res of request.responses ?? []) {
    const code = res.statusCode.trim() || '200'
    const content: Record<string, unknown> = {}
    for (const item of res.content ?? []) {
      const mediaType = item.mediaType.trim() || 'application/json'
      const mediaObj: Record<string, unknown> = {}
      if (item.schema.trim()) {
        const parsedSchema = tryParseJson(redactText(item.schema))
        if (parsedSchema && typeof parsedSchema === 'object') mediaObj.schema = parsedSchema
      }
      if (item.example.trim()) {
        const redactedExample = redactText(item.example)
        mediaObj.example = mediaType.includes('json') ? tryParseJson(redactedExample) : redactedExample
      }
      content[mediaType] = mediaObj
    }
    responses[code] = {
      description: res.description?.trim() || `HTTP ${code}`,
      ...(Object.keys(content).length ? { content } : {}),
    }
  }
  operation.responses = Object.keys(responses).length ? responses : { '200': { description: 'OK' } }

  return operation
}

export function buildOpenApiSpec(workspaceName: string, tree: ApiNode[]): OpenApiSpec {
  const servers = new Set<string>()
  const paths: Record<string, Record<string, unknown>> = {}

  const walk = (nodes: ApiNode[], folderPath: string[]) => {
    for (const node of nodes) {
      if (node.kind === 'folder') {
        walk(node.children ?? [], [...folderPath, node.name])
        continue
      }
      const method = (node.method ?? 'GET').toLowerCase()
      if (!VALID_METHODS.has(method)) continue
      const { server, path } = parsePathAndServer(node.url ?? '')
      if (server) servers.add(server)
      if (!paths[path]) paths[path] = {}
      paths[path][method] = buildOperation(node, folderPath.length ? folderPath.join(' / ') : null)
    }
  }

  walk(tree, [])

  return {
    openapi: '3.0.3',
    info: {
      title: workspaceName.trim() || 'RestriFlow API',
      version: '1.0.0',
    },
    ...(servers.size ? { servers: [...servers].map((url) => ({ url })) } : {}),
    paths,
  }
}
