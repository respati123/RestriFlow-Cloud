import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Maximize2, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from 'cn'

export interface SequenceCanvasActor {
  id: string
  name: string
}

export interface SequenceCanvasStep {
  id: string
  kind: 'note' | 'message'
  label: string
  fromActorId: string
  toActorId: string
  style: 'solid' | 'dashed'
  badge?: string | null
  targetFlowName?: string | null
  hasMissingLink?: boolean
  dimmed?: boolean
}

export interface SequenceScreenPoint {
  left: number
  top: number
  width: number
  height: number
  canvasWidth: number
  canvasHeight: number
}

export interface SequenceCanvasProps {
  flowKey?: string
  actors: SequenceCanvasActor[]
  steps: SequenceCanvasStep[]
  selectedActorId: string | null
  selectedStepId: string | null
  emptyLabel?: string
  className?: string
  onSelectActor?: (id: string | null) => void
  onSelectStep?: (id: string | null) => void
  renderActorOverlay?: (actor: SequenceCanvasActor, rect: SequenceScreenPoint) => ReactNode
  renderStepOverlay?: (step: SequenceCanvasStep, rect: SequenceScreenPoint) => ReactNode
  bottomDock?: ReactNode
}

const ACTOR_W = 160
const ACTOR_H = 44
const COL_STEP = 252
const TOP_Y = 24
const START_ROW_Y = 98
const ROW_H = 64
const MIN_ZOOM = 0.25
const MAX_ZOOM = 2.5

function clampZoom(value: number): number {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, value))
}

function clampDelta(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text
}

