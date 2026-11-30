import * as React from "react"
import { cn } from "cn"

export const ISSUE_DND_MIME = "application/x-project-issue"

function readDraggedIssueId(dataTransfer: DataTransfer | null): string | null {
  if (!dataTransfer) return null
  const custom = dataTransfer.getData(ISSUE_DND_MIME)
  if (custom) return custom
  const plain = dataTransfer.getData("text/plain")
  return plain || null
}

function DraggableIssueSurface({
  issueId,
  disabled = false,
  className,
  onDragStart,
  onDragEnd,
  ...props
}: React.ComponentProps<"div"> & {
  issueId: string
  disabled?: boolean
}) {
  const [dragging, setDragging] = React.useState(false)

  return (
    <div
      data-slot="draggable-issue"
      draggable={!disabled}
      onDragStart={event => {
        if (disabled) {
          event.preventDefault()
          return
        }
        event.dataTransfer.setData(ISSUE_DND_MIME, issueId)
        event.dataTransfer.setData("text/plain", issueId)
        event.dataTransfer.effectAllowed = "move"
        setDragging(true)
        onDragStart?.(event)
      }}
      onDragEnd={event => {
        setDragging(false)
        onDragEnd?.(event)
      }}
      className={cn(dragging && "opacity-50", className)}
      {...props}
    />
  )
}

function IssueDropZone({
  onDropIssue,
  disabled = false,
  className,
  activeClassName,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  onDropIssue: (issueId: string) => void
  disabled?: boolean
  activeClassName?: string
}) {
  const dragDepthRef = React.useRef(0)
  const [active, setActive] = React.useState(false)

  return (
    <div
      data-slot="issue-drop-zone"
      data-drag-active={active ? "true" : undefined}
      onDragEnter={event => {
        if (disabled) return
        event.preventDefault()
        dragDepthRef.current += 1
        if (dragDepthRef.current === 1) setActive(true)
      }}
      onDragOver={event => {
        if (disabled) return
        event.preventDefault()
        event.dataTransfer.dropEffect = "move"
      }}
      onDragLeave={() => {
        if (disabled) return
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
        if (dragDepthRef.current === 0) setActive(false)
      }}
      onDrop={event => {
        if (disabled) return
        event.preventDefault()
        dragDepthRef.current = 0
        setActive(false)
        const issueId = readDraggedIssueId(event.dataTransfer)
        if (issueId) onDropIssue(issueId)
      }}
      className={cn(
        "transition-colors duration-150",
        active && (activeClassName ?? "ring-2 ring-primary/35 bg-selected/50"),
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export { DraggableIssueSurface, IssueDropZone }
