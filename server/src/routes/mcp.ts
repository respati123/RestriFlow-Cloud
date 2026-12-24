import { type Args, annotationsFor, inputSchemaOf, MCP_WRITES, REPLAYABLE, toolList, tools } from '@/routes/mcp-tools'
import { textResult } from '@/lib/mcp-result'
import { APP_PREFIX, type AppTool, appToolList, appToolsOf, callAppTool } from '@/services/mcp-app-tools'
import { type CallToolResult, createMcpHandler, LATEST_PROTOCOL_VERSION, McpServer, ProtocolError, ResourceTemplate, SUPPORTED_PROTOCOL_VERSIONS, type StandardSchemaWithJSON } from '@modelcontextprotocol/server'
import type { AppContext } from '@/context'
import { AppError } from '@/lib/errors/app-error'
import { identifyRequest } from '@/lib/request-context'
import { isRecord } from '@/lib/validation'
import { isReadTool, type McpPrincipal, type McpTool } from '@/models/mcp'
import { findMcpReplay, releaseMcpReplay, reserveMcpReplay, saveMcpReplay } from '@/repositories/mcp-replays.repository'
import { bearerToken } from '@/services/auth'
import { APPS } from '@/services/app-integrations'
import { announcePlanningChange } from '@/services/events'
import { guideIsFresh, readMcpGuide } from '@/services/mcp-access'
import { type GuidePrompt, promptsFor, serverInstructions } from '@/services/mcp-guides'
import { authenticateMcpKey, requireWorkspace } from '@/services/mcp-access'
import { DOCUMENT_URI_TEMPLATE, listMcpDocumentResources, readMcpDocumentResource } from '@/services/mcp-access'


export const MCP_CALLS_PER_MINUTE = 240
// The 2026-07-28 revision is served per request from the _meta envelope, with no initialize step. The rest are the SDK's
// stateless legacy versions. Newest first; initialize answers with the client's version when it is here, and with the latest otherwise.
const MODERN_PROTOCOL_VERSION = '2026-07-28'
const SUPPORTED_VERSIONS: readonly string[] = [MODERN_PROTOCOL_VERSION, ...SUPPORTED_PROTOCOL_VERSIONS]

const RPC = { parse: -32700, invalidRequest: -32600, methodNotFound: -32601, invalidParams: -32602, unauthorized: -32001, resourceNotFound: -32002, rateLimited: -32003 }

type RpcRequest = { id?: string | number | null; method?: string; params?: unknown }

function rpcResponse(value: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(value, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
}

function errorResponse(id: RpcRequest['id'], code: number, message: string, { status = 200, data, headers }: { status?: number; data?: unknown; headers?: Record<string, string> } = {}): Response {
  return rpcResponse({ jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data === undefined ? {} : { data }) } }, status, headers)
}

// The text block keeps the plain JSON for older clients. structuredContent must be an object, so a list is wrapped.
async function authenticate(ctx: AppContext, request: Request, id: RpcRequest['id']): Promise<McpPrincipal | Response> {
  try {
    return await authenticateMcpKey(ctx.db, bearerToken(request))
  } catch (error) {
    if (!(error instanceof AppError)) throw error
    return errorResponse(id, RPC.unauthorized, error.message, { status: error.status, data: { code: error.code }, headers: { 'WWW-Authenticate': 'Bearer realm="restriflow", error="invalid_token"' } })
  }
}

// Older clients send only the protocol version, and an unknown one falls back to the first supported version.
function initializeParams(params: Args): Args {
  const requested = params.protocolVersion
  return {
    ...params,
    protocolVersion: typeof requested === 'string' && SUPPORTED_VERSIONS.includes(requested) ? requested : LATEST_PROTOCOL_VERSION,
    clientInfo: isRecord(params.clientInfo) ? params.clientInfo : { name: 'client', version: '0' },
    capabilities: isRecord(params.capabilities) ? params.capabilities : {},
  }
}

