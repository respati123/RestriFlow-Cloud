import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Maximize2, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from 'cn'

export type FlowCanvasNodeKind = 'start' | 'screen' | 'decision' | 'api' | 'subflow' | 'end'

export interface FlowCanvasNode {
  id: string
  kind: FlowCanvasNodeKind
  label: string
  description?: string
  x: number
  y: number
  badge?: string | null
  meta?: string | null
  hasMissingLink?: boolean
  dimmed?: boolean
}

export interface FlowCanvasEdge {
  id: string
  from: string
  to: string
  label?: string
}

export interface FlowNodeScreenRect {
  left: number
  top: number
  width: number
  height: number
  canvasWidth: number
  canvasHeight: number
}

export interface FlowEdgeScreenPoint {
  x: number
  y: number
  canvasWidth: number
  canvasHeight: number
}

export interface FlowCanvasProps {
  flowKey?: string
  nodes: FlowCanvasNode[]
  edges: FlowCanvasEdge[]
  selectedNodeId: string | null
  selectedEdgeId: string | null
  connectingFromId?: string | null
  editable?: boolean
  emptyLabel?: string
  className?: string
  onSelectNode?: (id: string | null) => void
  onSelectEdge?: (id: string | null) => void
  onMoveNode?: (id: string, x: number, y: number) => void
  onConnectNode?: (fromId: string, toId: string) => void
  renderNodeOverlay?: (node: FlowCanvasNode, rect: FlowNodeScreenRect) => ReactNode
  renderEdgeOverlay?: (edge: FlowCanvasEdge, point: FlowEdgeScreenPoint) => ReactNode
  bottomDock?: ReactNode
}

const NODE_W = 216
const NODE_H = 78
const PILL_W = 176
const PILL_H = 50
const MIN_ZOOM = 0.25
const MAX_ZOOM = 2.5

function clampZoom(value: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value))
}

