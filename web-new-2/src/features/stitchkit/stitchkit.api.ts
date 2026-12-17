import { ApiError } from '@/lib/api'
import type { ProjectComment } from './model/comment'
import type {
  ComponentGroup,
  Device,
  HistoryEntry,
  NodeInput,
  NodePatch,
  NodeRow,
  Page,
  Project,
  Screen,
  ScreenDoc,
  Tokens,
} from './model/node'
import type { TrashItem, TrashType } from './model/trash'
import type { DocumentPayload } from './stitchkit.doc'

// Errors come from two places: the portal (`{ code, error }`, e.g. APP_UNAVAILABLE when the design server is down)
// and the design server behind it (`{ error, conflict }`). Both end up here as one error type.
export class StitchkitError extends ApiError {
  readonly code: string | null
  readonly conflict: boolean
  constructor(message: string, status: number, code: string | null, conflict: boolean) {
    super(message, status)
    this.code = code
    this.conflict = conflict
  }
}

export const isUnavailable = (error: unknown) => error instanceof StitchkitError && error.code === 'APP_UNAVAILABLE'

export const stitchkitBase = (workspaceId: string) => `/api/workspaces/${encodeURIComponent(workspaceId)}/apps/stitchkit/api`

async function call<T>(workspaceId: string, method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${stitchkitBase(workspaceId)}${path}`, {
    method,
    credentials: 'include',
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const type = response.headers.get('content-type') ?? ''
  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    const message = typeof result.error === 'string' ? result.error : `Request failed (${response.status})`
    throw new StitchkitError(message, response.status, typeof result.code === 'string' ? result.code : null, result.conflict === true)
  }
  return (type.includes('application/json') ? response.json() : response.text()) as Promise<T>
}

export interface StyleOp {
  group: string
  value: string | null
}

export type ProjectSummary = Project & { screenCount: number; componentCount: number }

export interface ProjectReference {
  id: string
  projectId: string
  name: string
  mimeType: string
  size: number
  createdAt: string
}

export interface Release {
  version: number
  notes: string
  createdAt: string
  createdBy: string
  screenCount: number
  componentCount: number
}

type Changes = {
  added: { id: string; name: string }[]
  removed: { id: string; name: string }[]
  changed: { id: string; name: string; changes: string[] }[]
}
export interface ReleaseDiff {
  from: number
  to: number
  components: Changes
  screens: Changes
  tokens: string[]
}

type Rev = Pick<NodeRow, 'rev'>
const expectRev = (node?: Rev) => (node ? { expectedRev: node.rev } : {})
const expectVersion = (version?: number) => (version === undefined ? {} : { expectedVersion: version })

// Style changes run one at a time. The rev the editor sends skips past this client's own style writes, so two quick
// clicks do not refuse each other (409). Writes by anyone else still conflict.
const ownStyleRevs = new Map<string, Map<number, number>>()
let styleQueue: Promise<unknown> = Promise.resolve()
function latestOwnRev(id: string, rev: number): number {
  const steps = ownStyleRevs.get(id)
  let current = rev
  for (let next = steps?.get(current); next !== undefined; next = steps?.get(current)) current = next
  return current
}

export function stitchkitApi(ws: string) {
  const c = <T>(method: string, path: string, body?: unknown) => call<T>(ws, method, path, body)

  const styleNodes = (nodes: Pick<NodeRow, 'id' | 'rev'>[], ops: StyleOp[]): Promise<ScreenDoc> => {
    const run = async () => {
      const sent = nodes.map((n) => ({ id: n.id, rev: latestOwnRev(n.id, n.rev) }))
      const doc = await c<ScreenDoc>('POST', '/nodes/style', {
        nodeIds: sent.map((n) => n.id),
        ops,
        expectedRevs: Object.fromEntries(sent.map((n) => [n.id, n.rev])),
      })
      for (const n of sent) {
        const now = doc.nodes.find((x) => x.id === n.id)?.rev
        if (now === undefined || now === n.rev) continue
        const steps = ownStyleRevs.get(n.id) ?? new Map<number, number>()
        if (steps.size > 50) steps.clear()
        steps.set(n.rev, now)
        ownStyleRevs.set(n.id, steps)
      }
      return doc
    }
    const next = styleQueue.then(run, run)
    styleQueue = next.catch(() => undefined)
    return next
  }

  return {
    access: () => c<{ canWrite: boolean; isOwner: boolean }>('GET', '/access'),
    listProjects: () => c<ProjectSummary[]>('GET', '/projects'),
    createProject: (body: { name: string; description?: string }) => c<Project>('POST', '/projects', body),
    updateProject: (
      id: string,
      body: {
        name?: string
        description?: string | null
        tokens?: Tokens
        designMd?: string
        componentRulesMd?: string
        variantCount?: 0 | 3
      },
    ) => c<Project>('PATCH', `/projects/${id}`, body),
    deleteProject: (id: string) => c('DELETE', `/projects/${id}`),
    duplicateProject: (id: string, name?: string) => c<Project>('POST', `/projects/${id}/duplicate`, { name }),
    setSelection: (projectId: string, screenId: string | null, nodeIds: string[]) =>
      c('PUT', `/projects/${projectId}/selection`, { screenId, nodeIds }),
    document: (projectId: string) => c<DocumentPayload>('GET', `/projects/${projectId}`),
    loadScreen: (screenId: string) => c<ScreenDoc>('GET', `/screens/${screenId}`),

    listReferences: (projectId: string) => c<ProjectReference[]>('GET', `/projects/${projectId}/references`),
    uploadReference: (projectId: string, body: { name: string; mimeType: string; data: string }) =>
      c<ProjectReference>('POST', `/projects/${projectId}/references`, body),
    deleteReference: (id: string) => c('DELETE', `/references/${id}`),
    referenceUrl: (id: string) => `${stitchkitBase(ws)}/references/${id}/content`,

    createScreen: (projectId: string, body: { pageId?: string; name: string; device: Device; tree?: NodeInput[] }) =>
      c<ScreenDoc>('POST', `/projects/${projectId}/screens`, body),
    updateScreen: (
      id: string,
      body: {
        name?: string
        x?: number
        y?: number
        device?: Device
        width?: number
        height?: number
        group?: ComponentGroup | null
        pageId?: string
      },
    ) => c<ScreenDoc>('PATCH', `/screens/${id}`, body),
    deleteScreen: (id: string) => c<{ ok: true; detached: number }>('DELETE', `/screens/${id}`),
    chooseVariant: (id: string) => c<Screen>('POST', `/screens/${id}/choose-variant`),
    duplicateScreen: (id: string, name?: string) => c<ScreenDoc>('POST', `/screens/${id}/duplicate`, { name }),
    history: (id: string) => c<HistoryEntry[]>('GET', `/screens/${id}/history`),
    undo: (id: string) => c<ScreenDoc>('POST', `/screens/${id}/undo`),
    redo: (id: string) => c<ScreenDoc>('POST', `/screens/${id}/redo`),
    restoreVersion: (id: string, historyId: number) => c<ScreenDoc>('POST', `/screens/${id}/history/${historyId}/restore`),
    createComponent: (projectId: string, body: { pageId?: string; name: string; width?: number; tree: NodeInput[] }) =>
      c<ScreenDoc>('POST', `/projects/${projectId}/components`, body),

    createPage: (projectId: string, name: string) => c<Page>('POST', `/projects/${projectId}/pages`, { name }),
    renamePage: (pageId: string, name: string) => c<Page>('PATCH', `/pages/${pageId}`, { name }),
    movePage: (pageId: string, position: number) => c<Page>('PATCH', `/pages/${pageId}`, { position }),
    deletePage: (pageId: string) => c<{ ok: true; deletedScreens: number }>('DELETE', `/pages/${pageId}`),

    insertNodes: (screenId: string, body: { parentId: string | null; index?: number; nodes: NodeInput[] }) =>
      c<{ ids: string[]; doc: ScreenDoc }>('POST', `/screens/${screenId}/nodes/batch`, body),
    updateNode: (id: string, patch: NodePatch, node?: Rev) => c<ScreenDoc>('PATCH', `/nodes/${id}`, { ...patch, ...expectRev(node) }),
    styleNodes,
    deleteNode: (id: string, node?: Rev) => c<ScreenDoc>('DELETE', `/nodes/${id}${node ? `?expectedRev=${node.rev}` : ''}`),
    deleteNodes: (ids: string[], version?: number) => c<ScreenDoc>('POST', '/nodes/delete', { nodeIds: ids, ...expectVersion(version) }),
    moveNode: (id: string, parentId: string | null, index: number, node?: Rev) =>
      c<ScreenDoc>('POST', `/nodes/${id}/move`, { parentId, index, ...expectRev(node) }),
    duplicateNodes: (ids: string[]) => c<{ ids: string[]; doc: ScreenDoc }>('POST', '/nodes/duplicate', { nodeIds: ids }),
    groupNodes: (ids: string[], version?: number) =>
      c<{ groupId: string; doc: ScreenDoc }>('POST', '/nodes/group', { nodeIds: ids, ...expectVersion(version) }),
    componentize: (nodeId: string, name: string) =>
      c<{ componentId: string; instanceId: string }>('POST', `/nodes/${nodeId}/componentize`, { name }),
    detach: (nodeId: string) => c<ScreenDoc>('POST', `/nodes/${nodeId}/detach`),

    exportScreen: (id: string, format: 'html' | 'react') => c<string>('GET', `/screens/${id}/export?format=${format}`),
    exportScreenUrl: (id: string, format: 'html' | 'react') => `${stitchkitBase(ws)}/screens/${id}/export?format=${format}&download=1`,
    exportProjectUrl: (projectId: string) => `${stitchkitBase(ws)}/projects/${projectId}/export?format=react`,
    exportTokens: (projectId: string, format: 'w3c' | 'tailwind') =>
      c<{ format: string; content: string }>('GET', `/projects/${projectId}/tokens?format=${format}`),
    importTokens: (projectId: string, format: 'w3c' | 'tailwind', content: string) =>
      c<{ tokens: Tokens; skipped: string[] }>('POST', `/projects/${projectId}/tokens/import`, { format, content }),

    listReleases: (projectId: string) => c<Release[]>('GET', `/projects/${projectId}/releases`),
    createRelease: (projectId: string, notes: string) => c<Release>('POST', `/projects/${projectId}/releases`, { notes }),
    releaseDiff: (projectId: string, from: number, to: number) =>
      c<ReleaseDiff>('GET', `/projects/${projectId}/releases/diff?from=${from}&to=${to}`),
    restoreRelease: (projectId: string, version: number, name?: string) =>
      c<Project>('POST', `/projects/${projectId}/releases/${version}/restore`, { name }),

    listTrash: (projectId: string) => c<TrashItem[]>('GET', `/projects/${projectId}/trash`),
    restoreTrash: (type: TrashType, id: string) => c('POST', `/trash/${type}/${id}/restore`),
    purgeTrash: (type: TrashType, id: string) => c('DELETE', `/trash/${type}/${id}`),

    listComments: (projectId: string, withHistory = false) =>
      c<ProjectComment[]>('GET', `/projects/${projectId}/comments${withHistory ? '?withHistory=1' : ''}`),
    addComment: (projectId: string, input: { screenId: string; nodeId?: string | null; body: string }) =>
      c<ProjectComment>('POST', `/projects/${projectId}/comments`, input),
    replyComment: (commentId: string, body: string) => c<ProjectComment>('POST', `/comments/${commentId}/replies`, { body }),
    resolveComment: (commentId: string, note: string) => c<ProjectComment>('POST', `/comments/${commentId}/resolve`, { note }),
  }
}

export type StitchkitApi = ReturnType<typeof stitchkitApi>