export async function handleMcpRequest(ctx: AppContext, request: Request, method: string): Promise<Response> {
  if (method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return errorResponse(null, RPC.parse, 'Invalid JSON.')
  }
  if (!isRecord(body) || body.jsonrpc !== '2.0' || typeof body.method !== 'string') return errorResponse(null, RPC.invalidRequest, 'Invalid request.')
  const rpc = body as RpcRequest
  const id = rpc.id ?? null
  const version = request.headers.get('MCP-Protocol-Version')
  if (version && !SUPPORTED_VERSIONS.includes(version)) return errorResponse(id, RPC.invalidRequest, `Unsupported protocol version ${version}.`, { status: 400, data: { supported: SUPPORTED_VERSIONS } })

  const principal = await authenticate(ctx, request, id)
  if (principal instanceof Response) return principal
  identifyRequest({ userId: principal.userId })
  if (!ctx.limiter.hit(`mcp:${principal.keyId}`, MCP_CALLS_PER_MINUTE, 60_000)) {
    const limited = new AppError('MCP_RATE_LIMITED')
    return errorResponse(id, RPC.rateLimited, limited.message, { status: limited.status, data: { code: limited.code }, headers: { 'Retry-After': '60' } })
  }
  // A notification has no id and never gets an answer.
  if (!('id' in body)) return new Response(null, { status: 202, headers: { 'Cache-Control': 'no-store' } })
  const server = await mcpServerFor(ctx, principal)
  if (rpc.method === 'initialize') body = { ...(body as Args), params: initializeParams(isRecord(rpc.params) ? rpc.params : {}) }
  // createMcpHandler serves both eras statelessly: 2026-07-28 from the _meta envelope, and 2025-era clients through initialize.
  const handler = createMcpHandler(() => server)
  try {
    // Older clients send only application/json, which the SDK refuses with 406. The body is already read, so the request is rebuilt from it.
    const headers = new Headers(request.headers)
    headers.set('Accept', 'application/json, text/event-stream')
    const forwarded = new Request(request.url, { method: 'POST', headers, body: JSON.stringify(body) })
    return await asJsonResponse(await handler.fetch(forwarded, { parsedBody: body }), rpc.id ?? null)
  } finally {
    await server.close()
  }
}

