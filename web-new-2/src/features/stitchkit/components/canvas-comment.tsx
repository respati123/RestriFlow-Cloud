import { cn } from 'cn'
import { ArrowUp, Check, MoreHorizontal } from 'lucide-react'
import { type CSSProperties, useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import type { Camera } from '@/components/ui/design-canvas'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import type { Point, StitchkitEditorModel } from '../hooks/use-stitchkit-editor'

// Where a box sits on the canvas: at the point, in canvas units, that moves with the camera. Null: the default spot at the top.
export function anchorStyle(at: Point | null, camera: Camera): CSSProperties | undefined {
  return at ? { left: camera.x + at.x * camera.zoom, top: camera.y + at.y * camera.zoom } : undefined
}

// A line of text typed on the canvas, such as a comment or a redesign request. Enter sends, Escape closes.
export function CanvasComposer({
  testId,
  placeholder,
  onSend,
  onClose,
  style,
}: {
  testId: string
  placeholder: string
  onSend: (text: string) => void
  onClose: () => void
  style?: CSSProperties
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState('')
  // Focus on open, without an effect: the callback ref runs once per mount.
  const focus = useCallback((el: HTMLInputElement | null) => el?.focus(), [])
  const send = () => {
    if (!draft.trim()) return
    onSend(draft.trim())
    setDraft('')
  }
  return (
    <ProjectRow
      className="absolute top-3 left-1/2 z-20 w-[min(28rem,calc(100%-2rem))] -translate-x-1/2 items-center gap-2 rounded-full border border-border bg-popover py-1 pr-1 pl-4 shadow-md"
      style={style}
      data-testid={testId}
    >
      <Input
        ref={focus}
        aria-label={placeholder}
        placeholder={placeholder}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            onClose()
          } else if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            send()
          }
        }}
        className="h-8 min-w-0 flex-1 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
        data-testid={`${testId}-input`}
      />
      <Button
        type="button"
        size="icon-sm"
        className="rounded-full"
        aria-label={t('stitchkit.canvasComment.send')}
        disabled={!draft.trim()}
        onClick={send}
        data-testid={`${testId}-submit`}
      >
        <ArrowUp />
      </Button>
    </ProjectRow>
  )
}

// The comment just sent: only the author's avatar until it is hovered or focused, then the full card.
// Check resolves it; the menu opens it in the Comments panel.
export function CommentBubble({ model }: { model: StitchkitEditorModel }) {
  const { t } = useTranslation()
  const comment = model.bubbleId ? model.commentPins.comments.find((c) => c.id === model.bubbleId) : undefined
  if (!comment) return null
  const at = model.bubbleAt
  return (
    <ProjectStack
      className={cn('group absolute z-20 items-center', at ? '-translate-x-1/2 -translate-y-1/2' : 'top-14 left-1/2 -translate-x-1/2')}
      style={anchorStyle(at, model.camera)}
      data-testid="stitchkit-bubble"
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-auto rounded-full p-0"
        aria-label={comment.author.name}
        data-testid="stitchkit-bubble-avatar"
      >
        <Avatar name={comment.author.name} size="sm" />
      </Button>
      {/* The padding keeps the card open while the pointer moves from the avatar to it. */}
      <ProjectStack className="absolute top-full hidden w-72 pt-2 group-focus-within:flex group-hover:flex">
        <ProjectStack className="gap-2 rounded-xl border border-border bg-popover p-3 shadow-lg">
          <ProjectRow className="items-center justify-between gap-2">
            <ProjectRow className="min-w-0 items-center gap-2">
              <ProjectText className="truncate text-sm/5 font-medium">{comment.author.name}</ProjectText>
              <ProjectText className="shrink-0 text-xs/4 text-muted-foreground">
                {new Date(comment.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </ProjectText>
            </ProjectRow>
            <ProjectRow className="shrink-0 items-center">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={t('stitchkit.canvasComment.more')}>
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => model.openRedesign(comment.id)}>{t('stitchkit.redesign.start')}</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => model.setBubbleId(null)}>{t('stitchkit.canvasComment.close')}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('stitchkit.canvasComment.resolve')}
                disabled={comment.status !== 'open'}
                onClick={() => void model.resolveComment(comment.id)}
                data-testid="stitchkit-bubble-resolve"
              >
                <Check />
              </Button>
            </ProjectRow>
          </ProjectRow>
          <ProjectText className="text-sm/5 whitespace-pre-wrap">{comment.body}</ProjectText>
        </ProjectStack>
      </ProjectStack>
    </ProjectStack>
  )
}
