import { Bell, Circle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { SidebarMenuBadge, SidebarMenuButton, SidebarMenuLabel, useSidebar } from '@/components/ui/sidebar'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import type { AppNotification } from '../models/portal.model'
import { formatRelativeTime } from '../utils/comments.utils'
import { notificationMessage } from '../utils/notification-message.utils'
import { EmptyView, ErrorView, LoadingView } from './state.view'

type NotificationTab = 'general' | 'mentions' | 'unread'

// Mentions are the comments that name this person. Unread is what has not been opened yet.
function inTab(notification: AppNotification, tab: NotificationTab): boolean {
  if (tab === 'mentions') return notification.kind === 'comment_mention'
  if (tab === 'unread') return notification.readAt === null
  return true
}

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
  const [tab, setTab] = useState<NotificationTab>('general')
  const { isMobile } = useSidebar()
  const unreadCount = inbox.data?.unreadCount ?? 0
  const unreadLabel = unreadCount > 99 ? '99+' : String(unreadCount)
  const unreadAria = unreadCount ? t('notif.unread', { count: unreadCount }) : t('notif.title')
  const failedReadId = vm.notifications.markRead.variables
  const busy = vm.notifications.markRead.isPending || vm.notifications.markAllRead.isPending
  const shown = (inbox.data?.notifications ?? []).filter((notification) => inTab(notification, tab))
  const changeOpen = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) void inbox.refetch()
  }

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
        className="w-96 max-w-[calc(100vw-3rem)] p-0"
        data-testid="portal-notifications-menu"
      >
        <ProjectStack className="gap-3 px-4 pt-4 pb-2">
          <ProjectRow className="justify-between gap-2">
            <ProjectText className="text-base/6 font-medium text-foreground">{t('notif.title')}</ProjectText>
            {unreadCount > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 cursor-pointer px-2 text-sm"
                disabled={vm.notifications.markAllRead.isPending}
                onClick={() => vm.notifications.markAllRead.mutate()}
                data-testid="notifications-mark-all-read"
              >
                {t('notif.markAllRead')}
              </Button>
            )}
          </ProjectRow>
          <Tabs value={tab} onValueChange={(value) => setTab(value as NotificationTab)}>
            <TabsList variant="default" className="grid w-full grid-cols-3">
              <TabsTrigger value="general" data-testid="notifications-tab-general">
                {t('notif.tabGeneral')}
              </TabsTrigger>
              <TabsTrigger value="mentions" data-testid="notifications-tab-mentions">
                {t('notif.tabMentions')}
              </TabsTrigger>
              <TabsTrigger value="unread" data-testid="notifications-tab-unread">
                {unreadCount > 0 ? t('notif.tabUnreadCount', { count: unreadCount }) : t('notif.tabUnread')}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </ProjectStack>

        <ScrollArea viewportClassName="max-h-[min(28rem,calc(100vh-10rem))]">
          <ProjectStack className="gap-2 px-3 pb-3">
            {inbox.isPending && <LoadingView />}
            {inbox.error && <ErrorView error={inbox.error} retry={() => void inbox.refetch()} />}
            {!inbox.isPending && !inbox.error && shown.length === 0 && (
              <EmptyView title={t('notif.emptyTitle')} description={t('notif.emptyDescription')} testId="notifications-empty-state" />
            )}
            {shown.map((notification) => {
              const message = notificationMessage(t, notification)
              const actor = typeof notification.data?.actor === 'string' ? notification.data.actor : ''
              // The actor leads the sentence, so the name is set in bold and the rest stays regular.
              const lead = actor && message.startsWith(actor) ? actor : ''
              const preview = typeof notification.data?.preview === 'string' ? notification.data.preview : ''
              const unread = notification.readAt === null
              return (
                <ProjectRow
                  key={notification.id}
                  className="items-start gap-3 rounded-lg border border-border bg-card p-3"
                  data-testid={`notification-item-${notification.id}`}
                >
                  <Avatar name={actor || t('notif.actorFallback')} size="md" />
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto min-w-0 flex-1 flex-col items-start gap-2 whitespace-normal p-0 text-left font-normal hover:bg-transparent"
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
                  <ProjectRow className="shrink-0 items-start gap-2">
                    {unread && <ProjectText className="mt-2 size-1.5 rounded-full bg-primary" aria-label={t('notif.new')} />}
                    {unread ? (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7 cursor-pointer text-muted-foreground"
                            aria-label={t('notif.markRead')}
                            disabled={busy}
                            onClick={() => vm.notifications.markRead.mutate(notification.id)}
                            data-testid={`notification-mark-read-${notification.id}`}
                          >
                            <Circle className="size-3.5" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{t('notif.markRead')}</TooltipContent>
                      </Tooltip>
                    ) : (
                      <ProjectRow className="size-7" aria-hidden />
                    )}
                  </ProjectRow>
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
      </PopoverContent>
    </Popover>
  )
}