// The SDK may answer a request as a server-sent event stream. The portal answers with one JSON object, as before, so every client
// that reads JSON keeps working. The message with the request's id is the answer; anything else in the stream is dropped.
async function asJsonResponse(response: Response, id: RpcRequest['id']): Promise<Response> {
  if (!(response.headers.get('content-type') ?? '').includes('text/event-stream')) return response
  const events = (await response.text()).split(/\r?\n\r?\n/)
  for (const event of events) {
    const data = event.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n')
    if (!data) continue
    let message: unknown
    try {
      message = JSON.parse(data)
    } catch {
      continue
    }
    if (isRecord(message) && message.id === id && ('result' in message || 'error' in message)) {
      return new Response(JSON.stringify(message), { status: response.status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
    }
  }
  return response
}

async function runTool(ctx: AppContext, principal: McpPrincipal, tool: McpTool, args: Args, replayId: string | null): Promise<unknown> {
  try {
    if (tools[tool].inWorkspace) await requireWorkspace(ctx.db, principal, tool, args.workspaceId)
    const result = await tools[tool].run(ctx.db, principal, args, ctx)
    if (replayId) await saveMcpReplay(ctx.db, principal.keyId, tool, replayId, result)
    return result
  } catch (error) {
    if (replayId) await releaseMcpReplay(ctx.db, principal.keyId, tool, replayId)
    throw error
  }
}

// The services check their own arguments and answer with their own messages, so the SDK only needs the shape of each tool.
function passThroughSchema(jsonSchema: Record<string, unknown>): StandardSchemaWithJSON<unknown> {
  const standard = {
    version: 1,
    vendor: 'restriflow',
    validate: (value: unknown) => ({ value }),
    jsonSchema: { input: () => jsonSchema, output: () => jsonSchema },
  }
  return { '~standard': standard } as unknown as StandardSchemaWithJSON<unknown>
}

type ToolOutcome = { value: unknown; isError: boolean }

// One portal tool call: the guide check, the replay of a retried write, the run, and the broadcast after a write.
// MCP_WRITES only says who to tell. The guide check covers every tool that is not a read, listed there or not.
async function runToolCall(ctx: AppContext, principal: McpPrincipal, tool: McpTool, args: Args): Promise<ToolOutcome> {
  const write = MCP_WRITES[tool]
  // The playbook is the agent's mandatory context. A refused write carries it, and reading it here counts.
  if (!isReadTool(tool) && principal.tools.includes(tool) && !guideIsFresh(principal)) {
    const error = new AppError('MCP_GUIDE_REQUIRED')
    return { value: { code: error.code, error: error.message, guide: await readMcpGuide(ctx.db, principal) }, isError: true }
  }
  // shortcut: replay cache keys on mcp_keys(id); skip for CLI sessions until replays drop the FK
  const replayId = principal.kind !== 'session' && REPLAYABLE.has(tool) && typeof args.clientRequestId === 'string' && args.clientRequestId.length > 0 && args.clientRequestId.length <= 100 ? args.clientRequestId : null
  try {
    if (replayId && !(await reserveMcpReplay(ctx.db, principal.keyId, tool, replayId))) {
      const stored = await findMcpReplay(ctx.db, principal.keyId, tool, replayId)
      if (!stored) throw new AppError('MCP_REQUEST_IN_PROGRESS')
      return { value: stored.result, isError: false }
    }
    const result = await runTool(ctx, principal, tool, args, replayId)
    if (write && typeof args.workspaceId === 'string')
      await announcePlanningChange(ctx, args.workspaceId, principal.userId, write.scope, write.target(args))
    return { value: result, isError: false }
  } catch (error) {
    // The details name what to fix: missing sections, the approval a step waits for, failing readiness items.
    if (error instanceof AppError) return { value: { code: error.code, error: error.message, ...(error.details === undefined ? {} : { details: error.details }) }, isError: true }
    throw error
  }
}

function promptResult(prompt: GuidePrompt, args: Args | undefined) {
  const values = Object.fromEntries(Object.entries(args ?? {}).map(([key, value]) => [key, String(value)]))
  if (prompt.arguments.some((argument) => argument.required && !values[argument.name])) throw new ProtocolError(RPC.invalidParams, 'Prompt arguments are missing.')
  return { description: prompt.description, messages: [{ role: 'user' as const, content: { type: 'text' as const, text: prompt.text(values) } }] }
}

function promptArgumentsSchema(prompt: GuidePrompt): Record<string, unknown> {
  return {
    type: 'object',
    properties: Object.fromEntries(prompt.arguments.map((argument) => [argument.name, { type: 'string', description: argument.description }])),
    required: prompt.arguments.filter((argument) => argument.required).map((argument) => argument.name),
  }
}

// One MCP server per request, built from the key that made it: the tools, prompts, and documents it may use.
async function mcpServerFor(ctx: AppContext, principal: McpPrincipal): Promise<McpServer> {
  const server = new McpServer(
    { name: 'restriflow', title: 'RestriFlow', version: '1.1.0' },
    {
      instructions: serverInstructions(principal.roles),
      // Advertised as before, whatever the key holds, so clients that check these up front keep working.
      capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: { listChanged: false, subscribe: false } },
    },
  )
  // Every portal tool answers a call, so a key that may not use one gets the same refusal as before. Only the list is per key.
  for (const name of Object.keys(tools) as McpTool[]) {
    const tool = name
    server.registerTool(
      tool,
      { title: tools[tool].title, description: tools[tool].description, inputSchema: passThroughSchema(inputSchemaOf(tool)), annotations: annotationsFor(tool) },
      async (args) => {
        const outcome = await runToolCall(ctx, principal, tool, isRecord(args) ? args : {})
        return textResult(outcome.value, outcome.isError)
      },
    )
  }
  // Every app tool answers a call, as portal tools do; the list below holds only what this key may see.
  for (const app of APPS) {
    if (!ctx.apps.enabled(app)) continue
    let all: AppTool[]
    try {
      all = await appToolsOf(ctx, app, principal)
    } catch (error) {
      if (!(error instanceof AppError)) throw error
      continue
    }
    for (const tool of all) {
      const name = `${APP_PREFIX[app]}${tool.name}`
      server.registerTool(
        name,
        { title: tool.title, description: tool.description, inputSchema: passThroughSchema(tool.inputSchema ?? { type: 'object', properties: {} }), annotations: tool.annotations },
        async (args) => (await callAppTool(ctx, principal, name, isRecord(args) ? args : {})) as CallToolResult,
      )
    }
  }
  const appTools = await appToolList(ctx, principal)
  const listed = [...toolList(principal), ...appTools]
  server.server.setRequestHandler('tools/list', () => ({ tools: listed as never }))
  for (const prompt of promptsFor(principal.roles)) {
    server.registerPrompt(prompt.name, { title: prompt.title, description: prompt.description, argsSchema: passThroughSchema(promptArgumentsSchema(prompt)) }, async (args) =>
      promptResult(prompt, isRecord(args) ? (args as Args) : undefined),
    )
  }
  server.registerResource(
    'planning-document',
    new ResourceTemplate(DOCUMENT_URI_TEMPLATE, { list: async () => ({ resources: await listMcpDocumentResources(ctx.db, principal) }) }),
    { title: 'Planning document', description: 'A BRD or PRD of a workspace, as markdown.', mimeType: 'text/markdown' },
    async (uri) => {
      try {
        return { contents: await readMcpDocumentResource(ctx.db, principal, uri.toString()) }
      } catch (error) {
        if (!(error instanceof AppError)) throw error
        // The SDK turns a -32002 error that carries data.uri into -32602, so the URI goes under another key.
        throw new ProtocolError(RPC.resourceNotFound, 'Resource not found.', { requested: uri.toString(), code: error.code })
      }
    },
  )
  return server
}
