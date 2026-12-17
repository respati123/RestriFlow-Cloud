import { cn } from 'cn'
import { Minus, Plus } from 'lucide-react'
import { type PointerEvent as ReactPointerEvent, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'

// An infinite canvas of design frames. Each frame is a sandboxed iframe (`/stitchkit-frame.html`, no
// allow-same-origin) that draws a screen from a tree sent over postMessage, so a design can never reach the
// portal's cookies, storage, or DOM. The canvas only draws and reports interactions; the caller saves them.

export interface Camera {
  x: number
  y: number
  zoom: number
}

export interface CanvasSelection {
  screenId: string | null
  nodeId: string | null
  more?: string[]
}

export const NO_SELECTION: CanvasSelection = { screenId: null, nodeId: null }

export function selectedIds(sel: CanvasSelection): string[] {
  return sel.nodeId ? [sel.nodeId, ...(sel.more ?? [])] : []
}

// Shift-click adds or removes one node. A selection stays inside one screen.
export function toggleSelection(sel: CanvasSelection, screenId: string, nodeId: string): CanvasSelection {
  if (sel.screenId !== screenId) return { screenId, nodeId }
  const ids = selectedIds(sel)
  const next = ids.includes(nodeId) ? ids.filter((i) => i !== nodeId) : [...ids, nodeId]
  return { screenId, nodeId: next[0] ?? null, more: next.slice(1) }
}

// All variants of one component master, drawn view-only in one iframe. Clicking it selects the master.
export interface VariantStrip {
  masterId: string
  variants: string[]
  cellWidth: number
  gap: number
}

export interface DesignFrame {
  id: string
  name: string
  kind: 'screen' | 'component'
  x: number
  y: number
  width: number
  height: number
  // Changes whenever the payload changes; the frame is drawn again only then.
  renderKey: string
  // The "render" message: the resolved tree and how to draw it. Built only when the frame is drawn.
  render: () => Record<string, unknown>
  editable: boolean
  preview?: VariantStrip
  labelWidth?: number
  detail?: string
}

export interface CommentPin {
  id: string
  count: number
}

export type DropZone = 'before' | 'inside' | 'after'

export interface FlowItem {
  target: string
  kind: 'link' | 'submit'
  id?: string | null
  x: number
  y: number
  w: number
  h: number
}

type FrameMsg =
  | { type: 'ready' }
  | { type: 'size'; height: number }
  | { type: 'click'; id: string | null; shift?: boolean }
  | { type: 'hover'; id: string | null }
  | { type: 'edit_text'; id: string; text: string; expectedRev?: number }
  | { type: 'move'; id: string; targetId: string; zone: DropZone; expectedRev?: number }
  | { type: 'resize'; id: string; width?: number; height?: number; expectedRev?: number }
  | { type: 'contextmenu'; id: string | null; x: number; y: number }
  | { type: 'wheel'; deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean; clientX: number; clientY: number }
  | { type: 'key'; key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }
  | { type: 'flows'; items: FlowItem[] }
  | { type: 'openMaster'; id: string }
  | { type: 'pin_click'; id: string }

export interface CanvasKey {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
}

const MIN_ZOOM = 0.1
const MAX_ZOOM = 4
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z))
const FRAME_LABEL = 28
const LABEL_PX = 30
const MOUNT_MARGIN = 600
const FLOW_COLOR = { link: 'var(--primary)', submit: 'var(--success)' } as const
const NO_PINS: Record<string, CommentPin[]> = {}

export function frameHeight(frame: Pick<DesignFrame, 'id' | 'height'>, contentHeights: Record<string, number>): number {
  return Math.max(frame.height, contentHeights[frame.id] ?? 0)
}

type Pt = { x: number; y: number }
export type Rect = { x: number; y: number; w: number; h: number }
type Side = 'left' | 'right' | 'top' | 'bottom'
const SIDES: Side[] = ['right', 'left', 'bottom', 'top']

export interface FlowArrow {
  key: string
  kind: FlowItem['kind']
  // "line" goes forward to the target screen; "badge" is a way back, shown as a chip on the element.
  variant: 'line' | 'badge'
  source: string
  target: string
  targetName: string
  nodeIds: string[]
  d: string
  origin: Rect
  extraOrigins: Rect[]
  start: Pt
  align?: 'left' | 'right'
}

function hits(a: Pt, b: Pt, rects: Rect[], pad = 8): number {
  let n = 0
  const x1 = Math.min(a.x, b.x)
  const x2 = Math.max(a.x, b.x)
  const y1 = Math.min(a.y, b.y)
  const y2 = Math.max(a.y, b.y)
  for (const r of rects) if (x2 > r.x - pad && x1 < r.x + r.w + pad && y2 > r.y - pad && y1 < r.y + r.h + pad) n++
  return n
}

function simplify(points: Pt[]): Pt[] {
  const out: Pt[] = []
  for (const p of points) {
    const last = out.at(-1)
    if (last && last.x === p.x && last.y === p.y) continue
    const prev = out.at(-2)
    if (prev && last && ((prev.x === last.x && last.x === p.x) || (prev.y === last.y && last.y === p.y))) out[out.length - 1] = p
    else out.push(p)
  }
  return out
}

