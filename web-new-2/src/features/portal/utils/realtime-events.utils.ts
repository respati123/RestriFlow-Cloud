import { portalKeys } from '../hooks/portal.keys'
import type { AppNotification } from '../models/portal.model'

export interface RealtimeEvent {
  type: string
  workspaceId?: string
  scope?: string
  reason?: string
  actorId?: string
  // The notification a `notification.created` event carries, for the pop-up toast.
  notification?: AppNotification
}

const LOCAL_WRITE_SUPPRESS_MS = 1500
const lastLocalPlanningWriteByWorkspace = new Map<string, number>()
const pendingLocalPlanningWrites = new Map<string, number>()

/**
 * Records a local planning write so an immediate self-echo WebSocket event does not refetch the same data twice.
 */
export function noteLocalPlanningWrite(workspaceId: string) {
  if (!workspaceId) return
  lastLocalPlanningWriteByWorkspace.set(workspaceId, Date.now())
}

// The server announces a write on the socket before it sends the HTTP response, so the echo of this tab's own write
// arrives while the request is still in flight. Writes are marked from the start until shortly after they finish.
export async function trackLocalPlanningWrite<T>(workspaceId: string, run: () => Promise<T>): Promise<T> {
  noteLocalPlanningWrite(workspaceId)
  pendingLocalPlanningWrites.set(workspaceId, (pendingLocalPlanningWrites.get(workspaceId) ?? 0) + 1)
  try {
    return await run()
  } finally {
    pendingLocalPlanningWrites.set(workspaceId, (pendingLocalPlanningWrites.get(workspaceId) ?? 1) - 1)
    noteLocalPlanningWrite(workspaceId)
  }
}

export function shouldSkipRealtimeEvent(
  event: RealtimeEvent,
  currentUserId?: string,
  now = Date.now(),
): boolean {
  if (event.type !== 'planning.changed' || !event.workspaceId || !currentUserId) return false
  if (event.actorId !== currentUserId) return false
  if ((pendingLocalPlanningWrites.get(event.workspaceId) ?? 0) > 0) return true
  const lastWrite = lastLocalPlanningWriteByWorkspace.get(event.workspaceId)
  return lastWrite !== undefined && now - lastWrite <= LOCAL_WRITE_SUPPRESS_MS
}

function parseNotification(value: unknown): AppNotification | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const record = value as Record<string, unknown>
  if (typeof record.id !== 'string' || typeof record.kind !== 'string' || typeof record.link !== 'string') return undefined
  const data = record.data && typeof record.data === 'object' && !Array.isArray(record.data) ? (record.data as Record<string, unknown>) : {}
  return {
    id: record.id,
    kind: record.kind as AppNotification['kind'],
    link: record.link,
    data,
    readAt: typeof record.readAt === 'string' ? record.readAt : null,
    createdAt: typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
  } as AppNotification
}

export function parseRealtimeEvent(raw: string): RealtimeEvent | null {
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
    const record = parsed as Record<string, unknown>
    if (typeof record.type !== 'string' || !record.type) return null
    return {
      type: record.type,
      workspaceId: typeof record.workspaceId === 'string' ? record.workspaceId : undefined,
      scope: typeof record.scope === 'string' ? record.scope : undefined,
      reason: typeof record.reason === 'string' ? record.reason : undefined,
      actorId: typeof record.actorId === 'string' ? record.actorId : undefined,
      notification: parseNotification(record.notification),
    }
  } catch {
    return null
  }
}

export function queryKeysForRealtimeEvent(event: RealtimeEvent): readonly (readonly string[])[] {
  if (event.type === 'notification.created' || event.type === 'notification') {
    return [portalKeys.notifications]
  }
  const ws = event.workspaceId
  if (!ws) return []

  if (event.type === 'planning.changed') {
    // Project data does not hold comments, so a comment refreshes only the comment threads.
    if (event.scope === 'comments') return [portalKeys.workspaceComments(ws)]
    return [portalKeys.projects(ws)]
  }

  if (event.type === 'workspace.updated') {
    return [
      portalKeys.detail(ws, 'snapshot'),
      portalKeys.detail(ws, 'history'),
      ['portal', ws, 'branch-history'],
      portalKeys.workspaces,
    ]
  }

  if (event.type === 'workspace.changed') {
    return [portalKeys.workspace(ws), portalKeys.workspaces]
  }

  return []
}

export function extractMentionHandle(email: string): string {
  const at = email.indexOf('@')
  return at > 0 ? email.slice(0, at) : email
}
