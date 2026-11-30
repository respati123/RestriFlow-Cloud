import { cn } from 'cn'
import { Bell, Circle, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { SidebarMenuBadge, SidebarMenuButton, SidebarMenuLabel, useSidebar } from '@/components/ui/sidebar'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { statusTone, toneChip } from '@/components/ui/tone'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import type { AppNotification } from '../models/portal.model'
import { formatRelativeTime } from '../utils/comments.utils'
import { notificationMessage } from '../utils/notification-message.utils'
import { EmptyView, ErrorView, LoadingView } from './state.view'

type NotificationTab = 'all' | 'mentions' | 'unread'

// Mentions are the comments that name this person. Unread is what has not been opened yet.
function inTab(notification: AppNotification, tab: NotificationTab): boolean {
  if (tab === 'mentions') return notification.kind === 'comment_mention'
  if (tab === 'unread') return notification.readAt === null
  return true
}

const text = (notification: AppNotification, key: string) =>
  typeof notification.data?.[key] === 'string' ? (notification.data[key] as string) : ''

export function NotificationsMenu({
  vm,
  onOpenNotification,
}: {
  vm: PortalViewModel
  onOpenNotification: (notification: AppNotification) => void
}) {
  const { t, i18n } = useTranslation()
  const locale = i18n.resolvedLanguage === 'id' ? 'id-ID' : 'en-US'
  const inbox = vm.notifications.inbox
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<NotificationTab>('all')
  const { isMobile } = useSidebar()
  const all = inbox.data?.notifications ?? []
  const unreadCount = inbox.data?.unreadCount ?? 0
  const unreadLabel = unreadCount > 99 ? '99+' : String(unreadCount)
  const unreadAria = unreadCount ? t('notif.unread', { count: unreadCount }) : t('notif.title')
  const failedReadId = vm.notifications.markRead.variables
  const busy = vm.notifications.markRead.isPending || vm.notifications.markAllRead.isPending
  const counts: Record<NotificationTab, number> = {
    all: all.length,
    mentions: all.filter((notification) => inTab(notification, 'mentions')).length,
    unread: unreadCount,
  }
  const shown = all.filter((notification) => inTab(notification, tab))
  const changeOpen = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) void inbox.refetch()
  }
  const tabs: Array<{ value: NotificationTab; label: string }> = [
    { value: 'all', label: t('notif.tabAll') },
    { value: 'mentions', label: t('notif.tabMentions') },
    { value: 'unread', label: t('notif.tabUnread') },
  ]

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger asChild>
        <SidebarMenuButton tooltip={unreadAria} aria-label={unreadAria} aria-expanded={open} data-testid="portal-notifications-trigger">
          <Bell aria-hidden="true" />
          <SidebarMenuLabel>{t('notif.title')}</SidebarMenuLabel>
        </SidebarMenuButton>
      </PopoverTrigger>
      {unreadCount > 0 && (
        <SidebarMenuBadge
          aria-hidden="true"
          className="right-2 rounded-full bg-destructive text-destructive-foreground group-data-[collapsible=icon]:top-0 group-data-[collapsible=icon]:right-0 group-data-[collapsible=icon]:flex group-data-[collapsible=icon]:h-4 group-data-[collapsible=icon]:min-w-4 group-data-[collapsible=icon]:px-1 group-data-[collapsible=icon]:text-xs/4"
        >
          {unreadLabel}
        </SidebarMenuBadge>
      )}
      <PopoverContent
        side={isMobile ? 'top' : 'right'}
        align={isMobile ? 'start' : 'end'}
        className="w-96 max-w-[calc(100vw-3rem)] gap-0 rounded-xl p-0 shadow-lg"
        data-testid="portal-notifications-menu"
      >
        <ProjectStack className="gap-3 px-4 pt-4 pb-3">
          <ProjectRow className="justify-between gap-2">
            <ProjectText className="text-base/6 font-medium text-foreground">{t('notif.title')}</ProjectText>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 cursor-pointer text-muted-foreground"
                  aria-label={t('notif.refresh')}
                  disabled={inbox.isFetching}
                  onClick={() => void inbox.refetch()}
                  data-testid="notifications-refresh"
                >
                  <RefreshCw className={cn('size-4', inbox.isFetching && 'animate-spin')} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>{t('notif.refresh')}</TooltipContent>
            </Tooltip>
          </ProjectRow>
          <Tabs value={tab} onValueChange={(value) => setTab(value as NotificationTab)}>
            <TabsList className="grid h-9 w-full grid-cols-3">
              {tabs.map((item) => (
                <TabsTrigger
                  key={item.value}
                  value={item.value}
                  className="cursor-pointer gap-1.5"
                  data-testid={`notifications-tab-${item.value}`}
                >
                  {item.label}
                  <Badge variant="secondary" className="h-4 min-w-4 rounded-sm px-1 text-xs/4 font-normal tabular-nums">
                    {counts[item.value]}
                  </Badge>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </ProjectStack>

        <ScrollArea viewportClassName="max-h-[min(28rem,calc(100vh-12rem))]">
          <ProjectStack className="gap-2 px-4 pb-3">
            {inbox.isPending && <LoadingView />}
            {inbox.error && <ErrorView error={inbox.error} retry={() => void inbox.refetch()} />}
            {!inbox.isPending && !inbox.error && shown.length === 0 && (
              <EmptyView title={t('notif.emptyTitle')} description={t('notif.emptyDescription')} testId="notifications-empty-state" />
            )}
            {shown.map((notification) => {
              const message = notificationMessage(t, notification)
              const actor = text(notification, 'actor')
              // The actor leads the sentence, so the name is set in bold and the rest stays regular.
              const lead = actor && message.startsWith(actor) ? actor : ''
              const preview = text(notification, 'preview')
              const key = text(notification, 'key')
              const status = notification.kind === 'issue_updated' ? text(notification, 'status') : ''
              const unread = notification.readAt === null
              return (
                <ProjectRow
                  key={notification.id}
                  className="items-start gap-3 rounded-lg border border-border bg-card p-3 shadow-xs transition-shadow hover:shadow-sm"
                  data-testid={`notification-item-${notification.id}`}
                >
                  <Avatar name={actor || t('notif.actorFallback')} size="sm" />
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto min-w-0 flex-1 flex-col items-start gap-1.5 whitespace-normal p-0 text-left font-normal hover:bg-transparent"
                    disabled={busy}
                    aria-label={t('notif.openItem', { message })}
                    onClick={async () => {
                      if (unread) {
                        try {
                          await vm.notifications.markRead.mutateAsync(notification.id)
                        } catch {
                          return
                        }
                      }
                      setOpen(false)
                      onOpenNotification(notification)
                    }}
                  >
                    <ProjectText className="w-full text-left text-sm/5 text-foreground">
                      {lead && <ProjectText className="font-medium">{lead}</ProjectText>}
                      {lead ? message.slice(lead.length) : message}
                    </ProjectText>
                    {(key || status) && (
                      <ProjectRow className="flex-wrap gap-1.5">
                        {key && (
                          <Badge variant="outline" className="font-mono text-xs/4 font-normal">
                            {key}
                          </Badge>
                        )}
                        {status && (
                          <Badge variant="secondary" className={cn('gap-1 text-xs/4 font-normal', toneChip[statusTone(status)])}>
                            <ProjectText className="size-1.5 rounded-full bg-current" aria-hidden />
                            {t(`projects.status.${status}`, { defaultValue: status })}
                          </Badge>
                        )}
                      </ProjectRow>
                    )}
                    {preview && (
                      <ProjectText className="w-full rounded-md bg-muted px-3 py-2 text-left text-sm/5 text-muted-foreground">
                        {preview}
                      </ProjectText>
                    )}
                    <ProjectText
                      className="text-xs/4 text-muted-foreground"
                      title={new Date(notification.createdAt).toLocaleString(locale)}
                    >
                      {formatRelativeTime(notification.createdAt, locale)}
                    </ProjectText>
                  </Button>
                  {unread ? (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 shrink-0 cursor-pointer text-primary"
                          aria-label={t('notif.markRead')}
                          disabled={busy}
                          onClick={() => vm.notifications.markRead.mutate(notification.id)}
                          data-testid={`notification-mark-read-${notification.id}`}
                        >
                          <Circle className="size-2.5 fill-current" />
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent>{t('notif.markRead')}</TooltipContent>
                    </Tooltip>
                  ) : (
                    <ProjectRow className="size-7 shrink-0" aria-hidden />
                  )}
                </ProjectRow>
              )
            })}
            {vm.notifications.markRead.error && failedReadId && (
              <ErrorView
                error={vm.notifications.markRead.error}
                retry={() => vm.notifications.markRead.mutate(failedReadId)}
                testId="notifications-read-error"
              />
            )}
            {vm.notifications.markAllRead.error && (
              <ErrorView
                error={vm.notifications.markAllRead.error}
                retry={() => vm.notifications.markAllRead.mutate()}
                testId="notifications-read-all-error"
              />
            )}
          </ProjectStack>
        </ScrollArea>

        <ProjectRow className="justify-between gap-2 border-t border-border px-4 py-3">
          <Button
            type="button"
            variant="link"
            className="h-auto cursor-pointer p-0 text-sm text-foreground underline underline-offset-4"
            disabled={unreadCount === 0 || vm.notifications.markAllRead.isPending}
            onClick={() => vm.notifications.markAllRead.mutate()}
            data-testid="notifications-mark-all-read"
          >
            {t('notif.markAllRead')}
          </Button>
          <ProjectText className="text-xs/4 text-muted-foreground tabular-nums">
            {t('notif.unreadShort', { count: unreadCount })}
          </ProjectText>
        </ProjectRow>
      </PopoverContent>
    </Popover>
  )
}
