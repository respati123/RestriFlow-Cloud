import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronDown,
  Database,
  FolderClosed,
  FolderKanban,
  GitCommitHorizontal,
  Layers,
  LayoutGrid,
  Library,
  type LucideIcon,
  Palette,
  Plus,
  ScrollText,
  Settings,
  TableProperties,
  UserCog,
  UserRound,
  Users,
  Waypoints,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ProductMark } from '@/components/product-mark'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { FieldDescription, FieldGroup } from '@/components/ui/field'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ProjectStack } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuLabel,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarSeparator,
  SidebarTrigger,
  useSidebar,
} from '@/components/ui/sidebar'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import type { AppNotification, WorkspaceSection } from '../models/portal.model'
import { LanguageSelect } from './language-select.view'
import { NotificationsMenu } from './notifications-menu.view'
import { ErrorView } from './state.view'

export function PortalSidebarTrigger({ placement, className }: { placement: 'desktop-header' | 'mobile-toolbar'; className?: string }) {
  const { t } = useTranslation()
  const { isMobile, openMobile, state } = useSidebar()
  const belongsHere = placement === 'mobile-toolbar' ? isMobile : !isMobile

  if (!belongsHere) return null

  return (
    <SidebarTrigger
      aria-label={t('sidebar.toggleNavigation')}
      aria-expanded={isMobile ? openMobile : state === 'expanded'}
      title={t('sidebar.toggleNavigation')}
      className={className}
      data-testid="portal-sidebar-trigger"
    />
  )
}