function clampDelta(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function nodeSize(kind: FlowCanvasNodeKind): { w: number; h: number } {
  if (kind === 'start' || kind === 'end') return { w: PILL_W, h: PILL_H }
  return { w: NODE_W, h: NODE_H }
}

function snap(value: number): number {
  return Math.round(value / 16) * 16
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

function kindAccentColor(kind: FlowCanvasNodeKind): string {
  switch (kind) {
    case 'start':
      return 'var(--success)'
    case 'api':
      return 'var(--info)'
    case 'decision':
      return 'var(--warning)'
    case 'end':
      return 'var(--foreground)'
    case 'subflow':
    case 'screen':
    default:
      return 'var(--primary)'
  }
}

function kindLabel(kind: FlowCanvasNodeKind): string {
  switch (kind) {
    case 'start':
      return 'Start'
    case 'screen':
      return 'Screen'
    case 'decision':
      return 'Decision'
    case 'api':
      return 'API'
    case 'subflow':
      return 'Sub-flow'
    case 'end':
      return 'End'
  }
}

function routeEdge(
  source: FlowCanvasNode,
  target: FlowCanvasNode,
): { pathD: string; midX: number; midY: number } {
  const sSize = nodeSize(source.kind)
  const tSize = nodeSize(target.kind)
  const scx = source.x + sSize.w / 2
  const scy = source.y + sSize.h / 2
  const tcx = target.x + tSize.w / 2
  const tcy = target.y + tSize.h / 2
  const dx = tcx - scx
  const dy = tcy - scy

  let p0: [number, number]
  let p1: [number, number]
  let p2: [number, number]
  let p3: [number, number]

  if (Math.abs(dy) >= Math.abs(dx)) {
    if (dy >= 0) {
      p0 = [scx, source.y + sSize.h]
      p3 = [tcx, target.y]
      const c = Math.max(40, Math.abs(p3[1] - p0[1]) * 0.45)
      p1 = [p0[0], p0[1] + c]
      p2 = [p3[0], p3[1] - c]
    } else {
      p0 = [scx, source.y]
      p3 = [tcx, target.y + tSize.h]
      const c = Math.max(40, Math.abs(p3[1] - p0[1]) * 0.45)
      p1 = [p0[0], p0[1] - c]
      p2 = [p3[0], p3[1] + c]
    }
  } else if (dx >= 0) {
    p0 = [source.x + sSize.w, scy]
    p3 = [target.x, tcy]
    const c = Math.max(44, Math.abs(p3[0] - p0[0]) * 0.45)
    p1 = [p0[0] + c, p0[1]]
    p2 = [p3[0] - c, p3[1]]
  } else {
    // Back-loop going left: route smoothly below both nodes.
    p0 = [scx, source.y + sSize.h]
    p3 = [tcx, target.y + tSize.h]
    const drop = Math.max(56, Math.abs(p3[0] - p0[0]) * 0.25)
    p1 = [p0[0], p0[1] + drop]
    p2 = [p3[0], p3[1] + drop]
  }

  const pathD = `M ${p0[0]} ${p0[1]} C ${p1[0]} ${p1[1]}, ${p2[0]} ${p2[1]}, ${p3[0]} ${p3[1]}`
  const midX = 0.125 * p0[0] + 0.375 * p1[0] + 0.375 * p2[0] + 0.125 * p3[0]
  const midY = 0.125 * p0[1] + 0.375 * p1[1] + 0.375 * p2[1] + 0.125 * p3[1]
  return { pathD, midX, midY }
}

export function FlowCanvas({
  flowKey,
  nodes,
  edges,
  selectedNodeId,
  selectedEdgeId,
  connectingFromId = null,
  editable = false,
  emptyLabel = 'No nodes yet',
  className,
  onSelectNode,
  onSelectEdge,
  onMoveNode,
  onConnectNode,
  renderNodeOverlay,
  renderEdgeOverlay,
  bottomDock,
}: FlowCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [view, setView] = useState({ zoom: 1, pan: { x: 40, y: 40 } })
  const [canvasSize, setCanvasSize] = useState({ width: 960, height: 560 })
  const [drag, setDrag] = useState<
    | { mode: 'pan'; startX: number; startY: number; originX: number; originY: number }
    | { mode: 'node'; id: string; startX: number; startY: number; originX: number; originY: number }
    | null
  >(null)

  const zoomRef = useRef(view.zoom)
  zoomRef.current = view.zoom
  const dragMovedRef = useRef(false)
  const suppressBackgroundClickRef = useRef(false)

  const { zoom, pan } = view
  const nodeById = new Map(nodes.map(node => [node.id, node]))

  const zoomAtPoint = useCallback((nextZoomRaw: number, cx: number, cy: number) => {
    setView(prev => {
      const nextZoom = Number(clampZoom(nextZoomRaw).toFixed(3))
      const ratio = nextZoom / prev.zoom
      return {
        zoom: nextZoom,
        pan: {
          x: cx - (cx - prev.pan.x) * ratio,
          y: cy - (cy - prev.pan.y) * ratio,
        },
      }
    })
  }, [])

  const fitView = useCallback(() => {
    if (nodes.length === 0 || !svgRef.current) {
      setView({ zoom: 1, pan: { x: 40, y: 40 } })
      return
    }
    const rect = svgRef.current.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    let minX = Infinity
    let minY = Infinity
    let maxX = -Infinity
    let maxY = -Infinity
    for (const node of nodes) {
      const { w, h } = nodeSize(node.kind)
      minX = Math.min(minX, node.x)
      minY = Math.min(minY, node.y)
      maxX = Math.max(maxX, node.x + w)
      maxY = Math.max(maxY, node.y + h)
    }
    const graphW = Math.max(maxX - minX, 200)
    const graphH = Math.max(maxY - minY, 120)
    const pad = 56
    const nextZoom = Number(
      Math.max(
        0.4,
        Math.min(1.05, Math.min((rect.width - pad * 2) / graphW, (rect.height - pad * 2 - 44) / graphH)),
      ).toFixed(2),
    )
    setView({
      zoom: nextZoom,
      pan: {
        x: Math.round((rect.width - graphW * nextZoom) / 2 - minX * nextZoom),
        y: Math.round((rect.height - 40 - graphH * nextZoom) / 2 - minY * nextZoom),
      },
    })
  }, [nodes])

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const updateSize = () => {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ width: rect.width, height: rect.height })
      }
    }
    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Cursor-anchored scroll/pinch zoom with non-passive listener so outer page never scrolls.
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()
      event.stopPropagation()
      const rect = svg.getBoundingClientRect()
      const cx = event.clientX - rect.left
      const cy = event.clientY - rect.top
      const rawDelta =
        event.deltaMode === 1
          ? event.deltaY * 16
          : event.deltaMode === 2
            ? event.deltaY * rect.height
            : event.deltaY
      if (rawDelta === 0) return
      const sensitivity = event.ctrlKey || event.metaKey ? 0.009 : 0.0022
      const factor = Math.exp(-clampDelta(rawDelta, -240, 240) * sensitivity)
      setView(prev => {
        const nextZoom = Number(clampZoom(prev.zoom * factor).toFixed(3))
        const ratio = nextZoom / prev.zoom
        return {
          zoom: nextZoom,
          pan: {
            x: cx - (cx - prev.pan.x) * ratio,
            y: cy - (cy - prev.pan.y) * ratio,
          },
        }
      })
    }
    svg.addEventListener('wheel', handleWheel, { passive: false })
    return () => svg.removeEventListener('wheel', handleWheel)
  }, [])

  // Window-level pointer tracking avoids SVG setPointerCapture stealing <g> clicks.
  useEffect(() => {
    if (!drag) return
    const handleMove = (event: PointerEvent) => {
      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        dragMovedRef.current = true
      }
      if (drag.mode === 'pan') {
        if (dragMovedRef.current) {
          setView(prev => ({
            ...prev,
            pan: { x: drag.originX + dx, y: drag.originY + dy },
          }))
        }
        return
      }
      if (dragMovedRef.current) {
        const nextX = snap(drag.originX + dx / zoomRef.current)
        const nextY = snap(drag.originY + dy / zoomRef.current)
        onMoveNode?.(drag.id, nextX, nextY)
      }
    }
    const handleUp = () => {
      if (dragMovedRef.current) {
        suppressBackgroundClickRef.current = true
        window.setTimeout(() => {
          suppressBackgroundClickRef.current = false
        }, 0)
      }
      setDrag(null)
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleUp)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleUp)
    }
  }, [drag, onMoveNode])

  const lastAutoFitKeyRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!flowKey || nodes.length === 0) return
    if (lastAutoFitKeyRef.current === flowKey) return
    lastAutoFitKeyRef.current = flowKey
    const raf = window.requestAnimationFrame(() => fitView())
    return () => window.cancelAnimationFrame(raf)
  }, [flowKey, nodes.length, fitView])

  const selectedNode = selectedNodeId ? nodeById.get(selectedNodeId) ?? null : null
  const selectedEdge = selectedEdgeId ? edges.find(edge => edge.id === selectedEdgeId) ?? null : null
  const selectedEdgeSource = selectedEdge ? nodeById.get(selectedEdge.from) : null
  const selectedEdgeTarget = selectedEdge ? nodeById.get(selectedEdge.to) : null

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative h-[calc(100vh-11.5rem)] min-h-[540px] w-full select-none overflow-hidden rounded-lg border border-border bg-background',
        className,
      )}
      data-testid="product-flow-canvas"
    >
      <div
        className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-md border border-border bg-card p-1"
        onPointerDown={event => event.stopPropagation()}
      >
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-7 cursor-pointer"
          aria-label="Zoom out"
          onClick={() => zoomAtPoint(zoom - 0.15, canvasSize.width / 2, canvasSize.height / 2)}
        >
          <Minus className="size-3.5" />
        </Button>
        <span className="min-w-10 text-center font-mono text-xs text-muted-foreground">
          {`${Math.round(zoom * 100)}%`}
        </span>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-7 cursor-pointer"
          aria-label="Zoom in"
          onClick={() => zoomAtPoint(zoom + 0.15, canvasSize.width / 2, canvasSize.height / 2)}
        >
          <Plus className="size-3.5" />
        </Button>
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="size-7 cursor-pointer"
          aria-label="Fit diagram"
          onClick={fitView}
        >
          <Maximize2 className="size-3.5" />
        </Button>
      </div>

      {nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <p className="text-sm text-muted-foreground">{emptyLabel}</p>
        </div>
      )}

      <svg
        ref={svgRef}
        className="size-full cursor-grab active:cursor-grabbing"
        onPointerDown={event => {
          if (event.button !== 0) return
          dragMovedRef.current = false
          setDrag({ mode: 'pan', startX: event.clientX, startY: event.clientY, originX: pan.x, originY: pan.y })
        }}
        onClick={event => {
          if (suppressBackgroundClickRef.current) {
            suppressBackgroundClickRef.current = false
            return
          }
          if (event.target === event.currentTarget) {
            onSelectNode?.(null)
            onSelectEdge?.(null)
          }
        }}
      >
        <defs>
          <pattern
            id="flow-dot-grid"
            width={24 * zoom}
            height={24 * zoom}
            patternUnits="userSpaceOnUse"
            x={pan.x % (24 * zoom)}
            y={pan.y % (24 * zoom)}
          >
            <circle cx={1} cy={1} r={1} fill="var(--border)" />
          </pattern>
          <marker id="flow-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--muted-foreground)" />
          </marker>
          <marker id="flow-arrow-selected" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--primary)" />
          </marker>
          <clipPath id="flow-clip-pill">
            <rect x={6} y={4} width={PILL_W - 14} height={PILL_H - 8} rx={(PILL_H - 8) / 2} />
          </clipPath>
          <clipPath id="flow-clip-card">
            <rect x={8} y={4} width={NODE_W - 18} height={NODE_H - 8} rx={4} />
          </clipPath>
          <clipPath id="flow-clip-decision">
            <rect x={14} y={4} width={NODE_W - 28} height={NODE_H - 8} rx={4} />
          </clipPath>
        </defs>

        <rect width="100%" height="100%" fill="url(#flow-dot-grid)" pointerEvents="none" />

        <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
          {edges.map(edge => {
            const source = nodeById.get(edge.from)
            const target = nodeById.get(edge.to)
            if (!source || !target) return null
            const { pathD, midX, midY } = routeEdge(source, target)
            const selected = edge.id === selectedEdgeId
            const strokeColor = selected ? 'var(--primary)' : 'var(--muted-foreground)'
            const edgeDimmed = Boolean(source.dimmed && target.dimmed)

            return (
              <g
                key={edge.id}
                className="cursor-pointer"
                opacity={edgeDimmed ? 0.25 : 1}
                onPointerDown={event => event.stopPropagation()}
                onClick={event => {
                  event.stopPropagation()
                  onSelectNode?.(null)
                  onSelectEdge?.(edge.id)
                }}
              >
                <path d={pathD} fill="none" stroke="transparent" strokeWidth={18} />
                <path
                  d={pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={selected ? 2.2 : 1.5}
                  markerEnd={selected ? 'url(#flow-arrow-selected)' : 'url(#flow-arrow)'}
                />
                {edge.label && (
                  <g transform={`translate(${midX} ${midY})`}>
                    <rect
                      x={-(Math.min(edge.label.length, 22) * 3.6 + 12)}
                      y={-11}
                      width={Math.min(edge.label.length, 22) * 7.2 + 24}
                      height={22}
                      rx={11}
                      fill="var(--card)"
                      stroke={selected ? 'var(--primary)' : 'var(--border)'}
                      strokeWidth={1}
                    />
                    <text
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={11}
                      fill={selected ? 'var(--selected-foreground)' : 'var(--foreground)'}
                    >
                      {truncate(edge.label, 22)}
                    </text>
                  </g>
                )}
              </g>
            )
          })}

          {nodes.map(node => {
            const { w, h } = nodeSize(node.kind)
            const selected = node.id === selectedNodeId
            const isConnectingSource = node.id === connectingFromId
            const isConnectTarget = connectingFromId !== null && connectingFromId !== node.id
            const accent = kindAccentColor(node.kind)
            const fill = selected || isConnectingSource ? 'var(--selected)' : 'var(--card)'
            const stroke = selected || isConnectingSource
              ? 'var(--primary)'
              : node.hasMissingLink
                ? 'var(--destructive)'
                : node.kind === 'subflow'
                  ? 'var(--primary)'
                  : 'var(--border)'
            const isPill = node.kind === 'start' || node.kind === 'end'
            const clipUrl = isPill
              ? 'url(#flow-clip-pill)'
              : node.kind === 'decision'
                ? 'url(#flow-clip-decision)'
                : 'url(#flow-clip-card)'

            return (
              <g
                key={node.id}
                transform={`translate(${node.x} ${node.y})`}
                className="cursor-pointer"
                opacity={node.dimmed ? 0.3 : 1}
                data-testid={`flow-node-${node.id}`}
                onPointerDown={event => {
                  event.stopPropagation()
                  dragMovedRef.current = false
                  if (connectingFromId && connectingFromId !== node.id) return
                  if (editable && event.button === 0) {
                    setDrag({
                      mode: 'node',
                      id: node.id,
                      startX: event.clientX,
                      startY: event.clientY,
                      originX: node.x,
                      originY: node.y,
                    })
                  }
                }}
                onClick={event => {
                  event.stopPropagation()
                  if (dragMovedRef.current) {
                    dragMovedRef.current = false
                    return
                  }
                  if (connectingFromId && connectingFromId !== node.id) {
                    onConnectNode?.(connectingFromId, node.id)
                    return
                  }
                  onSelectEdge?.(null)
                  onSelectNode?.(node.id)
                }}
              >
                {node.kind === 'decision' ? (
                  <polygon
                    points={`14,0 ${w - 14},0 ${w},${h / 2} ${w - 14},${h} 14,${h} 0,${h / 2}`}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={selected || isConnectingSource ? 2 : 1.2}
                    strokeDasharray={isConnectTarget ? '4 3' : undefined}
                  />
                ) : (
                  <rect
                    x={0}
                    y={0}
                    width={w}
                    height={h}
                    rx={isPill ? h / 2 : 8}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={selected || isConnectingSource ? 2 : 1.2}
                    strokeDasharray={isConnectTarget ? '4 3' : undefined}
                  />
                )}

                {node.kind === 'end' && (
                  <rect
                    x={4}
                    y={4}
                    width={w - 8}
                    height={h - 8}
                    rx={(h - 8) / 2}
                    fill="none"
                    stroke="var(--border)"
                    strokeWidth={1}
                  />
                )}

                {node.kind === 'subflow' && (
                  <rect
                    x={4}
                    y={4}
                    width={w - 8}
                    height={h - 8}
                    rx={5}
                    fill="none"
                    stroke="var(--primary)"
                    strokeOpacity={0.28}
                    strokeDasharray="4 3"
                    strokeWidth={1}
                  />
                )}

                <g clipPath={clipUrl} pointerEvents="none">
                  <circle cx={isPill ? 18 : 16} cy={isPill ? h / 2 : 19} r={4} fill={accent} />

                  {isPill ? (
                    <text
                      x={28}
                      y={h / 2}
                      dominantBaseline="central"
                      fontSize={13}
                      fontWeight={500}
                      fill="var(--foreground)"
                    >
                      {truncate(node.label, 18)}
                    </text>
                  ) : (
                    <>
                      <text
                        x={26}
                        y={22}
                        fontSize={11}
                        fontWeight={500}
                        fill={node.kind === 'subflow' ? 'var(--selected-foreground)' : 'var(--muted-foreground)'}
                      >
                        {node.badge ? `${kindLabel(node.kind)} · ${truncate(node.badge, 14)}` : kindLabel(node.kind)}
                      </text>
                      <text x={14} y={44} fontSize={13} fontWeight={500} fill="var(--foreground)">
                        {node.kind === 'subflow' ? `${truncate(node.label, 21)} ↗` : truncate(node.label, 23)}
                      </text>
                      {node.meta && (
                        <text
                          x={14}
                          y={63}
                          fontSize={11}
                          fill={node.hasMissingLink ? 'var(--destructive)' : 'var(--muted-foreground)'}
                        >
                          {truncate(node.meta, 26)}
                        </text>
                      )}
                    </>
                  )}
                </g>
              </g>
            )
          })}
        </g>
      </svg>

      {selectedNode && renderNodeOverlay && (() => {
        const { w, h } = nodeSize(selectedNode.kind)
        return renderNodeOverlay(selectedNode, {
          left: selectedNode.x * zoom + pan.x,
          top: selectedNode.y * zoom + pan.y,
          width: w * zoom,
          height: h * zoom,
          canvasWidth: canvasSize.width,
          canvasHeight: canvasSize.height,
        })
      })()}

      {selectedEdge && selectedEdgeSource && selectedEdgeTarget && renderEdgeOverlay && (() => {
        const { midX, midY } = routeEdge(selectedEdgeSource, selectedEdgeTarget)
        return renderEdgeOverlay(selectedEdge, {
          x: midX * zoom + pan.x,
          y: midY * zoom + pan.y,
          canvasWidth: canvasSize.width,
          canvasHeight: canvasSize.height,
        })
      })()}

      {bottomDock && (
        <div
          className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-3"
          onPointerDown={event => event.stopPropagation()}
        >
          <div className="pointer-events-auto">{bottomDock}</div>
        </div>
      )}
    </div>
  )
}
