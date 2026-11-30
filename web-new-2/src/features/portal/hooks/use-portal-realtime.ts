import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ApiError } from '@/lib/api'
import type { AppNotification } from '../models/portal.model'
import { portalService } from '../services/portal.service'
import {
  parseRealtimeEvent,
  queryKeysForRealtimeEvent,
  shouldSkipRealtimeEvent,
} from '../utils/realtime-events.utils'

const MIN_RECONNECT_MS = 1000
const MAX_RECONNECT_MS = 30000

export function usePortalRealtime(
  authenticated: boolean,
  currentUserId?: string,
  onNotification?: (notification: AppNotification) => void,
) {
  const client = useQueryClient()
  const [connected, setConnected] = useState(false)
  // The latest handler, read when a message arrives, so a new callback each render does not reopen the socket.
  const onNotificationRef = useRef(onNotification)
  onNotificationRef.current = onNotification

  useEffect(() => {
    if (!authenticated || typeof window === 'undefined' || typeof WebSocket === 'undefined') {
      setConnected(false)
      return
    }

    let cancelled = false
    let socket: WebSocket | null = null
    let timer: number | null = null
    let backoff = MIN_RECONNECT_MS

    const scheduleReconnect = () => {
      if (cancelled) return
      const delay = backoff
      backoff = Math.min(backoff * 2, MAX_RECONNECT_MS)
      timer = window.setTimeout(() => {
        void connect()
      }, delay)
    }

    const connect = async () => {
      if (cancelled) return
      try {
        const ticket = await portalService.syncEventsTicket()
        if (cancelled) return
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
        const url = `${protocol}//${window.location.host}/api/sync/events?ticket=${encodeURIComponent(ticket)}`
        const ws = new WebSocket(url)
        socket = ws

        ws.onopen = () => {
          if (cancelled) {
            ws.close()
            return
          }
          backoff = MIN_RECONNECT_MS
          setConnected(true)
        }

        ws.onmessage = message => {
          if (cancelled || typeof message.data !== 'string') return
          const event = parseRealtimeEvent(message.data)
          if (!event || shouldSkipRealtimeEvent(event, currentUserId)) return
          for (const queryKey of queryKeysForRealtimeEvent(event)) {
            void client.invalidateQueries({ queryKey })
          }
          if (event.notification) onNotificationRef.current?.(event.notification)
        }

        ws.onclose = () => {
          if (socket === ws) socket = null
          setConnected(false)
          scheduleReconnect()
        }

        ws.onerror = () => {
          ws.close()
        }
      } catch (error) {
        setConnected(false)
        if (error instanceof ApiError && error.status === 401) return
        scheduleReconnect()
      }
    }

    void connect()

    return () => {
      cancelled = true
      setConnected(false)
      if (timer !== null) window.clearTimeout(timer)
      if (socket) {
        socket.onclose = null
        socket.close()
      }
    }
  }, [authenticated, client, currentUserId])

  return { connected }
}