export function PortalSidebar({ vm }: { vm: PortalViewModel }) {
  const { t } = useTranslation()
  const { isMobile, state, toggleSidebar } = useSidebar()
  const [accountOpen, setAccountOpen] = useState(false)
  const workspace = vm.snapshot.data ?? vm.items.find((item) => item.id === vm.workspaceId)
  const canManageSettings = workspace?.role === 'owner'
  const globalSection =
    vm.tab === 'mcp-key' ||
    vm.tab === 'mcp-catalog' ||
    vm.tab === 'admin-mcp-keys' ||
    vm.tab === 'admin-users' ||
    vm.tab === 'admin-workspaces' ||
    vm.tab === 'admin-skills'
  const selectWorkspace = (id: string) => {
    vm.openWorkspace(id)
    if (isMobile) toggleSidebar()
  }
  const returnToWorkspaces = () => {
    selectWorkspace('')
  }
  const selectSection = (section: WorkspaceSection) => {
    vm.setTab(section)
    if (isMobile) toggleSidebar()
  }
  const openNotification = (notification: AppNotification) => {
    vm.openNotification(notification)
    if (isMobile) toggleSidebar()
  }

  return (
    <Sidebar collapsible="icon" data-testid="portal-sidebar">
      <SidebarHeader className="gap-0 p-0">
        <FieldGroup className="h-14 justify-center border-b border-sidebar-border px-2">
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                tooltip={t('auth.brandName')}
                aria-label={t('auth.brandName')}
                onClick={returnToWorkspaces}
                className="h-10 gap-2.5 px-2 group-data-[collapsible=icon]:justify-center"
                data-testid="portal-home-button"
              >
                <ProductMark className="size-7 rounded-md" />
                <SidebarMenuLabel className="text-sm/5 font-medium tracking-tight text-foreground">{t('auth.brandName')}</SidebarMenuLabel>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </FieldGroup>
        {workspace && (
          <FieldGroup className="border-b border-sidebar-border px-2 py-2 group-data-[collapsible=icon]:hidden">
            <WorkspaceSwitcher
              name={workspace.name}
              email={vm.me.data?.email}
              items={vm.items}
              currentId={workspace.id}
              onSelect={selectWorkspace}
              onCreate={() => vm.setCreateOpen(true)}
            />
          </FieldGroup>
        )}
      </SidebarHeader>

      <SidebarContent>
        {!vm.workspaceId ? (
          <>
            <SidebarGroup>
              <SidebarGroupLabel>{t('sidebar.menu')}</SidebarGroupLabel>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip={t('sidebar.allWorkspaces')}
                    aria-label={t('sidebar.allWorkspaces')}
                    isActive={!globalSection}
                    onClick={returnToWorkspaces}
                    data-testid="portal-workspaces-button"
                  >
                    <Layers aria-hidden="true" />
                    <SidebarMenuLabel>{t('sidebar.allWorkspaces')}</SidebarMenuLabel>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>

            <SidebarGroup>
              <SidebarGroupLabel>{t('shell.workspaces')}</SidebarGroupLabel>
              <SidebarMenu>
                {state === 'collapsed' && !isMobile ? (
                  <CollapsedWorkspaces
                    items={vm.items}
                    currentId={workspace?.id ?? ''}
                    onSelect={selectWorkspace}
                    onCreate={() => vm.setCreateOpen(true)}
                  />
                ) : (
                  vm.items.map((item) => (
                    <SidebarMenuItem key={item.id}>
                      <SidebarMenuButton
                        tooltip={item.name}
                        aria-label={item.name}
                        onClick={() => selectWorkspace(item.id)}
                        data-testid={`sidebar-workspace-${item.id}`}
                      >
                        <FolderClosed aria-hidden="true" />
                        <SidebarMenuLabel>{item.name}</SidebarMenuLabel>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))
                )}
              </SidebarMenu>
            </SidebarGroup>
          </>
        ) : (
          <>
            <SidebarGroup className="py-1.5">
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    tooltip={t('sidebar.allWorkspaces')}
                    aria-label={t('sidebar.allWorkspaces')}
                    onClick={returnToWorkspaces}
                    className="text-muted-foreground hover:text-foreground"
                    data-testid="portal-return-workspaces-button"
                  >
                    <ArrowLeft aria-hidden="true" />
                    <SidebarMenuLabel>{t('sidebar.allWorkspaces')}</SidebarMenuLabel>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>

            <SidebarSeparator className="mx-0" />

            <SidebarGroup className="py-2">
              <SidebarGroupLabel>{t('sidebar.workspace')}</SidebarGroupLabel>
              <SidebarMenu>
                <WorkspaceSectionItem
                  section="overview"
                  label={t('nav.overview')}
                  icon={LayoutGrid}
                  active={vm.tab === 'overview'}
                  onSelect={selectSection}
                  testId="workspace-overview-nav"
                />

                <WorkspaceSectionGroup
                  label={t('group.api')}
                  icon={Waypoints}
                  activeSection={vm.tab}
                  sections={[
                    { section: 'collections', label: t('nav.collections'), icon: BookOpen, testId: 'workspace-collections-nav' },
                    { section: 'history', label: t('nav.history'), icon: GitCommitHorizontal, testId: 'workspace-history-nav' },
                  ]}
                  onSelect={selectSection}
                  testId="workspace-api-nav"
                />

                <WorkspaceSectionGroup
                  label={t('group.design')}
                  icon={Palette}
                  activeSection={vm.tab}
                  sections={[
                    {
                      section: 'design-ui',
                      label: t('nav.uiStitchkit'),
                      icon: LayoutGrid,
                      testId: 'workspace-design-ui-nav',
                      comingSoon: true,
                    },
                    {
                      section: 'design-database',
                      label: t('nav.databaseDbdesign'),
                      icon: Database,
                      testId: 'workspace-design-database-nav',
                    },
                    {
                      section: 'design-docs',
                      label: t('nav.databaseDocs'),
                      icon: TableProperties,
                      testId: 'workspace-design-docs-nav',
                    },
                  ]}
                  onSelect={selectSection}
                  testId="workspace-design-nav"
                />

                <WorkspaceSectionItem
                  section="projects"
                  label={t('nav.project')}
                  icon={FolderKanban}
                  active={vm.tab === 'projects'}
                  onSelect={selectSection}
                  testId="workspace-projects-nav"
                />
                <WorkspaceSectionItem
                  section="skills"
                  label={t('nav.skills')}
                  icon={ScrollText}
                  active={vm.tab === 'skills'}
                  onSelect={selectSection}
                  testId="workspace-skills-nav"
                />
                <WorkspaceSectionItem
                  section="knowledge"
                  label={t('nav.knowledge')}
                  icon={Library}
                  active={vm.tab === 'knowledge'}
                  onSelect={selectSection}
                  testId="workspace-knowledge-nav"
                />
                <WorkspaceSectionItem
                  section="team"
                  label={t('nav.team')}
                  icon={Users}
                  active={vm.tab === 'team'}
                  onSelect={selectSection}
                  testId="workspace-team-nav"
                />
                {canManageSettings && (
                  <WorkspaceSectionItem
                    section="settings"
                    label={t('nav.settings')}
                    icon={Settings}
                    active={vm.tab === 'settings'}
                    onSelect={selectSection}
                    testId="workspace-settings-nav"
                  />
                )}
              </SidebarMenu>
            </SidebarGroup>
          </>
        )}
        {vm.me.data?.isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>{t('group.admin')}</SidebarGroupLabel>
            <SidebarMenu>
              <WorkspaceSectionItem
                section="admin-users"
                label={t('nav.adminUsers')}
                icon={UserCog}
                active={vm.tab === 'admin-users'}
                onSelect={selectSection}
                testId="admin-users-nav"
              />
              <WorkspaceSectionItem
                section="admin-workspaces"
                label={t('nav.adminWorkspaces')}
                icon={FolderClosed}
                active={vm.tab === 'admin-workspaces'}
                onSelect={selectSection}
                testId="admin-workspaces-nav"
              />
              <WorkspaceSectionItem
                section="admin-skills"
                label={t('nav.adminSkills')}
                icon={ScrollText}
                active={vm.tab === 'admin-skills'}
                onSelect={selectSection}
                testId="admin-skills-nav"
              />
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter className="gap-1 border-t border-sidebar-border p-2">
        <SidebarMenu>
          <SidebarMenuItem>
            <NotificationsMenu vm={vm} onOpenNotification={openNotification} />
          </SidebarMenuItem>
          <SidebarMenuItem>
            <Popover open={accountOpen} onOpenChange={setAccountOpen}>
              <PopoverTrigger asChild>
                <SidebarMenuButton
                  tooltip={t('sidebar.accountMenu')}
                  aria-label={t('sidebar.accountMenu')}
                  aria-expanded={accountOpen}
                  isActive={globalSection}
                  className="group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0!"
                  data-testid="portal-account-menu-trigger"
                >
                  <UserRound className="size-5 shrink-0" aria-hidden="true" />
                  <SidebarMenuLabel className="min-w-0 flex-1 truncate group-data-[collapsible=icon]:hidden">
                    {vm.me.data?.email}
                  </SidebarMenuLabel>
                  <ChevronDown aria-hidden="true" className="ml-auto size-4 group-data-[collapsible=icon]:hidden" />
                </SidebarMenuButton>
              </PopoverTrigger>
              <PopoverContent side="right" align="end" className="w-64" data-testid="portal-account-menu">
                <FieldGroup className="gap-1">
                  <FieldDescription className="truncate px-2 py-1 text-xs">{vm.me.data?.email}</FieldDescription>
                  <Button
                    type="button"
                    variant={vm.tab === 'mcp-key' ? 'secondary' : 'ghost'}
                    className="min-h-10 justify-start px-2"
                    onClick={() => {
                      selectSection('mcp-key')
                      setAccountOpen(false)
                    }}
                    data-testid="mcp-keys-nav"
                  >
                    {t('nav.myMcpKeys')}
                  </Button>
                  {vm.me.data?.isAdmin && (
                    <Button
                      type="button"
                      variant={vm.tab === 'mcp-catalog' ? 'secondary' : 'ghost'}
                      className="min-h-10 justify-start px-2"
                      onClick={() => {
                        selectSection('mcp-catalog')
                        setAccountOpen(false)
                      }}
                      data-testid="mcp-catalog-nav"
                    >
                      {t('nav.mcpCatalog')}
                    </Button>
                  )}
                  {vm.me.data?.isAdmin && (
                    <Button
                      type="button"
                      variant={vm.tab === 'admin-mcp-keys' ? 'secondary' : 'ghost'}
                      className="min-h-10 justify-start px-2"
                      onClick={() => {
                        selectSection('admin-mcp-keys')
                        setAccountOpen(false)
                      }}
                      data-testid="admin-mcp-keys-nav"
                    >
                      {t('nav.mcpKeyAdminShort')}
                    </Button>
                  )}
                  <Separator className="my-1" />
                  <LanguageSelect className="w-full" />
                  <Separator className="my-1" />
                  <Button
                    type="button"
                    variant="ghost"
                    className="min-h-10 justify-start px-2"
                    disabled={vm.logout.isPending}
                    onClick={() => vm.logout.mutate()}
                    data-testid="portal-logout-button"
                  >
                    {vm.logout.isPending ? t('auth.signingOut') : t('auth.signOut')}
                  </Button>
                  {vm.logout.error && <ErrorView error={vm.logout.error} />}
                </FieldGroup>
              </PopoverContent>
            </Popover>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}

// Shows the open workspace in the header; the menu lists the others and the create action, like the account menu.
function WorkspaceSwitcher({
  name,
  email,
  items,
  currentId,
  onSelect,
  onCreate,
}: {
  name: string
  email?: string
  items: Array<{ id: string; name: string }>
  currentId: string
  onSelect: (id: string) => void
  onCreate: () => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <FieldGroup className="group-data-[collapsible=icon]:hidden">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="ghost"
            className="h-9 w-full justify-start gap-2.5 px-2 font-medium"
            data-testid="portal-workspace-switcher-trigger"
          >
            <Layers className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <SidebarMenuLabel className="flex-1 text-left">{name}</SidebarMenuLabel>
            <ChevronDown className="ml-auto size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent side="right" align="start" className="w-72 p-2" data-testid="portal-workspace-switcher-menu">
          {email && <FieldDescription className="px-2 py-1 text-xs">{email}</FieldDescription>}
          <ScrollArea viewportClassName="max-h-80">
            <ProjectStack className="gap-0.5">
              {items.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  className="h-9 w-full justify-start gap-2.5 px-2 font-normal"
                  aria-current={item.id === currentId ? 'true' : undefined}
                  onClick={() => {
                    setOpen(false)
                    onSelect(item.id)
                  }}
                  data-testid={`portal-switcher-workspace-${item.id}`}
                >
                  <Layers className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <SidebarMenuLabel className="flex-1 text-left">{item.name}</SidebarMenuLabel>
                  {item.id === currentId && <Check className="ml-auto size-4 shrink-0 text-primary" aria-hidden="true" />}
                </Button>
              ))}
            </ProjectStack>
          </ScrollArea>
          <Separator className="my-1" />
          <Button
            type="button"
            variant="ghost"
            className="h-auto w-full justify-start gap-3 px-2 py-2 font-normal"
            onClick={() => {
              setOpen(false)
              onCreate()
            }}
            data-testid="portal-switcher-create-button"
          >
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            {t('shell.newWorkspace')}
          </Button>
        </PopoverContent>
      </Popover>
    </FieldGroup>
  )
}