export function SequenceCanvas({
  flowKey,
  actors,
  steps,
  selectedActorId,
  selectedStepId,
  emptyLabel = 'No actors or steps yet',
  className,
  onSelectActor,
  onSelectStep,
  renderActorOverlay,
  renderStepOverlay,
  bottomDock,
}: SequenceCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [view, setView] = useState({ zoom: 1, pan: { x: 40, y: 24 } })
  const [canvasSize, setCanvasSize] = useState({ width: 960, height: 560 })
  const [drag, setDrag] = useState<{ startX: number; startY: number; originX: number; originY: number } | null>(null)
  const dragMovedRef = useRef(false)
  const suppressBgClickRef = useRef(false)

  const { zoom, pan } = view
  const actorIndex = new Map<string, number>()
  actors.forEach((actor, idx) => actorIndex.set(actor.id, idx))

  const colCenterX = (idx: number) => idx * COL_STEP + ACTOR_W / 2
  const bottomActorY = START_ROW_Y + Math.max(steps.length, 1) * ROW_H + 20
  const diagramW = Math.max(actors.length, 1) * COL_STEP
  const diagramH = bottomActorY + ACTOR_H + 40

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
    if (actors.length === 0 || !svgRef.current) {
      setView({ zoom: 1, pan: { x: 40, y: 24 } })
      return
    }
    const rect = svgRef.current.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return
    const graphW = Math.max((actors.length - 1) * COL_STEP + ACTOR_W + 80, 260)
    const graphH = Math.max(diagramH, 260)
    const pad = 40
    const nextZoom = Number(
      Math.max(
        0.4,
        Math.min(1.05, Math.min((rect.width - pad * 2) / graphW, (rect.height - pad * 2 - 44) / graphH)),
      ).toFixed(2),
    )
    setView({
      zoom: nextZoom,
      pan: {
        x: Math.round((rect.width - graphW * nextZoom) / 2 + 24 * nextZoom),
        y: Math.max(20, Math.round((rect.height - 44 - graphH * nextZoom) / 2)),
      },
    })
  }, [actors.length, diagramH])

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

  useEffect(() => {
    if (!drag) return
    const handleMove = (event: PointerEvent) => {
      const dx = event.clientX - drag.startX
      const dy = event.clientY - drag.startY
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
        dragMovedRef.current = true
      }
      if (dragMovedRef.current) {
        setView(prev => ({
          ...prev,
          pan: { x: drag.originX + dx, y: drag.originY + dy },
        }))
      }
    }
    const handleUp = () => {
      if (dragMovedRef.current) {
        suppressBgClickRef.current = true
        window.setTimeout(() => {
          suppressBgClickRef.current = false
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
  }, [drag])

  const lastAutoFitKeyRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!flowKey || actors.length === 0) return
    if (lastAutoFitKeyRef.current === flowKey) return
    lastAutoFitKeyRef.current = flowKey
    const raf = window.requestAnimationFrame(() => fitView())
    return () => window.cancelAnimationFrame(raf)
  }, [flowKey, actors.length, fitView])

  const selectedActor = selectedActorId ? actors.find(a => a.id === selectedActorId) ?? null : null
  const selectedActorIdx = selectedActor ? actorIndex.get(selectedActor.id) ?? 0 : 0
  const selectedStepIndex = selectedStepId ? steps.findIndex(s => s.id === selectedStepId) : -1
  const selectedStep = selectedStepIndex >= 0 ? steps[selectedStepIndex] : null

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative h-[calc(100vh-11.5rem)] min-h-[540px] w-full select-none overflow-hidden rounded-lg border border-border bg-background',
        className,
      )}
      data-testid="sequence-flow-canvas"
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

      {actors.length === 0 && (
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
          setDrag({ startX: event.clientX, startY: event.clientY, originX: pan.x, originY: pan.y })
        }}
        onClick={event => {
          if (suppressBgClickRef.current) {
            suppressBgClickRef.current = false
            return
          }
          if (event.target === event.currentTarget) {
            onSelectActor?.(null)
            onSelectStep?.(null)
          }
        }}
      >
        <defs>
          <pattern
            id="seq-dot-grid"
            width={24 * zoom}
            height={24 * zoom}
            patternUnits="userSpaceOnUse"
            x={pan.x % (24 * zoom)}
            y={pan.y % (24 * zoom)}
          >
            <circle cx={1} cy={1} r={1} fill="var(--border)" />
          </pattern>
          <marker id="seq-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--foreground)" />
          </marker>
          <marker id="seq-arrow-selected" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="var(--primary)" />
          </marker>
          <clipPath id="seq-clip-actor">
            <rect x={8} y={4} width={ACTOR_W - 16} height={ACTOR_H - 8} rx={4} />
          </clipPath>
        </defs>

        <rect width="100%" height="100%" fill="url(#seq-dot-grid)" pointerEvents="none" />

        <g transform={`translate(${pan.x} ${pan.y}) scale(${zoom})`}>
          {actors.map((actor, idx) => {
            const x = idx * COL_STEP
            const cx = colCenterX(idx)
            const selected = actor.id === selectedActorId
            const fill = selected ? 'var(--primary)' : 'var(--selected)'
            const stroke = selected ? 'var(--primary)' : 'color-mix(in srgb, var(--primary) 35%, var(--border))'
            const textColor = selected ? 'var(--primary-foreground)' : 'var(--selected-foreground)'

            return (
              <g key={actor.id}>
                <line
                  x1={cx}
                  y1={TOP_Y + ACTOR_H}
                  x2={cx}
                  y2={bottomActorY}
                  stroke="var(--border)"
                  strokeWidth={1.3}
                />

                {[TOP_Y, bottomActorY].map((boxY, boxIdx) => (
                  <g
                    key={boxIdx}
                    transform={`translate(${x} ${boxY})`}
                    className="cursor-pointer"
                    data-testid={boxIdx === 0 ? `seq-actor-${actor.id}` : undefined}
                    onPointerDown={e => e.stopPropagation()}
                    onClick={e => {
                      e.stopPropagation()
                      onSelectStep?.(null)
                      onSelectActor?.(actor.id)
                    }}
                  >
                    <rect
                      x={0}
                      y={0}
                      width={ACTOR_W}
                      height={ACTOR_H}
                      rx={6}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={selected ? 2 : 1.2}
                    />
                    <g clipPath="url(#seq-clip-actor)" pointerEvents="none">
                      <text
                        x={ACTOR_W / 2}
                        y={ACTOR_H / 2}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={13}
                        fontWeight={500}
                        fill={textColor}
                      >
                        {truncate(actor.name, 19)}
                      </text>
                    </g>
                  </g>
                ))}
              </g>
            )
          })}

          {steps.map((step, rowIdx) => {
            const fromIdx = actorIndex.get(step.fromActorId) ?? 0
            const toIdx = actorIndex.get(step.toActorId) ?? fromIdx
            const fromX = colCenterX(fromIdx)
            const toX = colCenterX(toIdx)
            const rowY = START_ROW_Y + rowIdx * ROW_H
            const selected = step.id === selectedStepId
            const strokeColor = selected ? 'var(--primary)' : step.hasMissingLink ? 'var(--destructive)' : 'var(--foreground)'

            if (step.kind === 'note') {
              const minX = Math.min(fromX, toX) - 76
              const maxX = Math.max(fromX, toX) + 76
              const noteW = Math.max(maxX - minX, 196)
              const noteH = 34
              const noteY = rowY - noteH / 2
              const noteFill = selected ? 'var(--selected)' : 'color-mix(in srgb, var(--success) 10%, var(--card))'
              const noteStroke = selected ? 'var(--primary)' : 'color-mix(in srgb, var(--success) 38%, var(--border))'
              const clipId = `seq-note-clip-${rowIdx}`

              return (
                <g
                  key={step.id}
                  className="cursor-pointer"
                  opacity={step.dimmed ? 0.3 : 1}
                  data-testid={`seq-step-${step.id}`}
                  onPointerDown={e => e.stopPropagation()}
                  onClick={e => {
                    e.stopPropagation()
                    onSelectActor?.(null)
                    onSelectStep?.(step.id)
                  }}
                >
                  <defs>
                    <clipPath id={clipId}>
                      <rect x={minX + 8} y={noteY + 2} width={noteW - 16} height={noteH - 4} rx={4} />
                    </clipPath>
                  </defs>
                  <rect
                    x={minX}
                    y={noteY}
                    width={noteW}
                    height={noteH}
                    rx={6}
                    fill={noteFill}
                    stroke={noteStroke}
                    strokeWidth={selected ? 1.8 : 1.1}
                  />
                  <g clipPath={`url(#${clipId})`} pointerEvents="none">
                    <text
                      x={minX + noteW / 2}
                      y={rowY}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={12}
                      fontWeight={500}
                      fill={selected ? 'var(--selected-foreground)' : 'var(--foreground)'}
                    >
                      {truncate(step.label, Math.max(20, Math.floor((noteW - 24) / 6.8)))}
                    </text>
                  </g>
                </g>
              )
            }

            const isSelf = step.fromActorId === step.toActorId
            const subLabel = step.targetFlowName
              ? `↗ ${step.targetFlowName}`
              : step.badge ?? null

            if (isSelf) {
              const loopD = `M ${fromX} ${rowY - 12} L ${fromX + 46} ${rowY - 12} L ${fromX + 46} ${rowY + 14} L ${fromX + 4} ${rowY + 14}`
              return (
                <g
                  key={step.id}
                  className="cursor-pointer"
                  opacity={step.dimmed ? 0.3 : 1}
                  data-testid={`seq-step-${step.id}`}
                  onPointerDown={e => e.stopPropagation()}
                  onClick={e => {
                    e.stopPropagation()
                    onSelectActor?.(null)
                    onSelectStep?.(step.id)
                  }}
                >
                  <rect x={fromX - 24} y={rowY - 28} width={Math.max(240, diagramW * 0.24)} height={56} fill="transparent" />
                  {selected && (
                    <rect
                      x={fromX - 10}
                      y={rowY - 22}
                      width={230}
                      height={44}
                      rx={6}
                      fill="var(--selected)"
                      fillOpacity={0.55}
                    />
                  )}
                  <path
                    d={loopD}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={selected ? 2 : 1.4}
                    strokeDasharray={step.style === 'dashed' ? '5 4' : undefined}
                    markerEnd={selected ? 'url(#seq-arrow-selected)' : 'url(#seq-arrow)'}
                  />
                  <text
                    x={fromX + 56}
                    y={rowY - 2}
                    fontSize={12}
                    fontWeight={selected ? 500 : 400}
                    fill={selected ? 'var(--selected-foreground)' : 'var(--foreground)'}
                  >
                    {truncate(step.label, 30)}
                  </text>
                  {subLabel && (
                    <text
                      x={fromX + 56}
                      y={rowY + 14}
                      fontSize={11}
                      fill={step.targetFlowName ? 'var(--primary)' : 'var(--muted-foreground)'}
                    >
                      {truncate(subLabel, 28)}
                    </text>
                  )}
                </g>
              )
            }

            const midX = (fromX + toX) / 2
            const spanLeft = Math.min(fromX, toX)
            const spanWidth = Math.abs(toX - fromX)
            const x1 = fromX < toX ? fromX + 2 : fromX - 2
            const x2 = fromX < toX ? toX - 4 : toX + 4
            const msgClipId = `seq-msg-clip-${rowIdx}`

            return (
              <g
                key={step.id}
                className="cursor-pointer"
                opacity={step.dimmed ? 0.3 : 1}
                data-testid={`seq-step-${step.id}`}
                onPointerDown={e => e.stopPropagation()}
                onClick={e => {
                  e.stopPropagation()
                  onSelectActor?.(null)
                  onSelectStep?.(step.id)
                }}
              >
                <defs>
                  <clipPath id={msgClipId}>
                    <rect x={spanLeft + 6} y={rowY - 26} width={Math.max(spanWidth - 12, 60)} height={52} />
                  </clipPath>
                </defs>
                <rect x={spanLeft - 12} y={rowY - 28} width={spanWidth + 24} height={56} fill="transparent" />
                {selected && (
                  <rect
                    x={spanLeft + 4}
                    y={rowY - 22}
                    width={Math.max(spanWidth - 8, 20)}
                    height={40}
                    rx={6}
                    fill="var(--selected)"
                    fillOpacity={0.55}
                  />
                )}
                <line
                  x1={x1}
                  y1={rowY}
                  x2={x2}
                  y2={rowY}
                  stroke={strokeColor}
                  strokeWidth={selected ? 2 : 1.4}
                  strokeDasharray={step.style === 'dashed' ? '6 4' : undefined}
                  markerEnd={selected ? 'url(#seq-arrow-selected)' : 'url(#seq-arrow)'}
                />
                <g clipPath={`url(#${msgClipId})`} pointerEvents="none">
                  <text
                    x={midX}
                    y={rowY - 9}
                    textAnchor="middle"
                    fontSize={12}
                    fontWeight={selected ? 500 : 400}
                    fill={selected ? 'var(--selected-foreground)' : 'var(--foreground)'}
                  >
                    {truncate(step.label, Math.max(22, Math.floor((spanWidth - 20) / 6.8)))}
                  </text>
                  {subLabel && (
                    <text
                      x={midX}
                      y={rowY + 15}
                      textAnchor="middle"
                      fontSize={11}
                      fill={step.targetFlowName ? 'var(--primary)' : step.hasMissingLink ? 'var(--destructive)' : 'var(--muted-foreground)'}
                    >
                      {truncate(subLabel, Math.max(20, Math.floor((spanWidth - 20) / 6.5)))}
                    </text>
                  )}
                </g>
              </g>
            )
          })}
        </g>
      </svg>

      {selectedActor && renderActorOverlay && (() => {
        const ax = selectedActorIdx * COL_STEP
        return renderActorOverlay(selectedActor, {
          left: ax * zoom + pan.x,
          top: TOP_Y * zoom + pan.y,
          width: ACTOR_W * zoom,
          height: ACTOR_H * zoom,
          canvasWidth: canvasSize.width,
          canvasHeight: canvasSize.height,
        })
      })()}

      {selectedStep && renderStepOverlay && (() => {
        const fromIdx = actorIndex.get(selectedStep.fromActorId) ?? 0
        const toIdx = actorIndex.get(selectedStep.toActorId) ?? fromIdx
        const fromX = colCenterX(fromIdx)
        const toX = colCenterX(toIdx)
        const minX = Math.min(fromX, toX)
        const maxX = Math.max(fromX, toX)
        const rowY = START_ROW_Y + selectedStepIndex * ROW_H
        return renderStepOverlay(selectedStep, {
          left: minX * zoom + pan.x,
          top: (rowY - 22) * zoom + pan.y,
          width: Math.max((maxX - minX) * zoom, 160 * zoom),
          height: 44 * zoom,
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
