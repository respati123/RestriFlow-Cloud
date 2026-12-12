import { cn } from 'cn'
import { Maximize2, Minus, Plus } from 'lucide-react'
import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'

export interface CanvasNode {
  id: string
  x: number
  y: number
  width: number
  height: number
}

// The path is already routed by the caller, so the canvas only draws it. `markers` is a second path drawn with the same
// stroke, such as the line ends of a relation. Edges are drawn under the nodes.
export interface CanvasEdge {
  id: string
  d: string
  markers?: string
  selected?: boolean
}

// Pointer events that start inside a floating panel stay in it. A popover opened from a panel renders elsewhere in the DOM,
// but its events still bubble here through React, and the canvas would take the press and clear the selection.
const PANEL_POINTER_EVENTS = {
  onPointerDown: (event: PointerEvent<HTMLElement>) => event.stopPropagation(),
  onPointerMove: (event: PointerEvent<HTMLElement>) => event.stopPropagation(),
  onPointerUp: (event: PointerEvent<HTMLElement>) => event.stopPropagation(),
}

// A panel that sits beside a node. It takes the first side that is on screen and covers no other node, and it scrolls
// inside its own height. The panel is part of the canvas, so it moves and zooms with the nodes.
export interface CanvasAnchor {
  nodeId: string
  width: number
  height: number
  content: ReactNode
}

const GRID = 16
const MIN_ZOOM = 0.15
const MAX_ZOOM = 2
const ZOOM_STEP = 1.2
const WHEEL_ZOOM = 0.0015
const CLICK_SLOP = 3
const INTERACTIVE = 'button, input, select, textarea, a, label, [data-no-drag]'
const FIT_PADDING = 48
// Width kept clear on the left for a top-left panel, so the first frame does not hide the nodes under it.
const CORNER_INSET = 240
const ANCHOR_GAP = 16
// A revealed node is shown at least this large, so a diagram zoomed far out does not leave it a speck.
const REVEAL_ZOOM = 0.8
const GLIDE_MS = 240

// Zoom buttons are large enough to hit easily on a canvas with many nodes.
const ZOOM_BUTTON = 'size-11 [&_svg]:size-5'

const snap = (value: number) => Math.round(value / GRID) * GRID
const clampZoom = (value: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value))

type View = { x: number; y: number; zoom: number }
type Gesture =
  | { kind: 'node'; id: string; startX: number; startY: number; originX: number; originY: number; dx: number; dy: number }
  | { kind: 'pan'; startX: number; startY: number; originX: number; originY: number }

// Where a panel goes beside a node, in canvas units. `view` maps canvas units to screen pixels and `screen` is the canvas size
// in pixels. If no side is free, the panel keeps its first side and is pulled back onto the screen.
export function placeBesideNode(
  anchor: CanvasNode,
  nodes: CanvasNode[],
  view: View,
  screen: { width: number; height: number },
  panel: { width: number; height: number },
): { x: number; y: number } {
  const others = nodes.filter((node) => node.id !== anchor.id)
  const sides = [
    { x: anchor.x + anchor.width + ANCHOR_GAP, y: anchor.y },
    { x: anchor.x - panel.width - ANCHOR_GAP, y: anchor.y },
    { x: anchor.x, y: anchor.y + anchor.height + ANCHOR_GAP },
    { x: anchor.x, y: anchor.y - panel.height - ANCHOR_GAP },
  ]
  const fits = (side: { x: number; y: number }) => {
    const left = view.x + side.x * view.zoom
    const top = view.y + side.y * view.zoom
    if (left < 0 || top < 0 || left + panel.width * view.zoom > screen.width || top + panel.height * view.zoom > screen.height) return false
    return !others.some(
      (node) =>
        side.x < node.x + node.width && side.x + panel.width > node.x && side.y < node.y + node.height && side.y + panel.height > node.y,
    )
  }
  const free = sides.find(fits)
  if (free) return free
  const clamp = (value: number, max: number) => Math.max(8, Math.min(value, max))
  const left = clamp(view.x + sides[0].x * view.zoom, screen.width - panel.width * view.zoom - 8)
  const top = clamp(view.y + sides[0].y * view.zoom, screen.height - panel.height * view.zoom - 8)
  return { x: (left - view.x) / view.zoom, y: (top - view.y) / view.zoom }
}