// The icon rail has no room for a list of names, so the workspaces open in a popover from one button.
// The icon rail has no room for a list of names, so the workspaces open in a popover from one button.
// The popover repeats the expanded switcher: a title, the current workspace marked, and the create action.
function CollapsedWorkspaces({
  items,
  currentId,
  onSelect,
  onCreate,
}: {
  items: Array<{ id: string; name: string }>
  currentId: string
  onSelect: (id: string) => void
  onCreate: () => void
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  return (
    <SidebarMenuItem>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <SidebarMenuButton
            tooltip={t('shell.workspaces')}
            aria-label={t('shell.workspaces')}
            data-testid="portal-workspaces-popover-trigger"
          >
            <FolderClosed aria-hidden="true" />
            <SidebarMenuLabel>{t('shell.workspaces')}</SidebarMenuLabel>
          </SidebarMenuButton>
        </PopoverTrigger>
        <PopoverContent side="right" align="start" className="w-64 p-2" data-testid="portal-workspaces-popover">
          <FieldDescription className="px-2 pt-1 pb-2 text-xs/4 font-medium text-muted-foreground">
            {t('shell.workspaces')}
          </FieldDescription>
          <ScrollArea viewportClassName="max-h-80">
            <ProjectStack className="gap-0.5">
              {items.map((item) => (
                <Button
                  key={item.id}
                  type="button"
                  variant="ghost"
                  className="h-9 w-full justify-start gap-2.5 px-2 font-normal"
                  aria-current={item.id === currentId ? 'true' : undefined}
                  onClick={() => {
                    setOpen(false)
                    onSelect(item.id)
                  }}
                  data-testid={`sidebar-workspace-${item.id}`}
                >
                  <Layers className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <SidebarMenuLabel className="flex-1 text-left">{item.name}</SidebarMenuLabel>
                  {item.id === currentId && <Check className="ml-auto size-4 shrink-0 text-primary" aria-hidden="true" />}
                </Button>
              ))}
            </ProjectStack>
          </ScrollArea>
          <Separator className="my-1" />
          <Button
            type="button"
            variant="ghost"
            className="h-9 w-full justify-start gap-2.5 px-2 font-normal"
            onClick={() => {
              setOpen(false)
              onCreate()
            }}
            data-testid="portal-switcher-create-button"
          >
            <Plus className="size-4 shrink-0" aria-hidden="true" />
            {t('shell.newWorkspace')}
          </Button>
        </PopoverContent>
      </Popover>
    </SidebarMenuItem>
  )
}

function WorkspaceSectionItem({
  section,
  label,
  icon: Icon,
  active,
  onSelect,
  testId,
  comingSoon = false,
}: {
  section: WorkspaceSection
  label: string
  icon: LucideIcon
  active: boolean
  onSelect: (section: WorkspaceSection) => void
  testId: string
  comingSoon?: boolean
}) {
  const { t } = useTranslation()
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={comingSoon ? t('nav.comingSoon', { label }) : label}
        aria-label={comingSoon ? t('nav.comingSoon', { label }) : label}
        isActive={active}
        onClick={() => onSelect(section)}
        data-testid={testId}
      >
        <Icon aria-hidden="true" />
        <SidebarMenuLabel>{label}</SidebarMenuLabel>
        {comingSoon && (
          <Badge variant="secondary" className="ml-auto group-data-[collapsible=icon]:hidden">
            {t('nav.soon')}
          </Badge>
        )}
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

function WorkspaceSectionGroup({
  label,
  icon: Icon,
  activeSection,
  sections,
  onSelect,
  testId,
}: {
  label: string
  icon: LucideIcon
  activeSection: WorkspaceSection
  sections: Array<{
    section: WorkspaceSection
    label: string
    icon: LucideIcon
    testId: string
    comingSoon?: boolean
  }>
  onSelect: (section: WorkspaceSection) => void
  testId: string
}) {
  const { t } = useTranslation()
  const { isMobile, state } = useSidebar()
  const [expanded, setExpanded] = useState(true)
  const [popoverOpen, setPopoverOpen] = useState(false)
  const active = sections.some((section) => section.section === activeSection)
  const compact = !isMobile && state === 'collapsed'
  const submenuId = `${testId}-submenu`

  if (compact) {
    return (
      <SidebarMenuItem>
        <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
          <PopoverTrigger asChild>
            <SidebarMenuButton aria-label={label} aria-expanded={popoverOpen} isActive={active} data-testid={`${testId}-toggle`}>
              <Icon aria-hidden="true" />
            </SidebarMenuButton>
          </PopoverTrigger>
          <PopoverContent side="right" align="start" className="w-60">
            <FieldDescription className="px-2 py-1 text-xs font-medium text-foreground">{label}</FieldDescription>
            <FieldGroup className="gap-1">
              {sections.map((section) => {
                return (
                  <Button
                    key={section.section}
                    type="button"
                    variant={section.section === activeSection ? 'secondary' : 'ghost'}
                    className="min-h-10 justify-start px-2"
                    aria-label={section.comingSoon ? t('nav.comingSoon', { label: section.label }) : section.label}
                    onClick={() => {
                      onSelect(section.section)
                      setPopoverOpen(false)
                    }}
                    data-testid={section.testId}
                  >
                    <SidebarMenuLabel className="flex-1 text-left">{section.label}</SidebarMenuLabel>
                    {section.comingSoon && <Badge variant="secondary">{t('nav.soon')}</Badge>}
                  </Button>
                )
              })}
            </FieldGroup>
          </PopoverContent>
        </Popover>
      </SidebarMenuItem>
    )
  }

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={label}
        aria-label={label}
        aria-expanded={expanded}
        aria-controls={submenuId}
        isActive={false}
        className={active ? 'font-medium text-foreground' : undefined}
        onClick={() => setExpanded((value) => !value)}
        data-testid={`${testId}-toggle`}
      >
        <Icon aria-hidden="true" />
        <SidebarMenuLabel>{label}</SidebarMenuLabel>
        <ChevronDown
          aria-hidden="true"
          className={`ml-auto size-4 transition-transform group-data-[collapsible=icon]:hidden ${expanded ? 'rotate-180' : ''}`}
        />
      </SidebarMenuButton>
      <SidebarMenuSub id={submenuId} hidden={!expanded}>
        {sections.map((section) => (
          <WorkspaceSectionSubItem
            key={section.section}
            section={section.section}
            label={section.label}
            icon={section.icon}
            active={section.section === activeSection}
            onSelect={onSelect}
            testId={section.testId}
            comingSoon={section.comingSoon}
          />
        ))}
      </SidebarMenuSub>
    </SidebarMenuItem>
  )
}

function WorkspaceSectionSubItem({
  section,
  label,
  icon: Icon,
  active,
  onSelect,
  testId,
  comingSoon = false,
}: {
  section: WorkspaceSection
  label: string
  icon: LucideIcon
  active: boolean
  onSelect: (section: WorkspaceSection) => void
  testId: string
  comingSoon?: boolean
}) {
  const { t } = useTranslation()
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton asChild isActive={active}>
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11 w-full cursor-pointer justify-start gap-2 px-2 font-normal md:min-h-8"
          aria-label={comingSoon ? t('nav.comingSoon', { label }) : label}
          onClick={() => onSelect(section)}
          data-testid={testId}
        >
          <Icon aria-hidden="true" />
          <SidebarMenuLabel className="flex-1 text-left">{label}</SidebarMenuLabel>
          {comingSoon && (
            <Badge
              variant="secondary"
              className="ml-auto shrink-0 px-1.5 py-0 text-xs/4 font-normal text-muted-foreground group-data-[collapsible=icon]:hidden"
            >
              {t('nav.soon')}
            </Badge>
          )}
        </Button>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  )
}
