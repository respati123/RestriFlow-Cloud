import { describe, expect, it } from 'vitest'
import {
  extractMentionHandle,
  noteLocalPlanningWrite,
  parseRealtimeEvent,
  queryKeysForRealtimeEvent,
  shouldSkipRealtimeEvent,
  trackLocalPlanningWrite,
} from './realtime-events.utils'

describe('parseRealtimeEvent', () => {
  it('parses valid server event JSON and rejects malformed messages', () => {
    expect(parseRealtimeEvent('{"type":"planning.changed","workspaceId":"ws-1","scope":"items"}')).toEqual({
      type: 'planning.changed',
      workspaceId: 'ws-1',
      scope: 'items',
      reason: undefined,
      actorId: undefined,
    })
    expect(parseRealtimeEvent('not-json')).toBeNull()
    expect(parseRealtimeEvent('{}')).toBeNull()
  })

  it('suppresses self-echo planning events immediately after a local write', () => {
    noteLocalPlanningWrite('ws-echo')
    const now = Date.now()
    expect(
      shouldSkipRealtimeEvent({ type: 'planning.changed', workspaceId: 'ws-echo', scope: 'items', actorId: 'user-1' }, 'user-1', now + 200),
    ).toBe(true)
    expect(
      shouldSkipRealtimeEvent({ type: 'planning.changed', workspaceId: 'ws-echo', scope: 'items', actorId: 'user-2' }, 'user-1', now + 200),
    ).toBe(false)
    expect(
      shouldSkipRealtimeEvent(
        { type: 'planning.changed', workspaceId: 'ws-echo', scope: 'items', actorId: 'user-1' },
        'user-1',
        now + 5000,
      ),
    ).toBe(false)
  })
})

describe('queryKeysForRealtimeEvent', () => {
  it('invalidates project queries on planning.changed and comments queries for comment scope', () => {
    expect(queryKeysForRealtimeEvent({ type: 'planning.changed', workspaceId: 'ws-1', scope: 'items' })).toEqual([
      ['portal', 'ws-1', 'projects'],
      ['portal', 'ws-1', 'request-backlinks'],
    ])
    expect(queryKeysForRealtimeEvent({ type: 'planning.changed', workspaceId: 'ws-1', scope: 'comments' })).toEqual([
      ['portal', 'ws-1', 'comments'],
    ])
  })

  it("skips the echo of a write that is still in flight, but never another user's event", async () => {
    const echo = { type: 'planning.changed', workspaceId: 'ws-slow', scope: 'comments', actorId: 'user-1' }
    let finish: () => void = () => {}
    const write = trackLocalPlanningWrite(
      'ws-slow',
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    const later = Date.now() + 10_000
    expect(shouldSkipRealtimeEvent(echo, 'user-1', later)).toBe(true)
    expect(shouldSkipRealtimeEvent({ ...echo, actorId: 'user-2' }, 'user-1', later)).toBe(false)
    finish()
    await write
    expect(shouldSkipRealtimeEvent(echo, 'user-1', later)).toBe(false)
  })

  it('invalidates snapshot, history, and notifications for workspace and notification events', () => {
    const keys = queryKeysForRealtimeEvent({ type: 'workspace.updated', workspaceId: 'ws-1' })
    expect(keys).toContainEqual(['portal', 'ws-1', 'snapshot'])
    expect(keys).toContainEqual(['portal', 'ws-1', 'history'])
    expect(queryKeysForRealtimeEvent({ type: 'notification.created' })).toEqual([['portal', 'notifications']])
  })
})

describe('extractMentionHandle', () => {
  it('extracts the local part before @ from an email', () => {
    expect(extractMentionHandle('alex.pm@example.com')).toBe('alex.pm')
    expect(extractMentionHandle('plainhandle')).toBe('plainhandle')
  })
})

describe('notification payload', () => {
  it('reads the notification a notification.created event carries, and ignores a broken one', () => {
    const event = parseRealtimeEvent(
      JSON.stringify({
        type: 'notification.created',
        notification: {
          id: 'n1',
          kind: 'issue_updated',
          link: '/w/ws/projects',
          data: { key: 'AD-12' },
          readAt: null,
          createdAt: '2026-11-30T10:00:00Z',
        },
      }),
    )
    expect(event?.notification).toMatchObject({ id: 'n1', kind: 'issue_updated', link: '/w/ws/projects', data: { key: 'AD-12' } })
    expect(parseRealtimeEvent(JSON.stringify({ type: 'notification.created', notification: { kind: 'x' } }))?.notification).toBeUndefined()
    expect(parseRealtimeEvent(JSON.stringify({ type: 'planning.changed' }))?.notification).toBeUndefined()
  })
})
