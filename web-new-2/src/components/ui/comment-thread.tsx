import * as React from "react"
import { cn } from "cn"

// A comment: avatar on the left, content on the right. With `threaded`, a line runs down from the avatar to the
// replies below it.
function CommentItem({
  avatar,
  threaded = false,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & { avatar: React.ReactNode; threaded?: boolean }) {
  return (
    <div data-slot="comment-item" className={cn("relative flex items-start gap-3", className)} {...props}>
      {threaded && <span aria-hidden className="absolute bottom-0 left-4 top-10 border-l border-border" />}
      {avatar}
      <div className="flex min-w-0 flex-1 flex-col gap-1">{children}</div>
    </div>
  )
}

// The replies of a comment. Each child hangs off the parent's line with a rounded elbow into its avatar.
function CommentReplies({ className, children, ...props }: React.ComponentProps<"div">) {
  const items = React.Children.toArray(children).filter(Boolean)
  return (
    <div data-slot="comment-replies" className={cn("ml-4 flex flex-col", className)} {...props}>
      {items.map((child, index) => (
        <div key={index} className="relative pl-7 pt-4">
          {index < items.length - 1 && <span aria-hidden className="absolute bottom-0 left-0 top-0 border-l border-border" />}
          <span aria-hidden className="absolute left-0 top-0 h-[1.875rem] w-5 rounded-bl-xl border-b border-l border-border" />
          {child}
        </div>
      ))}
    </div>
  )
}

export { CommentItem, CommentReplies }