export function roundedPath(points: Pt[], radius = 12): string {
  const pts = simplify(points)
  const first = pts[0]
  const end = pts.at(-1)
  if (!first || !end) return ''
  let d = `M ${first.x},${first.y}`
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i - 1] as Pt
    const c = pts[i] as Pt
    const n = pts[i + 1] as Pt
    const lin = Math.hypot(c.x - p.x, c.y - p.y)
    const lout = Math.hypot(n.x - c.x, n.y - c.y)
    const r = Math.min(radius, lin / 2, lout / 2)
    const a = { x: c.x - ((c.x - p.x) / lin) * r, y: c.y - ((c.y - p.y) / lin) * r }
    const b = { x: c.x + ((n.x - c.x) / lout) * r, y: c.y + ((n.y - c.y) / lout) * r }
    d += ` L ${a.x},${a.y} Q ${c.x},${c.y} ${b.x},${b.y}`
  }
  return `${d} L ${end.x},${end.y}`
}

// Prototype arrows: from an element with a link (or a submit with a success screen) to the edge of the target
// screen, routed at right angles through the gaps or around every frame. The route that crosses no other screen,
// is shortest, and turns least wins. Targets are screens, never components or the source itself.
export function flowArrows(
  frames: DesignFrame[],
  flowRects: Record<string, FlowItem[]>,
  contentHeights: Record<string, number>,
  drag: { screenId: string; x: number; y: number } | null = null,
  labelHeight = FRAME_LABEL,
): FlowArrow[] {
  const targets = new Map(frames.filter((f) => f.kind === 'screen' && !f.preview).map((f) => [f.id, f]))
  const pos = (f: DesignFrame) => (drag?.screenId === f.id ? { x: drag.x, y: drag.y } : { x: f.x, y: f.y })
  const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
  const rects = new Map<string, Rect>(frames.map((f) => [f.id, { ...pos(f), w: f.width, h: frameHeight(f, contentHeights) }]))
  const blocks = new Map<string, Rect>([...rects].map(([id, r]) => [id, { x: r.x, y: r.y - labelHeight, w: r.w, h: r.h + labelHeight }]))
  const all = [...blocks.values()]
  const bounds = all.length
    ? {
        minX: Math.min(...all.map((r) => r.x)),
        minY: Math.min(...all.map((r) => r.y)),
        maxX: Math.max(...all.map((r) => r.x + r.w)),
        maxY: Math.max(...all.map((r) => r.y + r.h)),
      }
    : { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  const out: FlowArrow[] = []
  let index = 0
  for (const src of frames) {
    const items = flowRects[src.id]
    const s = rects.get(src.id)
    const sBlock = blocks.get(src.id)
    if (!items?.length || src.kind !== 'screen' || !s || !sBlock) continue
    const groups = new Map<string, FlowItem[]>()
    for (const it of items) {
      if (!targets.has(it.target) || it.target === src.id) continue
      const k = `${it.target}|${it.kind}`
      groups.set(k, [...(groups.get(k) ?? []), it])
    }
    for (const [groupKey, group] of groups) {
      const it = group[0]
      const dst = it && targets.get(it.target)
      const t = dst && rects.get(dst.id)
      const tBlock = dst && blocks.get(dst.id)
      if (!it || !dst || !t || !tBlock) continue
      const toRect = (g: FlowItem) => ({ x: s.x + g.x, y: s.y + g.y, w: g.w, h: g.h })
      const common = { kind: it.kind, source: src.id, target: dst.id, targetName: dst.name }
      const back = t.y + t.h <= s.y || (t.y < s.y + s.h && t.x + t.w <= s.x)
      if (back) {
        group.forEach((g, j) => {
          const r = toRect(g)
          const align = r.x + r.w / 2 < s.x + s.w / 2 ? 'left' : 'right'
          out.push({
            ...common,
            key: `${src.id}:${groupKey}:${j}`,
            variant: 'badge',
            nodeIds: g.id ? [g.id] : [],
            d: '',
            origin: r,
            extraOrigins: [],
            start: { x: align === 'left' ? r.x : r.x + r.w, y: r.y },
            align,
          })
        })
        continue
      }
      const o = toRect(it)
      const gap = 20 + (index % 5) * 8
      const lane = 48 + (index % 6) * 12
      index++
      const lanes = { top: bounds.minY - lane, bottom: bounds.maxY + lane, left: bounds.minX - lane, right: bounds.maxX + lane }
      const exitPoint = (side: Side): Pt =>
        side === 'right'
          ? { x: o.x + o.w, y: o.y + o.h / 2 }
          : side === 'left'
            ? { x: o.x, y: o.y + o.h / 2 }
            : side === 'bottom'
              ? { x: o.x + o.w / 2, y: o.y + o.h }
              : { x: o.x + o.w / 2, y: o.y }
      const outside = (r: Rect, side: Side, p: Pt): Pt =>
        side === 'right'
          ? { x: r.x + r.w + gap, y: p.y }
          : side === 'left'
            ? { x: r.x - gap, y: p.y }
            : side === 'bottom'
              ? { x: p.x, y: r.y + r.h + gap }
              : { x: p.x, y: r.y - labelHeight - gap }
      const entryPoint = (side: Side, near: Pt): Pt =>
        side === 'left'
          ? { x: t.x, y: clamp(near.y, t.y + 24, t.y + t.h - 24) }
          : side === 'right'
            ? { x: t.x + t.w, y: clamp(near.y, t.y + 24, t.y + t.h - 24) }
            : side === 'top'
              ? { x: clamp(near.x, t.x + 24, t.x + t.w - 24), y: t.y }
              : { x: clamp(near.x, t.x + 24, t.x + t.w - 24), y: t.y + t.h }
      const obstacles = [...blocks.entries()].filter(([id]) => id !== src.id && id !== dst.id).map(([, r]) => r)
      let best: { points: Pt[]; score: number } | null = null
      for (const exit of SIDES) {
        const p0 = exitPoint(exit)
        const p1 = outside(s, exit, p0)
        for (const entry of SIDES) {
          const q0 = entryPoint(entry, p1)
          const q1 = outside(t, entry, q0)
          const middles: Pt[][] = [
            [{ x: q1.x, y: p1.y }],
            [{ x: p1.x, y: q1.y }],
            [
              { x: p1.x, y: lanes.top },
              { x: q1.x, y: lanes.top },
            ],
            [
              { x: p1.x, y: lanes.bottom },
              { x: q1.x, y: lanes.bottom },
            ],
            [
              { x: lanes.left, y: p1.y },
              { x: lanes.left, y: q1.y },
            ],
            [
              { x: lanes.right, y: p1.y },
              { x: lanes.right, y: q1.y },
            ],
          ]
          for (const mid of middles) {
            const points = simplify([p0, p1, ...mid, q1, q0])
            let crossings = 0
            let length = 0
            for (let k = 1; k < points.length; k++) {
              const a = points[k - 1] as Pt
              const b = points[k] as Pt
              length += Math.abs(b.x - a.x) + Math.abs(b.y - a.y)
              const first = k === 1
              const last = k === points.length - 1
              if (first || last) {
                crossings += hits(a, b, obstacles, 0)
                if (first && !last) crossings += hits(a, b, [tBlock], 0)
                if (last && !first) crossings += hits(a, b, [sBlock], 0)
                continue
              }
              crossings += hits(a, b, obstacles) + hits(a, b, [sBlock, tBlock], 4)
            }
            const insideSource = Math.max(0, Math.abs(p1.x - p0.x) + Math.abs(p1.y - p0.y) - gap)
            const score = crossings * 100_000 + length + insideSource * 2 + (points.length - 2) * 40
            if (!best || score < best.score) best = { points, score }
          }
        }
      }
      const start = best?.points[0]
      if (!best || !start) continue
      out.push({
        ...common,
        key: `${src.id}:${groupKey}`,
        variant: 'line',
        nodeIds: group.flatMap((g) => (g.id ? [g.id] : [])),
        d: roundedPath(best.points),
        origin: o,
        extraOrigins: group.slice(1).map(toRect),
        start,
      })
    }
  }
  return out
}

// The arrows to stress: those of the selected node, or all that leave or reach the selected screen.
export function focusedFlows(flows: FlowArrow[], selection: CanvasSelection): Set<string> | null {
  if (!selection.screenId) return null
  const ids = selectedIds(selection)
  const byNode = flows.filter((f) => f.source === selection.screenId && f.nodeIds.some((id) => ids.includes(id)))
  const picked = byNode.length ? byNode : flows.filter((f) => f.source === selection.screenId || f.target === selection.screenId)
  return new Set(picked.map((f) => f.key))
}

// The camera that shows every frame (and any extra area, such as the component catalog) in the viewport.
export function fitCamera(
  frames: Pick<DesignFrame, 'id' | 'x' | 'y' | 'width' | 'height'>[],
  contentHeights: Record<string, number>,
  viewport: { width: number; height: number },
  extra: Rect[] = [],
): Camera {
  if (!frames.length && !extra.length) return { x: 80, y: 80, zoom: 1 }
  let minX = Number.POSITIVE_INFINITY
  let minY = Number.POSITIVE_INFINITY
  let maxX = Number.NEGATIVE_INFINITY
  let maxY = Number.NEGATIVE_INFINITY
  for (const r of extra) {
    minX = Math.min(minX, r.x)
    minY = Math.min(minY, r.y)
    maxX = Math.max(maxX, r.x + r.w)
    maxY = Math.max(maxY, r.y + r.h)
  }
  for (const f of frames) {
    minX = Math.min(minX, f.x)
    minY = Math.min(minY, f.y - 30)
    maxX = Math.max(maxX, f.x + f.width)
    maxY = Math.max(maxY, f.y + frameHeight(f, contentHeights))
  }
  const pad = 80
  const zoom = clampZoom(Math.min((viewport.width - pad * 2) / (maxX - minX), (viewport.height - pad * 2) / (maxY - minY), 1))
  return { zoom, x: (viewport.width - (maxX - minX) * zoom) / 2 - minX * zoom, y: pad - minY * zoom }
}

export interface DesignCanvasLabels {
  zoomIn: string
  zoomOut: string
  resetZoom: string
  aiBuilding: string
  canvas: string
}

export function DesignCanvas({
  frames,
  css,
  camera,
  setCamera,
  selection,
  hover,
  pins = NO_PINS,
  showFlows = true,
  contentHeights,
  setContentHeight,
  aiActivity = null,
  renderNonce = 0,
  fitRequest = null,
  sections = [],
  labels,
  onSelect,
  onHover,
  onKey,
  onEditText,
  onMoveNode,
  onResizeNode,
  onMoveScreen,
  onContextMenu,
  onOpenMaster,
  onPinClick,
  handMode,
}: {
  frames: DesignFrame[]
  // Hand tool: a drag anywhere pans, and frames take no pointer input.
  handMode?: boolean
  // Compiled Tailwind CSS for every frame; frames wait for it before drawing.
  css: string | null
  camera: Camera
  setCamera: (fn: (c: Camera) => Camera) => void
  selection: CanvasSelection
  hover: CanvasSelection
  pins?: Record<string, CommentPin[]>
  showFlows?: boolean
  contentHeights: Record<string, number>
  setContentHeight: (screenId: string, height: number) => void
  aiActivity?: { id: number; screenId: string; nodeIds: string[] } | null
  // Goes up when the server refused an interaction, so every frame is drawn again from the server's data.
  renderNonce?: number
  // A new id fits the camera to the frames named (null: every frame, plus `extraBounds`).
  fitRequest?: { id: number; frameIds: string[] | null; extraBounds?: Rect[] } | null
  // Titles placed on the canvas, such as the sections of the component catalog.
  sections?: { key: string; x: number; y: number; title: string; detail?: string }[]
  labels: DesignCanvasLabels
  onSelect: (s: CanvasSelection) => void
  onHover: (s: CanvasSelection) => void
  onKey: (e: CanvasKey) => void
  onEditText: (screenId: string, nodeId: string, text: string, expectedRev?: number) => void
  onMoveNode: (screenId: string, nodeId: string, targetId: string, zone: DropZone, expectedRev?: number) => void
  onResizeNode: (screenId: string, nodeId: string, size: { width?: number; height?: number }, expectedRev?: number) => void
  onMoveScreen: (screenId: string, to: { x: number; y: number }) => Promise<unknown>
  onContextMenu: (t: { screenId: string | null; nodeId: string | null; x: number; y: number }) => void
  onOpenMaster?: (screenId: string, nodeId: string) => void
  onPinClick?: (screenId: string, nodeId: string) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const iframes = useRef(new Map<string, HTMLIFrameElement>())
  const [viewport, setViewport] = useState({ w: 0, h: 0 })
  const mounted = useRef(new Set<string>())
  const [interacting, setInteracting] = useState(false)
  const [drag, setDrag] = useState<{ screenId: string; x: number; y: number } | null>(null)
  const [readyTick, setReadyTick] = useState<Record<string, number>>({})
  const [flowRects, setFlowRects] = useState<Record<string, FlowItem[]>>({})
  const cameraRef = useRef(camera)
  cameraRef.current = camera
  const sentCss = useRef(new Map<string, string>())
  const sentRender = useRef(new Map<string, string>())
  const sentBuild = useRef(new Map<string, number>())
  const byId = useMemo(() => new Map(frames.map((f) => [f.id, f])), [frames])

  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    const measure = () =>
      setViewport((v) => (v.w === el.clientWidth && v.h === el.clientHeight ? v : { w: el.clientWidth, h: el.clientHeight }))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    for (const id of mounted.current) if (!byId.has(id)) mounted.current.delete(id)
  }, [byId])

  const zoomAt = useCallback(
    (cx: number, cy: number, factor: number) =>
      setCamera((c) => {
        const zoom = clampZoom(c.zoom * factor)
        const k = zoom / c.zoom
        return { zoom, x: cx - (cx - c.x) * k, y: cy - (cy - c.y) * k }
      }),
    [setCamera],
  )

  const handleWheel = useCallback(
    (e: { deltaX: number; deltaY: number; deltaMode: number; ctrlKey: boolean }, cx: number, cy: number) => {
      const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1
      if (e.ctrlKey) zoomAt(cx, cy, Math.exp(-e.deltaY * scale * 0.01))
      else setCamera((c) => ({ ...c, x: c.x - e.deltaX * scale, y: c.y - e.deltaY * scale }))
    },
    [setCamera, zoomAt],
  )

  // Non-passive, so the browser's own page zoom can be prevented.
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const on = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      handleWheel(
        { deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, ctrlKey: e.ctrlKey || e.metaKey },
        e.clientX - r.left,
        e.clientY - r.top,
      )
    }
    el.addEventListener('wheel', on, { passive: false })
    return () => el.removeEventListener('wheel', on)
  }, [handleWheel])

  const selectionRef = useRef(selection)
  selectionRef.current = selection
  const handlers = useRef({
    onSelect,
    onHover,
    onKey,
    setContentHeight,
    handleWheel,
    onEditText,
    onMoveNode,
    onResizeNode,
    onContextMenu,
    onOpenMaster,
    onPinClick,
    byId,
  })
  handlers.current = {
    onSelect,
    onHover,
    onKey,
    setContentHeight,
    handleWheel,
    onEditText,
    onMoveNode,
    onResizeNode,
    onContextMenu,
    onOpenMaster,
    onPinClick,
    byId,
  }

  // A sandboxed frame has the origin "null", so a message is matched to its frame by event.source.
  useEffect(() => {
    const on = (e: MessageEvent) => {
      const data = e.data as FrameMsg & { source?: string }
      if (data?.source !== 'sk-frame') return
      let screenId: string | null = null
      for (const [id, f] of iframes.current) if (f.contentWindow === e.source) screenId = id
      if (!screenId) return
      const id = screenId
      const h = handlers.current
      const frame = h.byId.get(id)
      const toScreen = (x: number, y: number) => {
        const fr = iframes.current.get(id)?.getBoundingClientRect()
        const z = cameraRef.current.zoom
        return { x: (fr?.left ?? 0) + x * z, y: (fr?.top ?? 0) + y * z }
      }
      if (data.type === 'pin_click') return h.onPinClick?.(id, data.id)
      if (frame?.preview) {
        if (data.type === 'click') return h.onSelect({ screenId: frame.preview.masterId, nodeId: null })
        if (data.type === 'contextmenu')
          return h.onContextMenu({ screenId: frame.preview.masterId, nodeId: null, ...toScreen(data.x, data.y) })
        if (!['ready', 'size', 'wheel', 'key'].includes(data.type)) return
      }
      switch (data.type) {
        case 'ready':
          sentCss.current.delete(id)
          sentRender.current.delete(id)
          setReadyTick((t) => ({ ...t, [id]: (t[id] ?? 0) + 1 }))
          break
        case 'size':
          h.setContentHeight(id, data.height)
          break
        case 'click':
          if (data.shift && data.id) h.onSelect(toggleSelection(selectionRef.current, id, data.id))
          else h.onSelect({ screenId: id, nodeId: data.id })
          break
        case 'edit_text':
          h.onEditText(id, data.id, data.text, data.expectedRev)
          break
        case 'move':
          h.onMoveNode(id, data.id, data.targetId, data.zone, data.expectedRev)
          break
        case 'contextmenu':
          h.onContextMenu({ screenId: id, nodeId: data.id, ...toScreen(data.x, data.y) })
          break
        case 'resize':
          h.onResizeNode(id, data.id, { width: data.width, height: data.height }, data.expectedRev)
          break
        case 'hover':
          h.onHover({ screenId: id, nodeId: data.id })
          break
        case 'wheel': {
          const fr = iframes.current.get(id)?.getBoundingClientRect()
          const cr = containerRef.current?.getBoundingClientRect()
          const z = cameraRef.current.zoom
          if (fr && cr) h.handleWheel(data, fr.left - cr.left + data.clientX * z, fr.top - cr.top + data.clientY * z)
          break
        }
        case 'key':
          h.onKey(data)
          break
        case 'flows':
          if (Array.isArray(data.items)) setFlowRects((f) => ({ ...f, [id]: data.items }))
          break
        case 'openMaster':
          if (data.id) h.onOpenMaster?.(id, data.id)
          break
      }
    }
    addEventListener('message', on)
    return () => removeEventListener('message', on)
  }, [])

  // CSS goes to a frame before its first tree, so the frame never paints unstyled content.
  useEffect(() => {
    if (css === null) return
    for (const [id, f] of iframes.current) {
      if (!readyTick[id] || !f.contentWindow || sentCss.current.get(id) === css) continue
      f.contentWindow.postMessage({ type: 'css', css }, '*')
      sentCss.current.set(id, css)
    }
  }, [css, readyTick])

  useEffect(() => {
    if (css === null) return
    for (const frame of frames) {
      const f = iframes.current.get(frame.id)
      const tick = readyTick[frame.id]
      if (!f?.contentWindow || !tick) continue
      const activity = aiActivity?.screenId === frame.id ? aiActivity : null
      const build = activity && sentBuild.current.get(frame.id) !== activity.id ? activity : null
      const key = `${tick}:${frame.renderKey}:${renderNonce}:${activity?.id ?? sentBuild.current.get(frame.id) ?? ''}`
      if (sentRender.current.get(frame.id) === key) continue
      sentRender.current.set(frame.id, key)
      f.contentWindow.postMessage(
        {
          type: 'render',
          ...frame.render(),
          mode: frame.editable && !frame.preview ? 'edit' : 'view',
          selectedIds: selectionRef.current.screenId === frame.id ? selectedIds(selectionRef.current) : [],
          aiBuildIds: build?.nodeIds,
          aiBuildLabel: labels.aiBuilding,
        },
        '*',
      )
      if (build) sentBuild.current.set(frame.id, build.id)
    }
  }, [frames, css, readyTick, renderNonce, aiActivity, labels.aiBuilding])

  useEffect(() => {
    for (const [id, f] of iframes.current)
      f.contentWindow?.postMessage({ type: 'select', ids: selection.screenId === id ? selectedIds(selection) : [] }, '*')
  }, [selection])
  // A frame that becomes ready (readyTick) needs the pins again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: readyTick is the trigger, not a value read here
  useEffect(() => {
    for (const [id, f] of iframes.current) f.contentWindow?.postMessage({ type: 'pins', pins: pins[id] ?? [] }, '*')
  }, [pins, readyTick])
  useEffect(() => {
    for (const [id, f] of iframes.current)
      f.contentWindow?.postMessage({ type: 'hover', id: hover.screenId === id ? hover.nodeId : null }, '*')
  }, [hover])

  // The dragged position stays until the server sends the new one.
  const positions = frames.map((f) => `${f.id}:${f.x}:${f.y}`).join('|')
  useLayoutEffect(() => {
    if (!positions) return
    setDrag((d) => {
      if (!d) return d
      const f = byId.get(d.screenId)
      return !f || (f.x === d.x && f.y === d.y) ? null : d
    })
  }, [positions, byId])

  const startPan = (e: ReactPointerEvent) => {
    if (e.button !== 0 && e.button !== 1) return
    const start = { x: e.clientX, y: e.clientY, cam: cameraRef.current }
    let moved = false
    setInteracting(true)
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - start.x
      const dy = ev.clientY - start.y
      if (Math.abs(dx) + Math.abs(dy) > 3) moved = true
      setCamera(() => ({ ...start.cam, x: start.cam.x + dx, y: start.cam.y + dy }))
    }
    const up = () => {
      setInteracting(false)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      if (!moved) onSelect(NO_SELECTION)
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
  }

  const startDragScreen = (e: ReactPointerEvent, frame: DesignFrame) => {
    if (e.button !== 0) return
    e.stopPropagation()
    // Components sit in the page's catalog, laid out automatically, so they do not move.
    if (!frame.editable || frame.kind === 'component') {
      onSelect({ screenId: frame.preview?.masterId ?? frame.id, nodeId: null })
      return
    }
    const start = { x: e.clientX, y: e.clientY, sx: frame.x, sy: frame.y }
    let last = { x: start.sx, y: start.sy }
    let moved = false
    setInteracting(true)
    const move = (ev: PointerEvent) => {
      const z = cameraRef.current.zoom
      last = { x: Math.round(start.sx + (ev.clientX - start.x) / z), y: Math.round(start.sy + (ev.clientY - start.y) / z) }
      if (Math.abs(ev.clientX - start.x) + Math.abs(ev.clientY - start.y) > 3) moved = true
      if (moved) setDrag({ screenId: frame.id, ...last })
    }
    const up = () => {
      setInteracting(false)
      removeEventListener('pointermove', move)
      removeEventListener('pointerup', up)
      if (moved) onMoveScreen(frame.id, last).catch(() => setDrag(null))
      else onSelect({ screenId: frame.id, nodeId: null })
    }
    addEventListener('pointermove', move)
    addEventListener('pointerup', up)
  }

  // Fitting needs the measured viewport, which only the canvas has, so it is done here rather than by the caller.
  const fittedRequest = useRef(0)
  useLayoutEffect(() => {
    if (!fitRequest || fitRequest.id === fittedRequest.current || viewport.w === 0 || frames.length === 0) return
    fittedRequest.current = fitRequest.id
    const chosen = fitRequest.frameIds ? frames.filter((f) => fitRequest.frameIds?.includes(f.id)) : frames
    const extra = fitRequest.frameIds ? [] : (fitRequest.extraBounds ?? [])
    setCamera(() => fitCamera(chosen.length ? chosen : frames, contentHeights, { width: viewport.w, height: viewport.h }, extra))
  }, [fitRequest, viewport, frames, contentHeights, setCamera])

  const center = { x: (viewport.w || 800) / 2, y: (viewport.h || 600) / 2 }
  const flows = showFlows ? flowArrows(frames, flowRects, contentHeights, drag, LABEL_PX / camera.zoom) : []
  const focus = focusedFlows(flows, selection)
  const isFocused = (f: FlowArrow) => !!focus?.has(f.key)
  const flowOpacity = (f: FlowArrow) => (focus ? (isFocused(f) ? 1 : 0.1) : 0.55)
  const lines = flows.filter((f) => f.variant === 'line').sort((a, b) => Number(isFocused(a)) - Number(isFocused(b)))
  const badges = flows.filter((f) => f.variant === 'badge')

  // A frame's iframe is created the first time the frame comes near the viewport, and then kept.
  const shouldMount = (frame: DesignFrame, pos: { x: number; y: number }): boolean => {
    if (mounted.current.has(frame.id)) return true
    if (viewport.w === 0) return false
    const z = camera.zoom
    const x = camera.x + pos.x * z
    const y = camera.y + pos.y * z
    const inView =
      x < viewport.w + MOUNT_MARGIN &&
      x + frame.width * z > -MOUNT_MARGIN &&
      y < viewport.h + MOUNT_MARGIN &&
      y + frameHeight(frame, contentHeights) * z > -MOUNT_MARGIN
    if (inView) mounted.current.add(frame.id)
    return inView
  }

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label={labels.canvas}
      className={cn(
        'relative min-h-0 flex-1 overflow-hidden bg-muted [background-image:radial-gradient(color-mix(in_oklab,var(--muted-foreground)_30%,transparent)_1px,transparent_1px)] [background-size:20px_20px] select-none',
        handMode && 'cursor-grab',
      )}
      onPointerDown={startPan}
      onContextMenu={(e) => {
        e.preventDefault()
        onContextMenu({ screenId: null, nodeId: null, x: e.clientX, y: e.clientY })
      }}
      data-testid="stitchkit-canvas"
    >
      <div
        className={cn('absolute top-0 left-0 origin-top-left', handMode && 'pointer-events-none')}
        style={{ transform: `translate(${camera.x}px, ${camera.y}px) scale(${camera.zoom})` }}
      >
        {sections.map((section) => (
          <div
            key={section.key}
            className="absolute flex items-baseline gap-3 whitespace-nowrap"
            style={{ left: section.x, top: section.y }}
          >
            <span className="text-5xl font-medium text-foreground">{section.title}</span>
            {section.detail && <span className="text-2xl text-muted-foreground">{section.detail}</span>}
          </div>
        ))}
        {frames.map((frame) => {
          const pos = drag?.screenId === frame.id ? drag : frame
          const live = shouldMount(frame, pos)
          const selected = selection.screenId === (frame.preview?.masterId ?? frame.id)
          const isComponent = frame.kind === 'component'
          const height = frameHeight(frame, contentHeights)
          const accent = isComponent ? 'var(--tone-violet)' : 'var(--primary)'
          return (
            <div
              key={frame.id}
              className="absolute"
              style={{ left: pos.x, top: pos.y, width: frame.width }}
              data-testid="stitchkit-frame"
              data-screen-id={frame.id}
            >
              {/* biome-ignore lint/a11y/noStaticElementInteractions: frames are also reachable from the Layers panel, which is keyboard operable */}
              <div
                className={cn(
                  'absolute left-0 flex items-center gap-2 overflow-hidden whitespace-nowrap',
                  isComponent ? 'cursor-pointer text-tone-violet' : 'cursor-grab active:cursor-grabbing',
                  !isComponent && (selected ? 'text-primary' : 'text-muted-foreground'),
                )}
                style={
                  frame.preview
                    ? {
                        top: '100%',
                        width: frame.width,
                        paddingTop: Math.min(6 / camera.zoom, 8),
                        fontSize: Math.min(12 / camera.zoom, 22),
                        gap: 0,
                      }
                    : {
                        bottom: '100%',
                        width: frame.labelWidth ?? frame.width,
                        paddingBottom: isComponent ? Math.min(8 / camera.zoom, 8) : 8 / camera.zoom,
                        fontSize: isComponent ? Math.min(13 / camera.zoom, 24) : 13 / camera.zoom,
                      }
                }
                title={frame.name}
                onPointerDown={(e) => startDragScreen(e, frame)}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  onContextMenu({ screenId: frame.preview?.masterId ?? frame.id, nodeId: null, x: e.clientX, y: e.clientY })
                }}
                data-testid="stitchkit-frame-label"
              >
                {frame.preview ? (
                  frame.preview.variants.map((v) => (
                    <span
                      key={v}
                      className="min-w-0 shrink-0 truncate opacity-70"
                      style={{ width: frame.preview?.cellWidth, marginRight: frame.preview?.gap }}
                    >
                      {v}
                    </span>
                  ))
                ) : (
                  <span className="max-w-full shrink-0 truncate font-medium">{frame.name}</span>
                )}
                {!frame.preview && frame.detail && (isComponent || camera.zoom >= 0.5) && (
                  <span className="min-w-0 truncate opacity-70">{frame.detail}</span>
                )}
              </div>
              <div
                className={cn('relative overflow-hidden', frame.preview ? 'bg-transparent' : 'bg-background')}
                style={
                  frame.preview
                    ? { height }
                    : {
                        height,
                        outline: `${(selected ? 2 : 1) / camera.zoom}px ${isComponent && !selected ? 'dashed' : 'solid'} ${selected ? accent : 'var(--border)'}`,
                      }
                }
                onPointerDown={(e) => e.stopPropagation()}
              >
                {live ? (
                  <iframe
                    ref={(el) => {
                      if (el) iframes.current.set(frame.id, el)
                      else {
                        iframes.current.delete(frame.id)
                        sentRender.current.delete(frame.id)
                        sentCss.current.delete(frame.id)
                      }
                    }}
                    title={frame.name}
                    src="/stitchkit-frame.html"
                    sandbox="allow-scripts"
                    className="block border-0"
                    style={{ width: frame.width, height, pointerEvents: interacting ? 'none' : 'auto' }}
                  />
                ) : (
                  <div className="block bg-background" style={{ width: frame.width, height }} />
                )}
                {frame.preview && (
                  // biome-ignore lint/a11y/noStaticElementInteractions: a view-only preview; the master is selectable from the Layers panel
                  <div
                    className="absolute inset-0 cursor-pointer"
                    onPointerDown={(e) => {
                      if (e.button !== 0) return
                      e.stopPropagation()
                      if (frame.preview) onSelect({ screenId: frame.preview.masterId, nodeId: null })
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      e.stopPropagation()
                      if (frame.preview) onContextMenu({ screenId: frame.preview.masterId, nodeId: null, x: e.clientX, y: e.clientY })
                    }}
                    title={frame.preview.variants.join(' · ')}
                  />
                )}
              </div>
            </div>
          )
        })}
        {flows.length > 0 && (
          <svg
            className="pointer-events-none absolute top-0 left-0 overflow-visible"
            width={1}
            height={1}
            aria-hidden
            data-testid="stitchkit-flows"
          >
            <defs>
              {(['link', 'submit'] as const).map((kind) => (
                <marker
                  key={kind}
                  id={`sk-arrow-${kind}`}
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth={10 / camera.zoom}
                  markerHeight={10 / camera.zoom}
                  markerUnits="userSpaceOnUse"
                  orient="auto"
                >
                  <path d="M0,0 L10,5 L0,10 z" fill={FLOW_COLOR[kind]} />
                </marker>
              ))}
            </defs>
            {badges.map((f) => (
              <rect
                key={f.key}
                x={f.origin.x}
                y={f.origin.y}
                width={f.origin.w}
                height={f.origin.h}
                rx={4 / camera.zoom}
                fill="none"
                stroke={FLOW_COLOR[f.kind]}
                strokeWidth={1 / camera.zoom}
                strokeDasharray={`${3 / camera.zoom} ${3 / camera.zoom}`}
                opacity={flowOpacity(f)}
              />
            ))}
            {lines.map((f) => {
              const focused = isFocused(f)
              return (
                <g key={f.key} data-testid="stitchkit-flow-arrow" data-kind={f.kind} opacity={flowOpacity(f)}>
                  {[f.origin, ...f.extraOrigins].map((o) => (
                    <rect
                      key={`${o.x}:${o.y}`}
                      x={o.x}
                      y={o.y}
                      width={o.w}
                      height={o.h}
                      rx={4 / camera.zoom}
                      fill="none"
                      stroke={FLOW_COLOR[f.kind]}
                      strokeWidth={1.5 / camera.zoom}
                    />
                  ))}
                  <path
                    d={f.d}
                    fill="none"
                    stroke={FLOW_COLOR[f.kind]}
                    strokeWidth={(focused ? 2.5 : 1.5) / camera.zoom}
                    strokeDasharray={f.kind === 'submit' ? `${6 / camera.zoom} ${4 / camera.zoom}` : undefined}
                    markerEnd={`url(#sk-arrow-${f.kind})`}
                  />
                  <circle
                    cx={f.start.x}
                    cy={f.start.y}
                    r={4 / camera.zoom}
                    fill={FLOW_COLOR[f.kind]}
                    stroke="var(--background)"
                    strokeWidth={1.5 / camera.zoom}
                  />
                </g>
              )
            })}
          </svg>
        )}
        {badges.map((f) => (
          <div
            key={f.key}
            className="pointer-events-none absolute flex items-center gap-1 rounded-full font-medium whitespace-nowrap text-primary-foreground"
            style={{
              left: f.start.x,
              top: f.start.y,
              transform: f.align === 'left' ? 'translate(0, -60%)' : 'translate(-100%, -60%)',
              background: FLOW_COLOR[f.kind],
              opacity: flowOpacity(f) === 0.55 ? 0.85 : flowOpacity(f),
              fontSize: 11 / camera.zoom,
              lineHeight: 1,
              padding: `${3 / camera.zoom}px ${(camera.zoom >= 0.45 ? 7 : 4) / camera.zoom}px`,
              maxWidth: 180 / camera.zoom,
            }}
            title={f.targetName}
          >
            <span aria-hidden>↩</span>
            {camera.zoom >= 0.45 && <span className="truncate">{f.targetName}</span>}
          </div>
        ))}
      </div>

      <div
        className="absolute right-3 bottom-3 flex items-center gap-1 rounded-md border border-border bg-popover p-1"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => zoomAt(center.x, center.y, 1 / 1.2)}
          aria-label={labels.zoomOut}
        >
          <Minus />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-14 tabular-nums"
          onClick={() => setCamera((c) => ({ ...c, zoom: 1 }))}
          aria-label={labels.resetZoom}
          data-testid="stitchkit-zoom"
        >
          {Math.round(camera.zoom * 100)}%
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" onClick={() => zoomAt(center.x, center.y, 1.2)} aria-label={labels.zoomIn}>
          <Plus />
        </Button>
      </div>
    </div>
  )
}
