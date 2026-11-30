import { cn } from 'cn'
import { AtSign, ChevronDown, ChevronUp, Ellipsis } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { CommentItem, CommentReplies } from '@/components/ui/comment-thread'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Textarea } from '@/components/ui/textarea'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import type { CommentTargetKind, MemberOption, PlanningComment } from '../models/portal.model'
import {
  applyMention,
  findMentionQuery,
  formatRelativeTime,
  mentionedMemberIds,
  splitMentions,
  suggestMembers,
} from '../utils/comments.utils'
import { extractMentionHandle } from '../utils/realtime-events.utils'

// Threads with many replies open collapsed so the discussion stays scannable.
const COLLAPSE_AFTER = 3

const authorOf = (comment: PlanningComment) => comment.authorName?.trim() || comment.authorEmail

function CommentBody({ body }: { body: string }) {
  return (
    // Softer than the author's name, which stays medium weight in the darkest color, so the two read apart at a glance.
    <FieldDescription className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/75">
      {splitMentions(body).map((part, index) =>
        part.mention ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: text parts of one comment, in order
          <ProjectText key={index} className="font-medium text-primary">
            {part.text}
          </ProjectText>
        ) : (
          part.text
        ),
      )}
    </FieldDescription>
  )
}

function CommentComposer({
  vm,
  targetKind,
  targetId,
  members,
  authorName,
  parent,
  initialBody = '',
  onDone,
}: {
  vm: ProjectsViewModel
  targetKind: CommentTargetKind
  targetId: string
  members: MemberOption[]
  authorName: string
  // Set when this composer answers a thread; it then opens focused and can be cancelled.
  parent?: PlanningComment
  initialBody?: string
  onDone?: () => void
}) {
  const { t } = useTranslation()
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const [body, setBody] = useState(initialBody)
  const [isDecision, setIsDecision] = useState(false)
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null)
  const [active, setActive] = useState(0)

  const suggestions = useMemo(() => (mention ? suggestMembers(members, mention.query, 20) : []), [members, mention])
  const pickerOpen = suggestions.length > 0

  const syncMention = (text: string, caret: number) => {
    setMention(findMentionQuery(text, caret))
    setActive(0)
  }

  const placeCaret = (position: number) =>
    requestAnimationFrame(() => {
      textareaRef.current?.focus()
      textareaRef.current?.setSelectionRange(position, position)
    })

  const pick = (member: MemberOption) => {
    const textarea = textareaRef.current
    if (!mention || !textarea) return
    const next = applyMention(body, mention.start, textarea.selectionStart, extractMentionHandle(member.email))
    setBody(next.text)
    setMention(null)
    placeCaret(next.caret)
  }

  // The @ button types an @ at the caret, with a space before it when needed, and opens the picker.
  const startMention = () => {
    const textarea = textareaRef.current
    const caret = textarea ? textarea.selectionStart : body.length
    const before = body.slice(0, caret)
    const insert = before === '' || /\s$/.test(before) ? '@' : ' @'
    const next = `${before}${insert}${body.slice(caret)}`
    setBody(next)
    syncMention(next, caret + insert.length)
    placeCaret(caret + insert.length)
  }

  const submit = () => {
    const trimmed = body.trim()
    if (!trimmed || vm.addIssueComment.isPending) return
    const mentionIds = mentionedMemberIds(trimmed, members)
    vm.addIssueComment.mutate(
      {
        targetKind,
        targetId,
        input: {
          body: trimmed,
          ...(parent ? { parentId: parent.id } : {}),
          ...(vm.isPm && isDecision && !parent ? { isDecision: true } : {}),
          ...(mentionIds.length > 0 ? { mentionIds } : {}),
        },
      },
      {
        onSuccess: () => {
          setBody('')
          setIsDecision(false)
          onDone?.()
        },
      },
    )
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (pickerOpen) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const step = event.key === 'ArrowDown' ? 1 : -1
        setActive((current) => (current + step + suggestions.length) % suggestions.length)
        return
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault()
        pick(suggestions[active])
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setMention(null)
        return
      }
    }
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault()
      submit()
      return
    }
    if (event.key === 'Escape' && parent) {
      event.preventDefault()
      onDone?.()
    }
  }

  return (
    <CommentItem avatar={<Avatar name={authorName} size={parent ? 'sm' : 'md'} />}>
      <ProjectStack className="min-w-0 rounded-lg border border-input bg-card transition-[border-color] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
        <Popover
          open={pickerOpen}
          onOpenChange={(open) => {
            if (!open) setMention(null)
          }}
        >
          <PopoverAnchor asChild>
            <Textarea
              ref={textareaRef}
              rows={parent ? 1 : 2}
              autoFocus={!!parent}
              value={body}
              onChange={(event) => {
                setBody(event.target.value)
                syncMention(event.target.value, event.target.selectionStart)
              }}
              onSelect={(event) => syncMention(event.currentTarget.value, event.currentTarget.selectionStart)}
              onKeyDown={onKeyDown}
              placeholder={
                parent ? t('projects.comments.replyPlaceholder', { author: authorOf(parent) }) : t('projects.comments.placeholder')
              }
              role="combobox"
              aria-expanded={pickerOpen}
              aria-autocomplete="list"
              className={cn(
                'resize-none rounded-b-none border-0 bg-transparent shadow-none focus-visible:ring-0 dark:bg-transparent',
                parent ? 'min-h-10' : 'min-h-16',
              )}
              data-testid={parent ? `project-comment-reply-input-${parent.id}` : 'project-comment-input'}
            />
          </PopoverAnchor>
          <PopoverContent
            align="start"
            className="w-72 p-1"
            onOpenAutoFocus={(event) => event.preventDefault()}
            onCloseAutoFocus={(event) => event.preventDefault()}
            data-testid="project-comment-mention-list"
          >
            <ScrollArea viewportClassName="max-h-48">
              <ProjectStack role="listbox" aria-label={t('projects.comments.mentionListLabel')} className="gap-0.5">
                {suggestions.map((member, index) => (
                  <Button
                    key={member.id}
                    type="button"
                    variant="ghost"
                    role="option"
                    aria-selected={index === active}
                    className={cn('h-auto w-full cursor-pointer justify-start gap-2 px-2 py-1.5', index === active && 'bg-accent')}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => pick(member)}
                  >
                    <Avatar name={member.email} size="sm" />
                    <ProjectStack className="min-w-0 items-start">
                      <ProjectText className="font-medium text-foreground">{`@${extractMentionHandle(member.email)}`}</ProjectText>
                      <ProjectText className="max-w-full truncate text-xs text-muted-foreground">{member.email}</ProjectText>
                    </ProjectStack>
                  </Button>
                ))}
              </ProjectStack>
            </ScrollArea>
          </PopoverContent>
        </Popover>

        <ProjectRow className="min-w-0 flex-wrap gap-1 px-2 pb-2">
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="size-7 cursor-pointer text-muted-foreground"
            onClick={startMention}
            aria-label={t('projects.comments.mentionListLabel')}
            data-testid="project-comment-mention-button"
          >
            <AtSign className="size-4" />
          </Button>
          {vm.isPm && !parent && (
            <ProjectRow className="gap-1.5 px-1">
              <Checkbox
                id={`project-comment-decision-${targetId}`}
                checked={isDecision}
                onCheckedChange={(checked) => setIsDecision(checked === true)}
              />
              <FieldLabel htmlFor={`project-comment-decision-${targetId}`} className="text-xs font-normal">
                {t('projects.comments.markDecision')}
              </FieldLabel>
            </ProjectRow>
          )}
          <ProjectRow className="ml-auto gap-2">
            <ProjectText className="hidden text-xs text-muted-foreground sm:inline">{t('projects.comments.sendHint')}</ProjectText>
            {parent && (
              <Button size="sm" variant="ghost" className="h-7 cursor-pointer text-xs" onClick={onDone}>
                {t('common.cancel')}
              </Button>
            )}
            <Button
              size="sm"
              className="h-7 cursor-pointer text-xs"
              disabled={!body.trim() || vm.addIssueComment.isPending}
              onClick={submit}
              data-testid={parent ? `project-comment-reply-submit-${parent.id}` : 'project-comment-submit'}
            >
              {vm.addIssueComment.isPending
                ? t('common.sending')
                : parent
                  ? t('projects.comments.replyAction')
                  : t('projects.comments.postAction')}
            </Button>
          </ProjectRow>
        </ProjectRow>
      </ProjectStack>
    </CommentItem>
  )
}

