import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type CanvasSelection, selectedIds } from '@/components/ui/design-canvas'
import type { ProjectComment } from '../model/comment'
import { type StitchkitApi, stitchkitBase } from '../stitchkit.api'
import { type DocState, fromDocument, initialDoc, needsResync, reduceDoc, type ServerMsg } from '../stitchkit.doc'
import { retryUnlessUnavailable, stitchkitKeys } from '../stitchkit.queries'

export type StreamStatus = 'connecting' | 'open' | 'closed'

export interface AiBuildActivity {
  id: number
  screenId: string
  nodeIds: string[]
}

const RETRY_MIN_MS = 500
const RETRY_MAX_MS = 10_000
const LOG_SIZE = 200
const SELECTION_DEBOUNCE_MS = 250

// The live project document. One request brings everything (project, pages, every screen with its nodes, comments) and
// sits in the query cache, so reopening the tab shows it at once while it is read again in the background. The event
// stream then carries only changes, applied to that cache. The editor never edits the document itself. A change that
// does not line up with what the client has asks for the whole screen instead.
export function useStitchkitDoc(workspaceId: string, projectId: string, api: StitchkitApi, onReady: () => void) {
  const client = useQueryClient()
  // A stable key: the stream effect depends on it, and a new array every render would reconnect the stream each time.
  const key = useMemo(() => stitchkitKeys.doc(workspaceId, projectId), [workspaceId, projectId])
  const [status, setStatus] = useState<StreamStatus>('connecting')
  const [aiActivity, setAiActivity] = useState<AiBuildActivity | null>(null)
  const readyRef = useRef(onReady)
  readyRef.current = onReady
  const activityId = useRef(0)
  // Changes that arrive while a document request is on its way are applied on top of it when it lands.
  const log = useRef<{ n: number; msg: ServerMsg }[]>([])
  const counter = useRef(0)

  const query = useQuery({
    queryKey: key,
    queryFn: async (): Promise<DocState> => {
      const mark = counter.current
      const doc = fromDocument(await api.document(projectId))
      return log.current.filter((entry) => entry.n > mark).reduce((state, entry) => reduceDoc(state, entry.msg), doc)
    },
    retry: retryUnlessUnavailable,
    refetchOnWindowFocus: false,
    structuralSharing: false,
  })

  useEffect(() => {
    let closed = false
    let retry = RETRY_MIN_MS
    let timer: ReturnType<typeof setTimeout> | undefined
    let source: EventSource | null = null
    let opened = false
    log.current = []

    const current = () => client.getQueryData<DocState>(key)
    const apply = (msg: ServerMsg) => {
      const previous = current()
      if (!previous) return
      const next = reduceDoc(previous, msg)
      if (next === previous) return
      client.setQueryData(key, next)
      if ((msg.type === 'screen' || msg.type === 'screen_patch') && msg.source === 'mcp') {
        const screenId = msg.type === 'screen' ? msg.doc.screen.id : msg.screen.id
        let nodeIds: string[]
        if (msg.type === 'screen_patch') nodeIds = [...msg.upsert.map((n) => n.id), ...msg.reposition.map((n) => n.id)]
        else {
          const before = new Map((previous.screens[screenId]?.nodes ?? []).map((n) => [n.id, n.rev]))
          nodeIds = msg.doc.nodes.filter((n) => before.get(n.id) !== n.rev).map((n) => n.id)
        }
        if (nodeIds.length) setAiActivity({ id: ++activityId.current, screenId, nodeIds })
      }
    }

    const onMessage = (event: MessageEvent<string>) => {
      let msg: ServerMsg
      try {
        msg = JSON.parse(event.data)
      } catch {
        return
      }
      if (msg.type === 'ready') {
        readyRef.current()
        return
      }
      if (msg.type === 'resync') {
        void client.invalidateQueries({ queryKey: key })
        return
      }
      log.current = [...log.current.slice(-(LOG_SIZE - 1)), { n: ++counter.current, msg }]
      const state = current()
      const missing = state ? needsResync(state, msg as never) : null
      if (missing) {
        api.loadScreen(missing).then(
          (doc) => apply({ type: 'screen', doc }),
          () => undefined,
        )
        return
      }
      apply(msg)
    }

    const connect = () => {
      setStatus('connecting')
      source = new EventSource(`${stitchkitBase(workspaceId)}/projects/${encodeURIComponent(projectId)}/events`)
      source.onopen = () => {
        retry = RETRY_MIN_MS
        setStatus('open')
        // After a dropped stream, changes may have been missed: read the document again.
        if (opened) void client.invalidateQueries({ queryKey: key })
        opened = true
      }
      source.onmessage = onMessage
      source.onerror = () => {
        // EventSource retries a dropped stream by itself; a refused one (403, 502) is closed, so retry with backoff.
        if (closed || source?.readyState !== EventSource.CLOSED) return
        setStatus('closed')
        timer = setTimeout(connect, retry)
        retry = Math.min(retry * 2, RETRY_MAX_MS)
      }
    }
    connect()
    return () => {
      closed = true
      clearTimeout(timer)
      source?.close()
    }
  }, [workspaceId, projectId, api, client, key])

  // The agent reads the selection with get_selection; a burst of clicks sends only the last one.
  const selectionTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const sendSelection = useCallback(
    (next: CanvasSelection) => {
      clearTimeout(selectionTimer.current)
      selectionTimer.current = setTimeout(() => {
        void api.setSelection(projectId, next.screenId, selectedIds(next)).catch(() => undefined)
      }, SELECTION_DEBOUNCE_MS)
    },
    [api, projectId],
  )
  useEffect(() => () => clearTimeout(selectionTimer.current), [])

  // A comment the user just sent is shown from the answer to that request; the stream sends the same comment again.
  const upsertComment = useCallback(
    (comment: ProjectComment) => {
      const previous = client.getQueryData<DocState>(key)
      if (previous) client.setQueryData(key, reduceDoc(previous, { type: 'comment', comment }))
    },
    [client, key],
  )

  const state = useMemo<DocState>(
    () =>
      query.data ??
      (query.error ? { ...initialDoc, error: query.error instanceof Error ? query.error.message : String(query.error) } : initialDoc),
    [query.data, query.error],
  )
  return { state, status, aiActivity, upsertComment, sendSelection }
}
