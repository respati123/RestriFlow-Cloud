import { BarChart3, CalendarRange, CheckSquare, Kanban, Layers, ListTodo, Plus, Search, Settings, Tag, Waypoints } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Kbd, ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { toneChip } from '@/components/ui/tone'
import type { ProjectSubTab, ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import type { Project } from '../models/portal.model'

interface NavItem {
  tab: ProjectSubTab
  label: string
  testId: string
  count?: number
  activeDot?: boolean
  icon: typeof CheckSquare
}

export function ProjectSubSidebar({ vm, project }: { vm: ProjectsViewModel; project: Project }) {
  const { t } = useTranslation()

  const workItems: NavItem[] = [
    {
      tab: 'issues',
      label: t('projects.tabs.issues'),
      testId: 'project-tab-issues',
      count: vm.allWorkIssues.length,
      icon: CheckSquare,
    },
    {
      tab: 'board',
      label: project.mode === 'scrum' ? t('projects.tabs.activeSprint') : t('projects.tabs.board'),
      testId: 'project-tab-board',
      count: project.mode === 'scrum' ? (vm.activeSprint?.issues.length ?? 0) : vm.allWorkIssues.length,
      activeDot: project.mode === 'scrum' && Boolean(vm.activeSprint),
      icon: Kanban,
    },
    ...(project.mode === 'scrum'
      ? [
          {
            tab: 'backlog' as const,
            label: t('projects.tabs.backlog'),
            testId: 'project-tab-backlog',
            count: vm.backlogItems.length,
            icon: ListTodo,
          },
        ]
      : []),
    {
      tab: 'releases',
      label: t('projects.tabs.releases'),
      testId: 'project-tab-releases',
      count: vm.plannedReleaseCount || undefined,
      icon: Tag,
    },
  ]

  const planningItems: NavItem[] = [
    {
      tab: 'specs',
      label: t('projects.tabs.specs'),
      testId: 'project-tab-specs',
      count: vm.epicList.length,
      icon: Layers,
    },
    {
      tab: 'productFlow',
      label: t('projects.tabs.productFlow'),
      testId: 'project-tab-product-flow',
      count: vm.productFlowList.length || undefined,
      icon: Waypoints,
    },
    {
      tab: 'timeline',
      label: t('projects.tabs.timeline'),
      testId: 'project-tab-timeline',
      icon: CalendarRange,
    },
    {
      tab: 'reports',
      label: t('projects.tabs.reports'),
      testId: 'project-tab-reports',
      icon: BarChart3,
    },
  ]

  const configureItems: NavItem[] = [
    {
      tab: 'settings',
      label: t('projects.tabs.settings'),
      testId: 'project-tab-settings',
      icon: Settings,
    },
  ]

  const allItems = [...workItems, ...planningItems, ...configureItems]

  const renderGroup = (title: string, items: NavItem[]) => (
    <ProjectStack className="min-w-0 gap-0.5">
      <ProjectText className="px-2 py-1 text-xs font-medium text-muted-foreground">{title}</ProjectText>
      {items.map((item) => {
        const Icon = item.icon
        const active = vm.subTab === item.tab
        return (
          <Button
            key={item.tab}
            variant="ghost"
            size="sm"
            className={`h-8 w-full min-w-0 cursor-pointer justify-between gap-2 px-2 font-normal ${
              active
                ? 'bg-selected font-medium text-selected-foreground hover:bg-selected hover:text-selected-foreground'
                : 'text-foreground hover:bg-accent/70'
            }`}
            onClick={() => vm.setSubTab(item.tab)}
            data-testid={item.testId}
          >
            <ProjectRow className="min-w-0 flex-1 gap-2">
              <Icon className={`size-4 shrink-0 ${active ? 'text-selected-foreground' : 'text-muted-foreground'}`} />
              <ProjectText className="truncate text-sm">{item.label}</ProjectText>
            </ProjectRow>
            <ProjectRow className="shrink-0 gap-1.5">
              {item.activeDot && (
                <Badge variant="secondary" className={`px-1.5 py-0 text-xs font-normal ${toneChip.blue}`}>
                  {t('projects.sprintStatus.active')}
                </Badge>
              )}
              {typeof item.count === 'number' && (
                <ProjectText className={`font-mono text-xs tabular-nums ${active ? 'text-selected-foreground' : 'text-muted-foreground'}`}>
                  {item.count}
                </ProjectText>
              )}
            </ProjectRow>
          </Button>
        )
      })}
    </ProjectStack>
  )

  return (
    <>
      <ProjectPane className="hidden w-64 shrink-0 border-r border-border bg-card lg:flex lg:flex-col" data-testid="project-sub-sidebar">
        <ProjectStack className="gap-3 p-3">
          <ProjectRow className="min-w-0 justify-between gap-2">
            {vm.projectList.length > 1 ? (
              <Select value={project.id} onValueChange={vm.setSelectedProjectId}>
                <SelectTrigger className="h-8 min-w-0 flex-1" data-testid="project-selector">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {vm.projectList.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <ProjectText className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">{project.name}</ProjectText>
            )}
            <Badge variant="outline" className="shrink-0 font-mono text-xs" data-testid="project-key-badge">
              {project.key}
            </Badge>
          </ProjectRow>

          <ProjectRow className="justify-between gap-2">
            <Badge variant="secondary" className="shrink-0 text-xs font-normal" data-testid="project-mode-badge">
              {t(`projects.mode.${project.mode}`)}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              className="h-7 min-w-0 flex-1 cursor-pointer justify-between gap-1.5 px-2 text-xs text-muted-foreground"
              onClick={() => vm.setCommandBarOpen(true)}
              data-testid="project-command-trigger"
            >
              <ProjectRow className="min-w-0 gap-1.5">
                <Search className="size-3.5 shrink-0" />
                <ProjectText className="truncate text-xs">{t('projects.command.trigger')}</ProjectText>
              </ProjectRow>
              <Kbd>⌘K</Kbd>
            </Button>
          </ProjectRow>

          {vm.canEdit && vm.rules.createTypes.includes('task') && (
            <Button
              size="sm"
              className="h-8 w-full cursor-pointer justify-between gap-2"
              onClick={() => vm.openCreateIssue({ type: 'task' })}
              data-testid="project-sidebar-new-issue"
            >
              <ProjectRow className="gap-1.5">
                <Plus className="size-3.5" />
                <ProjectText className="text-sm text-primary-foreground">{t('projects.newIssue')}</ProjectText>
              </ProjectRow>
              <Kbd className="border-primary-foreground/30 bg-primary-foreground/15 text-primary-foreground">C</Kbd>
            </Button>
          )}
        </ProjectStack>

        <Separator />

        <ScrollArea className="flex-1" viewportClassName="p-2 [&>div]:!block [&>div]:!min-w-0">
          <ProjectStack className="min-w-0 gap-4">
            {renderGroup(t('projects.nav.work'), workItems)}
            {renderGroup(t('projects.nav.planning'), planningItems)}
            {renderGroup(t('projects.nav.configure'), configureItems)}
          </ProjectStack>
        </ScrollArea>
      </ProjectPane>

      <ProjectPane className="border-b border-border bg-card px-3 py-2 lg:hidden" data-testid="project-mobile-nav">
        <ProjectStack className="gap-2">
          <ProjectRow className="justify-between gap-2">
            <ProjectRow className="min-w-0 gap-2">
              {vm.projectList.length > 1 ? (
                <Select value={project.id} onValueChange={vm.setSelectedProjectId}>
                  <SelectTrigger className="h-8 w-44" data-testid="project-mobile-selector">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {vm.projectList.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <ProjectText className="truncate text-sm font-medium text-foreground">{project.name}</ProjectText>
              )}
              <Badge variant="outline" className="font-mono text-xs">
                {project.key}
              </Badge>
              <Badge variant="secondary" className="text-xs font-normal">
                {t(`projects.mode.${project.mode}`)}
              </Badge>
            </ProjectRow>
            <ProjectRow className="shrink-0 gap-1.5">
              <Button variant="outline" size="sm" className="cursor-pointer px-2" onClick={() => vm.setCommandBarOpen(true)}>
                <Search className="size-3.5" />
              </Button>
              {vm.canEdit && vm.rules.createTypes.includes('task') && (
                <Button size="sm" className="cursor-pointer" onClick={() => vm.openCreateIssue({ type: 'task' })}>
                  <Plus className="size-3.5" />
                </Button>
              )}
            </ProjectRow>
          </ProjectRow>

          <ProjectStack>
            <ScrollArea viewportClassName="w-full pb-1">
              <ProjectRow className="w-max gap-1">
                {allItems.map((item) => {
                  const active = vm.subTab === item.tab
                  return (
                    <Button
                      key={item.tab}
                      data-active={active}
                      variant={active ? 'secondary' : 'ghost'}
                      size="sm"
                      className={`cursor-pointer gap-1.5 whitespace-nowrap ${
                        active ? 'bg-selected text-selected-foreground font-medium' : ''
                      }`}
                      onClick={(event) => {
                        vm.setSubTab(item.tab)
                        // The phone tab strip scrolls sideways, so the tab that was tapped moves to the middle.
                        event.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest' })
                      }}
                    >
                      <ProjectText className="text-xs">{item.label}</ProjectText>
                    </Button>
                  )
                })}
              </ProjectRow>
            </ScrollArea>
          </ProjectStack>
        </ProjectStack>
      </ProjectPane>
    </>
  )
}