function CommentHeader({ comment, locale, menu }: { comment: PlanningComment; locale: string; menu?: ReactNode }) {
  const { t } = useTranslation()
  return (
    <ProjectRow className="min-w-0 flex-wrap gap-x-2 gap-y-1">
      <ProjectText className="font-medium text-foreground">{authorOf(comment)}</ProjectText>
      <ProjectText className="text-xs text-muted-foreground" title={new Date(comment.createdAt).toLocaleString(locale)}>
        {formatRelativeTime(comment.createdAt, locale)}
      </ProjectText>
      {comment.isDecision && <Badge variant="outline">{t('projects.comments.decisionBadge')}</Badge>}
      {comment.resolvedAt && <Badge variant="secondary">{t('projects.comments.resolvedBadge')}</Badge>}
      {menu}
    </ProjectRow>
  )
}

export function IssueCommentsSection({
  vm,
  targetKind,
  targetId,
  members,
  commentsQuery,
  showTitle = true,
}: {
  vm: ProjectsViewModel
  targetKind: CommentTargetKind
  targetId: string
  members: MemberOption[]
  commentsQuery?: { data?: PlanningComment[]; isPending: boolean; error: Error | null }
  // Off when a surrounding tab already names the discussion.
  showTitle?: boolean
}) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'id' ? 'id-ID' : 'en-US'
  // The thread being answered, and the @handle to start the reply with when it answers a reply.
  const [replying, setReplying] = useState<{ rootId: string; mention: string } | null>(null)
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const query = commentsQuery ?? vm.selectedIssueComments
  const comments = query.data ?? []
  const me = members.find((member) => member.id === vm.currentUserId)?.email ?? '?'

  const threads = useMemo(() => {
    const repliesByParent = new Map<string, PlanningComment[]>()
    const roots: PlanningComment[] = []
    for (const comment of comments) {
      if (comment.parentId) {
        const list = repliesByParent.get(comment.parentId) ?? []
        list.push(comment)
        repliesByParent.set(comment.parentId, list)
      } else {
        roots.push(comment)
      }
    }
    return roots.map((root) => ({ root, replies: repliesByParent.get(root.id) ?? [] }))
  }, [comments])

  const openReply = (rootId: string, answering?: PlanningComment) => {
    setExpanded((current) => ({ ...current, [rootId]: true }))
    setReplying({ rootId, mention: answering ? `@${extractMentionHandle(answering.authorEmail)} ` : '' })
  }

  const actionClass = 'h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground hover:text-foreground'

  return (
    <ProjectStack className="gap-4" data-testid="project-issue-comments">
      {showTitle && (
        <ProjectRow className="gap-2">
          <ProjectText className="text-base font-medium text-foreground">{t('projects.comments.title')}</ProjectText>
          <Badge variant="secondary">{comments.length}</Badge>
        </ProjectRow>
      )}

      {vm.canEdit && (
        <CommentComposer key={targetId} vm={vm} targetKind={targetKind} targetId={targetId} members={members} authorName={me} />
      )}
      {vm.addIssueComment.error && <FieldError>{vm.addIssueComment.error.message}</FieldError>}
      {vm.resolveIssueComment.error && <FieldError>{vm.resolveIssueComment.error.message}</FieldError>}

      <Separator />

      {query.isPending ? (
        <FieldDescription>{t('common.loadingEllipsis')}</FieldDescription>
      ) : query.error ? (
        <FieldError>{query.error.message}</FieldError>
      ) : threads.length === 0 ? (
        <FieldDescription>{t('projects.comments.empty')}</FieldDescription>
      ) : (
        <ProjectStack className="gap-6">
          {threads.map(({ root, replies }) => {
            const open = expanded[root.id] ?? replies.length <= COLLAPSE_AFTER
            const answering = replying?.rootId === root.id && vm.canEdit
            const showReplies = (open && replies.length > 0) || answering
            const canResolve = vm.canEdit && !root.resolvedAt
            return (
              <ProjectStack key={root.id} data-testid={`project-comment-${root.id}`}>
                <CommentItem avatar={<Avatar name={authorOf(root)} />} threaded={showReplies}>
                  <CommentHeader
                    comment={root}
                    locale={locale}
                    menu={
                      canResolve && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-6 cursor-pointer text-muted-foreground"
                              aria-label={t('projects.comments.moreActions')}
                              data-testid={`project-comment-menu-${root.id}`}
                            >
                              <Ellipsis className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start">
                            <DropdownMenuItem
                              disabled={vm.resolveIssueComment.isPending}
                              onSelect={() => vm.resolveIssueComment.mutate({ commentId: root.id, targetKind, targetId })}
                              data-testid={`project-comment-resolve-${root.id}`}
                            >
                              {t('projects.comments.resolveAction')}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )
                    }
                  />
                  <CommentBody body={root.body} />
                  <ProjectRow className="-ml-2 gap-0.5">
                    {vm.canEdit && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className={actionClass}
                        onClick={() => openReply(root.id)}
                        data-testid={`project-comment-reply-${root.id}`}
                      >
                        {t('projects.comments.replyAction')}
                      </Button>
                    )}
                    {replies.length > 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className={actionClass}
                        aria-expanded={open}
                        onClick={() => setExpanded((current) => ({ ...current, [root.id]: !open }))}
                        data-testid={`project-comment-toggle-${root.id}`}
                      >
                        {t('projects.comments.replyCount', { count: replies.length })}
                        {open ? <ChevronUp className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                      </Button>
                    )}
                  </ProjectRow>
                </CommentItem>

                {showReplies && (
                  <CommentReplies>
                    {open &&
                      replies.map((reply) => (
                        <CommentItem
                          key={reply.id}
                          avatar={<Avatar name={authorOf(reply)} size="sm" />}
                          data-testid={`project-comment-${reply.id}`}
                        >
                          <CommentHeader comment={reply} locale={locale} />
                          <CommentBody body={reply.body} />
                          {vm.canEdit && (
                            <ProjectRow className="-ml-2">
                              <Button size="sm" variant="ghost" className={actionClass} onClick={() => openReply(root.id, reply)}>
                                {t('projects.comments.replyAction')}
                              </Button>
                            </ProjectRow>
                          )}
                        </CommentItem>
                      ))}
                    {answering && replying && (
                      <CommentComposer
                        key={`${root.id}:${replying.mention}`}
                        vm={vm}
                        targetKind={targetKind}
                        targetId={targetId}
                        members={members}
                        authorName={me}
                        parent={root}
                        initialBody={replying.mention}
                        onDone={() => setReplying(null)}
                      />
                    )}
                  </CommentReplies>
                )}
              </ProjectStack>
            )
          })}
        </ProjectStack>
      )}
    </ProjectStack>
  )
}
