import type { ApiNode } from '../models/portal.model'
import { isSensitiveName, MASKED_VALUE, redactText } from './documentation-redaction'
import { requestBodyMode, visibleKeyValueRows } from './request-documentation.utils'

export type SnippetLanguage = 'curl' | 'fetch' | 'axios'

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`
}

function appendQueryParams(rawUrl: string, params: Array<[string, string]>): string {
  if (!params.length) return rawUrl
  const query = params.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`).join('&')
  return rawUrl.includes('?') ? `${rawUrl}&${query}` : `${rawUrl}?${query}`
}

interface PreparedSnippet {
  method: string
  url: string
  headers: Array<[string, string]>
  bodyMode: string
  rawBody: string
  formFields: Array<{ name: string; value: string; type: 'text' | 'file' }>
}

function prepareRequest(request: ApiNode): PreparedSnippet {
  const method = (request.method ?? 'GET').toUpperCase()
  const bodyMode = requestBodyMode(request)
  const auth = request.auth ?? { type: 'none' as const }

  const queryRows = visibleKeyValueRows(request.params, true).map((row): [string, string] => [
    row.name.trim(),
    isSensitiveName(row.name) ? MASKED_VALUE : row.value,
  ])
  if (auth.type === 'api-key' && auth.location === 'query' && auth.name.trim()) {
    queryRows.push([auth.name.trim(), '<api-key>'])
  }

  const baseUrl = redactText(request.url?.trim() || 'https://api.example.com')
  const url = appendQueryParams(baseUrl, queryRows)

  const headerMap = new Map<string, [string, string]>()
  for (const row of visibleKeyValueRows(request.headers, true)) {
    const name = row.name.trim()
    headerMap.set(name.toLowerCase(), [name, isSensitiveName(name) ? MASKED_VALUE : redactText(row.value)])
  }

  if (auth.type === 'bearer' && !headerMap.has('authorization')) {
    headerMap.set('authorization', ['Authorization', 'Bearer <token>'])
  } else if (auth.type === 'basic' && !headerMap.has('authorization')) {
    headerMap.set('authorization', ['Authorization', 'Basic <base64-credentials>'])
  } else if (auth.type === 'api-key' && auth.location === 'header' && auth.name.trim()) {
    const key = auth.name.trim()
    if (!headerMap.has(key.toLowerCase())) headerMap.set(key.toLowerCase(), [key, '<api-key>'])
  }

  const canSendBody = method !== 'GET' && method !== 'HEAD' && bodyMode !== 'none'
  const isMultipart = bodyMode === 'form-data' || bodyMode === 'multipart/form-data'
  const isUrlEncoded = bodyMode === 'urlencoded' || bodyMode === 'x-www-form-urlencoded'

  if (canSendBody && !isMultipart && !headerMap.has('content-type')) {
    const contentType = isUrlEncoded
      ? 'application/x-www-form-urlencoded'
      : bodyMode === 'file'
        ? request.bodyMimeType || 'application/octet-stream'
        : bodyMode === 'json' || bodyMode === 'graphql'
          ? 'application/json'
          : request.bodyMimeType || 'text/plain'
    headerMap.set('content-type', ['Content-Type', contentType])
  }

  let rawBody = ''
  if (canSendBody) {
    if (bodyMode === 'graphql') {
      let variables: unknown = {}
      try {
        variables = JSON.parse(request.bodyVariables || '{}')
      } catch {
        variables = {}
      }
      rawBody = redactText(JSON.stringify({ query: request.body ?? '', variables }, null, 2))
    } else if (!isMultipart && !isUrlEncoded && bodyMode !== 'file') {
      rawBody = redactText(request.body ?? '')
    }
  }

  const formFields = canSendBody
    ? (request.bodyFields ?? [])
        .filter((field) => field.enabled && field.name.trim())
        .map((field) => ({
          name: field.name.trim(),
          value: isSensitiveName(field.name) ? MASKED_VALUE : field.type === 'file' ? field.fileName || 'file.bin' : field.value,
          type: field.type,
        }))
    : []

  return { method, url, headers: [...headerMap.values()], bodyMode: canSendBody ? bodyMode : 'none', rawBody, formFields }
}

export function buildCurlSnippet(request: ApiNode): string {
  const prep = prepareRequest(request)
  const lines = [`curl -X ${prep.method} ${shellQuote(prep.url)}`]
  for (const [name, value] of prep.headers) {
    lines.push(`  -H ${shellQuote(`${name}: ${value}`)}`)
  }
  if (prep.bodyMode === 'form-data' || prep.bodyMode === 'multipart/form-data') {
    for (const field of prep.formFields) {
      const value = field.type === 'file' ? `@${field.value}` : field.value
      lines.push(`  -F ${shellQuote(`${field.name}=${value}`)}`)
    }
  } else if (prep.bodyMode === 'urlencoded' || prep.bodyMode === 'x-www-form-urlencoded') {
    for (const field of prep.formFields) {
      lines.push(`  --data-urlencode ${shellQuote(`${field.name}=${field.value}`)}`)
    }
  } else if (prep.bodyMode === 'file') {
    lines.push(`  --data-binary '@file.bin'`)
  } else if (prep.bodyMode !== 'none' && prep.rawBody.trim()) {
    lines.push(`  -d ${shellQuote(prep.rawBody)}`)
  }
  return lines.join(' \\\n')
}

