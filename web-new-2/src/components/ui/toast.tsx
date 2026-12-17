import { cn } from 'cn'
import { Bell, CircleAlert, CircleCheck, X } from 'lucide-react'
import { Toast as ToastPrimitive } from 'radix-ui'
import * as React from 'react'
import { toneText } from '@/components/ui/tone'

type ToastKind = 'success' | 'error' | 'notification'

interface ToastItem {
  id: number
  kind: ToastKind
  message: string
  // A notification toast opens what it is about when clicked.
  onOpen?: () => void
}

// A tiny store so any code, including the query client and the realtime socket outside React, can raise a toast.
const MAX_ITEMS = 6
const STACK_VISIBLE = 3
const STACK_OFFSET = 10
const GAP = 8
const DURATION: Record<ToastKind, number> = { success: 4000, notification: 6000, error: 7000 }

let items: ToastItem[] = []
let nextId = 1
const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function push(kind: ToastKind, message: string, onOpen?: () => void) {
  const text = message.trim()
  if (!text) return
  // The same message twice in a row, such as a retried request failing again, shows once.
  if (items.some((item) => item.kind === kind && item.message === text)) return
  items = [...items, { id: nextId++, kind, message: text, onOpen }].slice(-MAX_ITEMS)
  emit()
}

function dismiss(id: number) {
  items = items.filter((item) => item.id !== id)
  emit()
}

const toast = {
  success: (message: string) => push('success', message),
  error: (message: string) => push('error', message),
  notify: (message: string, options: { onOpen?: () => void } = {}) => push('notification', message, options.onOpen),
}

function useToasts(): ToastItem[] {
  return React.useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => items,
    () => items,
  )
}

const ICON: Record<ToastKind, { icon: typeof Bell; className: string }> = {
  success: { icon: CircleCheck, className: toneText.green },
  error: { icon: CircleAlert, className: toneText.red },
  notification: { icon: Bell, className: toneText.blue },
}

// Toasts stack like cards: the newest in front, older ones peeking out behind it. Hovering or focusing the stack fans it
// out into a list, and Radix pauses every timer while it is open.
function Toaster({ closeLabel, regionLabel }: { closeLabel: string; regionLabel: string }) {
  const toasts = useToasts()
  const [hovered, setHovered] = React.useState(false)
  const expanded = hovered && toasts.length > 0
  const viewportRef = React.useRef<HTMLOListElement>(null)
  // Radix portals each toast into the viewport, so in React's tree a toast is not inside the viewport and the viewport
  // never hears its mouse events. Each toast reports hover itself; leaving counts only when the pointer leaves the stack.
  const stayOpen = () => setHovered(true)
  const leave = (event: React.MouseEvent | React.FocusEvent) => {
    const next = event.relatedTarget
    if (!(next instanceof Node) || !viewportRef.current?.contains(next)) setHovered(false)
  }
  const [heights, setHeights] = React.useState<Record<number, number>>({})

  const measure = React.useCallback((id: number, node: HTMLElement | null) => {
    if (!node) return
    // scrollHeight is the natural height even while a stacked toast is clipped to the front one.
    const height = node.scrollHeight
    setHeights((current) => (current[id] === height ? current : { ...current, [id]: height }))
  }, [])

  const newestFirst = [...toasts].reverse()
  const frontHeight = heights[newestFirst[0]?.id] ?? 56
  let expandedTop = 0
  const offsets = newestFirst.map((item) => {
    const top = expandedTop
    expandedTop += (heights[item.id] ?? 56) + GAP
    return top
  })
  const stackHeight =
    newestFirst.length === 0
      ? 0
      : expanded
        ? expandedTop - GAP
        : frontHeight + Math.min(newestFirst.length - 1, STACK_VISIBLE - 1) * STACK_OFFSET

  return (
    <ToastPrimitive.Provider swipeDirection="right" label={regionLabel}>
      {newestFirst.map((item, index) => {
        const { icon: Icon, className: iconClass } = ICON[item.kind]
        const hidden = !expanded && index >= STACK_VISIBLE
        // Radix sets the swipe offset as a CSS variable; it leads the transform so a swiped toast follows the pointer.
        const swipe = 'translateX(var(--radix-toast-swipe-move-x, 0px))'
        const transform = expanded
          ? `${swipe} translateY(${offsets[index]}px)`
          : `${swipe} translateY(${index * STACK_OFFSET}px) scale(${1 - index * 0.05})`
        return (
          <ToastPrimitive.Root
            key={item.id}
            ref={(node) => measure(item.id, node)}
            duration={DURATION[item.kind]}
            type={item.kind === 'error' ? 'foreground' : 'background'}
            onOpenChange={(open) => {
              if (!open) dismiss(item.id)
            }}
            onMouseEnter={stayOpen}
            onMouseLeave={leave}
            onFocus={stayOpen}
            onBlur={leave}
            data-slot="toast"
            data-kind={item.kind}
            data-front={index === 0 || undefined}
            data-peek={(!expanded && index > 0) || undefined}
            style={{
              transform,
              zIndex: 100 - index,
              opacity: hidden ? 0 : 1,
              pointerEvents: hidden ? 'none' : undefined,
              // Collapsed, the toasts behind take the front one's height so their edges peek out below it.
              height: !expanded && index > 0 ? frontHeight : undefined,
            }}
            className={cn(
              'absolute inset-x-0 top-0 flex origin-top items-start gap-2 overflow-hidden rounded-lg border border-border bg-popover p-3 pr-2 text-sm text-popover-foreground shadow-lg',
              'transition-[transform,opacity,height] duration-200 ease-out',
              // A toast peeking out behind the front one shows only its edge, not its text.
              'data-[peek]:[&>*]:opacity-0 [&>*]:transition-opacity [&>*]:duration-150',
              'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-top-2',
              'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:duration-150',
              'data-[swipe=move]:transition-none data-[swipe=end]:animate-out data-[swipe=end]:fade-out-0',
            )}
          >
            <Icon className={cn('mt-0.5 size-4 shrink-0', iconClass)} aria-hidden />
            {item.onOpen ? (
              <ToastPrimitive.Action asChild altText={item.message}>
                <button
                  type="button"
                  onClick={() => {
                    item.onOpen?.()
                    dismiss(item.id)
                  }}
                  className="min-w-0 flex-1 cursor-pointer break-words rounded-sm text-left leading-snug outline-none hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50"
                >
                  {item.message}
                </button>
              </ToastPrimitive.Action>
            ) : (
              <ToastPrimitive.Description className="min-w-0 flex-1 break-words leading-snug">{item.message}</ToastPrimitive.Description>
            )}
            <ToastPrimitive.Close
              aria-label={closeLabel}
              className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50"
            >
              <X className="size-3.5" />
            </ToastPrimitive.Close>
          </ToastPrimitive.Root>
        )
      })}
      <ToastPrimitive.Viewport
        ref={viewportRef}
        // The gaps between expanded toasts belong to the viewport itself, so leaving through a gap closes the stack too.
        onMouseLeave={leave}
        style={{ height: stackHeight }}
        // pointer-events-auto keeps toasts clickable while a modal dialog has turned pointer events off everywhere else.
        className="pointer-events-auto fixed right-4 top-4 z-[100] m-0 w-[min(24rem,calc(100vw-2rem))] list-none p-0 outline-none transition-[height] duration-200"
      />
    </ToastPrimitive.Provider>
  )
}

export { Toaster, toast }