// A pannable, zoomable surface for nodes you can drag and the edges between them. The caller draws each node and routes
// each edge, so the canvas knows nothing about any one diagram. Drag a node to move it (it snaps to a 16px grid on release).
// A click without movement selects a node, and a click on the empty surface clears the selection. Scroll the wheel to zoom
// around the pointer, or use the buttons. Nodes are plain elements, so the caller's own list is the keyboard path to every node.
export function NodeCanvas<N extends CanvasNode>({
  nodes,
  edges,
  renderNode,
  selectedId = null,
  focusIds = null,
  onSelectNode,
  onDragNode,
  onMoveNode,
  fitKey = 0,
  reveal = null,
  anchor,
  topLeft,
  topRight,
  label,
  className,
  testId,
}: {
  nodes: N[]
  edges: CanvasEdge[]
  renderNode: (node: N, selected: boolean) => ReactNode
  selectedId?: string | null
  // When set, nodes outside it are faded, so the caller can focus on a selection and what it connects to.
  focusIds?: ReadonlySet<string> | null
  onSelectNode?: (id: string | null) => void
  onDragNode?: (id: string, x: number, y: number) => void
  onMoveNode?: (id: string, x: number, y: number) => void
  fitKey?: number
  // Centers the node in the visible area. Bump `seq` to reveal the same node again.
  reveal?: { id: string; seq: number } | null
  anchor?: CanvasAnchor
  // Floating panels in the corners. They stay where they are while the canvas pans and zooms.
  topLeft?: ReactNode
  topRight?: ReactNode
  label: string
  className?: string
  testId?: string
}) {
  const [view, setView] = useState<View>({ x: FIT_PADDING, y: FIT_PADDING, zoom: 1 })
  const [gesture, setGesture] = useState<Gesture | null>(null)
  const [screen, setScreen] = useState({ width: 0, height: 0 })
  // The view glides only while it jumps to a revealed node; panning and zooming follow the pointer directly.
  const [gliding, setGliding] = useState(false)
  const surface = useRef<HTMLDivElement>(null)

  // Zooms by `factor` around a point in surface pixels, so the content under the pointer stays under it.
  function zoomAt(pointX: number, pointY: number, factor: number) {
    setView((current) => {
      const zoom = clampZoom(current.zoom * factor)
      const ratio = zoom / current.zoom
      return { zoom, x: pointX - (pointX - current.x) * ratio, y: pointY - (pointY - current.y) * ratio }
    })
  }

  const zoomButton = (factor: number) => zoomAt(screen.width / 2, screen.height / 2, factor)

  // Frames every node in the visible area, at the largest zoom that fits and never above 100%.
  function fitView() {
    const box = surface.current?.getBoundingClientRect()
    if (!box || nodes.length === 0) return
    const left = Math.min(...nodes.map((node) => node.x)) - FIT_PADDING
    const top = Math.min(...nodes.map((node) => node.y)) - FIT_PADDING
    const right = Math.max(...nodes.map((node) => node.x + node.width)) + FIT_PADDING
    const bottom = Math.max(...nodes.map((node) => node.y + node.height)) + FIT_PADDING
    // A panel in the top-left corner keeps its space clear, so the diagram is framed to the right of it.
    const inset = topLeft ? CORNER_INSET : 0
    const width = box.width - inset
    const zoom = clampZoom(Math.min(width / (right - left), box.height / (bottom - top), 1))
    setView({
      zoom,
      x: inset + (width - (right - left) * zoom) / 2 - left * zoom,
      y: (box.height - (bottom - top) * zoom) / 2 - top * zoom,
    })
  }

  // The first frame fits the diagram to the screen, so a phone does not open on an empty corner.
  // biome-ignore lint/correctness/useExhaustiveDependencies: fit once on mount; later changes keep the user's view
  useEffect(() => {
    fitView()
  }, [])

  // The caller bumps fitKey when it moves the nodes as a whole, such as after an automatic layout.
  // biome-ignore lint/correctness/useExhaustiveDependencies: refit only when the caller asks
  useEffect(() => {
    if (fitKey > 0) fitView()
  }, [fitKey])

  // Centers the revealed node, keeping the zoom unless it is too far out to read.
  // biome-ignore lint/correctness/useExhaustiveDependencies: run only when the caller asks for a reveal
  useEffect(() => {
    const node = reveal ? nodes.find((item) => item.id === reveal.id) : undefined
    const box = surface.current?.getBoundingClientRect()
    if (!node || !box) return
    const inset = topLeft ? CORNER_INSET : 0
    const zoom = clampZoom(Math.max(view.zoom, REVEAL_ZOOM))
    setGliding(true)
    setView({
      zoom,
      x: inset + (box.width - inset) / 2 - (node.x + node.width / 2) * zoom,
      y: box.height / 2 - (node.y + node.height / 2) * zoom,
    })
    const timer = setTimeout(() => setGliding(false), GLIDE_MS)
    return () => clearTimeout(timer)
  }, [reveal])

  // Tracks the canvas size, which the anchored panel needs to stay on screen.
  useEffect(() => {
    const element = surface.current
    if (!element || typeof ResizeObserver === 'undefined') return
    const measure = () => setScreen({ width: element.clientWidth, height: element.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // React attaches wheel listeners as passive, so preventDefault only works on a native listener.
  // biome-ignore lint/correctness/useExhaustiveDependencies: zoomAt only uses the stable state setter
  useEffect(() => {
    const element = surface.current
    if (!element) return
    const onWheel = (event: WheelEvent) => {
      // A scrollable panel keeps its own wheel; everywhere else the wheel zooms.
      if (event.target instanceof Element && event.target.closest('[data-canvas-scroll]')) return
      event.preventDefault()
      const box = element.getBoundingClientRect()
      zoomAt(event.clientX - box.left, event.clientY - box.top, Math.exp(-event.deltaY * WHEEL_ZOOM))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [])

  function onPointerDown(event: PointerEvent<HTMLDivElement>, node?: N) {
    if (event.button !== 0 || (event.target as HTMLElement).closest(INTERACTIVE)) return
    setGliding(false)
    event.currentTarget.setPointerCapture(event.pointerId)
    if (node) {
      setGesture({
        kind: 'node',
        id: node.id,
        startX: event.clientX,
        startY: event.clientY,
        originX: node.x,
        originY: node.y,
        dx: 0,
        dy: 0,
      })
    } else {
      setGesture({ kind: 'pan', startX: event.clientX, startY: event.clientY, originX: view.x, originY: view.y })
    }
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!gesture) return
    if (gesture.kind === 'node') {
      const dx = (event.clientX - gesture.startX) / view.zoom
      const dy = (event.clientY - gesture.startY) / view.zoom
      setGesture({ ...gesture, dx, dy })
      // The caller hears every step, so anything drawn from the node's position (its lines, for example) can follow the drag.
      onDragNode?.(gesture.id, snap(gesture.originX + dx), snap(gesture.originY + dy))
    } else {
      setView((current) => ({
        ...current,
        x: gesture.originX + event.clientX - gesture.startX,
        y: gesture.originY + event.clientY - gesture.startY,
      }))
    }
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    if (!gesture) return
    const travelled = Math.hypot(event.clientX - gesture.startX, event.clientY - gesture.startY)
    if (gesture.kind === 'node') {
      if (travelled < CLICK_SLOP) {
        onSelectNode?.(gesture.id)
      } else {
        // Reported even when the node ends where it began, so the caller can drop its drag preview.
        onMoveNode?.(gesture.id, snap(gesture.originX + gesture.dx), snap(gesture.originY + gesture.dy))
      }
    } else if (travelled < CLICK_SLOP) {
      onSelectNode?.(null)
    }
    setGesture(null)
  }

  const anchored = anchor ? nodes.find((node) => node.id === anchor.nodeId) : undefined
  const anchorAt = anchor && anchored && screen.width > 0 ? placeBesideNode(anchored, nodes, view, screen, anchor) : null
  // The panel sits to the right of its node or to the left; it grows from the edge that touches the node.
  const anchorFromLeft = anchored && anchorAt ? anchorAt.x >= anchored.x + anchored.width : false

  return (
    <div
      ref={surface}
      role="application"
      aria-label={label}
      data-testid={testId}
      onPointerDown={(event) => onPointerDown(event)}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => setGesture(null)}
      className={cn(
        'relative h-full min-h-96 w-full touch-none select-none overflow-hidden rounded-lg border border-border bg-background',
        className,
      )}
    >
      <div
        className={cn(
          'absolute top-0 left-0 origin-top-left',
          gliding && 'transition-transform duration-[240ms] ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none',
        )}
        style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}
      >
        <svg aria-hidden="true" className="pointer-events-none absolute top-0 left-0 overflow-visible" width={1} height={1}>
          {edges.map((edge) => {
            const stroke = edge.selected ? 'stroke-primary' : 'stroke-muted-foreground'
            const width = edge.selected ? 2 : 1.5
            return (
              <g key={edge.id} data-testid={`canvas-edge-${edge.id}`}>
                <path
                  d={edge.d}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                  strokeWidth={width}
                  strokeLinecap="round"
                  className={stroke}
                />
                {edge.markers && (
                  <path
                    d={edge.markers}
                    fill="none"
                    vectorEffect="non-scaling-stroke"
                    strokeWidth={width}
                    strokeLinecap="round"
                    className={stroke}
                  />
                )}
              </g>
            )
          })}
        </svg>
        {nodes.map((node) => {
          const moving = gesture?.kind === 'node' && gesture.id === node.id
          const x = moving ? snap(gesture.originX + gesture.dx) : node.x
          const y = moving ? snap(gesture.originY + gesture.dy) : node.y
          return (
            <div
              key={node.id}
              className={cn('group absolute transition-opacity duration-150', moving && 'z-10 cursor-grabbing')}
              style={{ left: x, top: y, width: node.width, height: node.height, opacity: focusIds && !focusIds.has(node.id) ? 0.22 : 1 }}
              onPointerDown={(event) => {
                // The node owns this press; without stopping it here, the surface would start a pan over the node's gesture.
                event.stopPropagation()
                onPointerDown(event, node)
              }}
            >
              {renderNode(node, node.id === selectedId)}
            </div>
          )
        })}
        {anchor && anchorAt && (
          <div
            key={anchor.nodeId}
            data-no-drag
            data-canvas-scroll
            {...PANEL_POINTER_EVENTS}
            className="canvas-anchor absolute z-20 select-text overflow-y-auto overscroll-contain rounded-lg border border-border bg-popover text-popover-foreground shadow-lg"
            style={{
              left: anchorAt.x,
              top: anchorAt.y,
              width: anchor.width,
              maxHeight: Math.max(anchor.height, (screen.height * 0.6) / view.zoom),
              transformOrigin: `${anchorFromLeft ? 'left' : 'right'} top`,
            }}
          >
            {anchor.content}
          </div>
        )}
      </div>
      {topLeft && (
        <div data-no-drag data-canvas-scroll {...PANEL_POINTER_EVENTS} className="absolute top-3 left-3 z-30 select-text">
          {topLeft}
        </div>
      )}
      {topRight && (
        <div data-no-drag data-canvas-scroll {...PANEL_POINTER_EVENTS} className="absolute top-3 right-3 z-30 select-text">
          {topRight}
        </div>
      )}
      <div className="absolute right-3 bottom-3 flex flex-col gap-1.5 rounded-md border border-border bg-card p-1.5 shadow-sm">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={ZOOM_BUTTON}
          aria-label="Zoom in"
          onClick={() => zoomButton(ZOOM_STEP)}
        >
          <Plus aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className={ZOOM_BUTTON}
          aria-label="Zoom out"
          onClick={() => zoomButton(1 / ZOOM_STEP)}
        >
          <Minus aria-hidden="true" />
        </Button>
        <Button type="button" variant="ghost" size="icon" className={ZOOM_BUTTON} aria-label="Reset view" onClick={fitView}>
          <Maximize2 aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