export function buildFetchSnippet(request: ApiNode): string {
  const prep = prepareRequest(request)
  const setup: string[] = []
  const options: string[] = [`  method: ${JSON.stringify(prep.method)},`]

  if (prep.headers.length) {
    const headerLines = prep.headers.map(([name, value]) => `    ${JSON.stringify(name)}: ${JSON.stringify(value)},`)
    options.push(`  headers: {\n${headerLines.join('\n')}\n  },`)
  }

  if (prep.bodyMode === 'form-data' || prep.bodyMode === 'multipart/form-data') {
    setup.push('const form = new FormData()')
    for (const field of prep.formFields) {
      setup.push(
        field.type === 'file'
          ? `form.append(${JSON.stringify(field.name)}, fileInput.files[0]) // ${field.value}`
          : `form.append(${JSON.stringify(field.name)}, ${JSON.stringify(field.value)})`,
      )
    }
    options.push('  body: form,')
  } else if (prep.bodyMode === 'urlencoded' || prep.bodyMode === 'x-www-form-urlencoded') {
    const entries = prep.formFields.map((field) => `  ${JSON.stringify(field.name)}: ${JSON.stringify(field.value)},`)
    setup.push(`const params = new URLSearchParams({\n${entries.join('\n')}\n})`)
    options.push('  body: params,')
  } else if (prep.bodyMode === 'file') {
    options.push('  body: fileBlob,')
  } else if (prep.bodyMode !== 'none' && prep.rawBody.trim()) {
    const isJson = prep.bodyMode === 'json' || prep.bodyMode === 'graphql'
    if (isJson) {
      try {
        const formatted = JSON.stringify(JSON.parse(prep.rawBody), null, 2).replace(/\n/g, '\n  ')
        options.push(`  body: JSON.stringify(${formatted}),`)
      } catch {
        options.push(`  body: ${JSON.stringify(prep.rawBody)},`)
      }
    } else {
      options.push(`  body: ${JSON.stringify(prep.rawBody)},`)
    }
  }

  const prefix = setup.length ? `${setup.join('\n')}\n\n` : ''
  return `${prefix}const response = await fetch(${JSON.stringify(prep.url)}, {\n${options.join('\n')}\n})\nconst data = await response.json()`
}

export function buildAxiosSnippet(request: ApiNode): string {
  const prep = prepareRequest(request)
  const setup: string[] = ["import axios from 'axios'"]
  const config: string[] = [`  method: ${JSON.stringify(prep.method)},`, `  url: ${JSON.stringify(prep.url)},`]

  if (prep.headers.length) {
    const headerLines = prep.headers.map(([name, value]) => `    ${JSON.stringify(name)}: ${JSON.stringify(value)},`)
    config.push(`  headers: {\n${headerLines.join('\n')}\n  },`)
  }

  if (prep.bodyMode === 'form-data' || prep.bodyMode === 'multipart/form-data') {
    setup.push('', 'const form = new FormData()')
    for (const field of prep.formFields) {
      setup.push(
        field.type === 'file'
          ? `form.append(${JSON.stringify(field.name)}, fileInput.files[0]) // ${field.value}`
          : `form.append(${JSON.stringify(field.name)}, ${JSON.stringify(field.value)})`,
      )
    }
    config.push('  data: form,')
  } else if (prep.bodyMode === 'urlencoded' || prep.bodyMode === 'x-www-form-urlencoded') {
    const entries = prep.formFields.map((field) => `  ${JSON.stringify(field.name)}: ${JSON.stringify(field.value)},`)
    setup.push('', `const data = new URLSearchParams({\n${entries.join('\n')}\n})`)
    config.push('  data,')
  } else if (prep.bodyMode === 'file') {
    config.push('  data: fileBlob,')
  } else if (prep.bodyMode !== 'none' && prep.rawBody.trim()) {
    const isJson = prep.bodyMode === 'json' || prep.bodyMode === 'graphql'
    if (isJson) {
      try {
        const formatted = JSON.stringify(JSON.parse(prep.rawBody), null, 2).replace(/\n/g, '\n  ')
        config.push(`  data: ${formatted},`)
      } catch {
        config.push(`  data: ${JSON.stringify(prep.rawBody)},`)
      }
    } else {
      config.push(`  data: ${JSON.stringify(prep.rawBody)},`)
    }
  }

  return `${setup.join('\n')}\n\nconst { data: result } = await axios({\n${config.join('\n')}\n})`
}

export function buildRequestSnippet(request: ApiNode, language: SnippetLanguage): string {
  if (language === 'fetch') return buildFetchSnippet(request)
  if (language === 'axios') return buildAxiosSnippet(request)
  return buildCurlSnippet(request)
}
