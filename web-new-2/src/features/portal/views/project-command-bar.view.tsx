import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BarChart3, Bug, CalendarRange, CheckSquare, Kanban, Layers, ListTodo, Plus, Search, Settings, Tag, Waypoints } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { IssueTypeIcon, PriorityIcon, StatusIcon } from '@/components/ui/issue-indicators'
import { Kbd, ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'

interface CommandEntry {
  id: string
  group: 'actions' | 'navigation' | 'epics' | 'issues'
  label: string
  meta?: string
  shortcut?: string
  icon: typeof Search
  issueStatus?: string | null
  issuePriority?: 'low' | 'medium' | 'high' | 'urgent'
  issueType?: 'epic' | 'story' | 'task' | 'bug' | 'subtask'
  run: () => void
}

export function ProjectCommandBar({ vm }: { vm: ProjectsViewModel }) {
  return (
    <Dialog open={vm.commandBarOpen} onOpenChange={vm.setCommandBarOpen}>
      {vm.commandBarOpen && <ProjectCommandBarContent vm={vm} />}
    </Dialog>
  )
}

function ProjectCommandBarContent({ vm }: { vm: ProjectsViewModel }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const project = vm.activeProject

  const entries = useMemo(() => {
    const close = (fn: () => void) => () => {
      vm.setCommandBarOpen(false)
      fn()
    }
    const list: CommandEntry[] = []

    if (vm.canEdit) {
      list.push(
        {
          id: 'act-new-issue',
          group: 'actions',
          label: t('projects.command.newIssue'),
          shortcut: 'C',
          icon: Plus,
          run: close(() => vm.openCreateIssue({ type: 'task' })),
        },
        {
          id: 'act-report-bug',
          group: 'actions',
          label: t('projects.reportBug'),
          icon: Bug,
          run: close(() => vm.openCreateIssue({ type: 'bug' })),
        },
      )
      if (vm.isApprover) {
        list.push({
          id: 'act-new-epic',
          group: 'actions',
          label: t('projects.newEpic'),
          icon: Layers,
          run: close(() => vm.openCreateIssue('epic')),
        })
        if (project?.mode === 'scrum') {
          list.push({
            id: 'act-new-sprint',
            group: 'actions',
            label: t('projects.newSprint'),
            icon: ListTodo,
            run: close(() => vm.setCreateSprintOpen(true)),
          })
        }
      }
    }

    list.push({
      id: 'act-toggle-mode',
      group: 'actions',
      label: t('projects.command.toggleView'),
      icon: Kanban,
      run: close(() => {
        if (vm.subTab === 'board') {
          vm.setBoardViewMode(vm.boardViewMode === 'board' ? 'list' : 'board')
        } else {
          vm.setSubTab('issues')
          vm.setViewMode(vm.viewMode === 'list' ? 'board' : 'list')
        }
      }),
    })

    list.push(
      {
        id: 'nav-issues',
        group: 'navigation',
        label: t('projects.tabs.issues'),
        shortcut: 'G I',
        icon: CheckSquare,
        run: close(() => vm.setSubTab('issues')),
      },
      {
        id: 'nav-board',
        group: 'navigation',
        label: project?.mode === 'scrum' ? t('projects.tabs.activeSprint') : t('projects.tabs.board'),
        shortcut: 'G B',
        icon: Kanban,
        run: close(() => vm.setSubTab('board')),
      },
      ...(project?.mode === 'scrum'
        ? [
            {
              id: 'nav-backlog',
              group: 'navigation' as const,
              label: t('projects.tabs.backlog'),
              shortcut: 'G L',
              icon: ListTodo,
              run: close(() => vm.setSubTab('backlog')),
            },
          ]
        : []),
      {
        id: 'nav-specs',
        group: 'navigation',
        label: t('projects.tabs.specs'),
        shortcut: 'G E',
        icon: Layers,
        run: close(() => {
          vm.setEpicViewMode('list')
          vm.setSubTab('specs')
        }),
      },
      {
        id: 'nav-flow',
        group: 'navigation',
        label: t('projects.tabs.productFlow'),
        shortcut: 'G F',
        icon: Waypoints,
        run: close(() => vm.setSubTab('productFlow')),
      },
      {
        id: 'nav-timeline',
        group: 'navigation',
        label: t('projects.tabs.timeline'),
        shortcut: 'G T',
        icon: CalendarRange,
        run: close(() => vm.setSubTab('timeline')),
      },
      {
        id: 'nav-reports',
        group: 'navigation',
        label: t('projects.tabs.reports'),
        shortcut: 'G R',
        icon: BarChart3,
        run: close(() => vm.setSubTab('reports')),
      },
      {
        id: 'nav-releases',
        group: 'navigation',
        label: t('projects.tabs.releases'),
        shortcut: 'G V',
        icon: Tag,
        run: close(() => vm.setSubTab('releases')),
      },
      {
        id: 'nav-settings',
        group: 'navigation',
        label: t('projects.tabs.settings'),
        shortcut: 'G S',
        icon: Settings,
        run: close(() => vm.setSubTab('settings')),
      },
    )

    for (const epic of vm.epicList) {
      list.push({
        id: `epic-${epic.id}`,
        group: 'epics',
        label: epic.title,
        meta: epic.featureCode ?? epic.key,
        icon: Layers,
        run: close(() => vm.openEpicWorkspace(epic.id)),
      })
    }

    for (const issue of vm.allWorkIssues) {
      list.push({
        id: `issue-${issue.id}`,
        group: 'issues',
        label: issue.title,
        meta: issue.ticketCode ?? issue.key,
        icon: CheckSquare,
        issueStatus: issue.status,
        issuePriority: issue.priority,
        issueType: issue.type,
        run: close(() => vm.setSelectedIssueId(issue.id)),
      })
    }

    return list
  }, [vm, project?.mode, t])

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) {
      return [
        ...entries.filter(e => e.group === 'actions'),
        ...entries.filter(e => e.group === 'navigation'),
        ...entries.filter(e => e.group === 'epics').slice(0, 4),
        ...entries.filter(e => e.group === 'issues').slice(0, 6),
      ]
    }
    return entries
      .filter(
        entry =>
          entry.label.toLowerCase().includes(needle) ||
          (entry.meta?.toLowerCase().includes(needle) ?? false),
      )
      .slice(0, 20)
  }, [entries, query])

  const clampedIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1))

  const groupLabels: Record<CommandEntry['group'], string> = {
    actions: t('projects.command.actionsGroup'),
    navigation: t('projects.command.navigationGroup'),
    epics: t('projects.command.epicsGroup'),
    issues: t('projects.command.issuesGroup'),
  }

  return (
      <DialogContent size="command" showCloseButton={false} data-testid="project-command-dialog">
        <DialogHeader className="sr-only">
          <DialogTitle>{t('projects.command.trigger')}</DialogTitle>
          <DialogDescription>{t('projects.command.placeholder')}</DialogDescription>
        </DialogHeader>

        <ProjectStack>
          <ProjectRow className="gap-2 border-b border-border px-3.5 py-2.5">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <Input
              autoFocus
              value={query}
              onChange={event => {
                setQuery(event.target.value)
                setActiveIndex(0)
              }}
              onKeyDown={event => {
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  setActiveIndex(idx => Math.min(idx + 1, Math.max(0, filtered.length - 1)))
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  setActiveIndex(idx => Math.max(0, idx - 1))
                } else if (event.key === 'Enter' && filtered[clampedIndex]) {
                  event.preventDefault()
                  filtered[clampedIndex].run()
                }
              }}
              placeholder={t('projects.command.placeholder')}
              className="h-8 flex-1 border-0 bg-transparent px-1 text-sm shadow-none focus-visible:ring-0"
              data-testid="project-command-input"
            />
            <Kbd>Esc</Kbd>
          </ProjectRow>

          <ScrollArea viewportClassName="max-h-[360px]">
            {filtered.length === 0 ? (
              <ProjectPane className="px-4 py-8 text-center">
                <ProjectText className="text-sm text-muted-foreground">
                  {t('projects.command.empty')}
                </ProjectText>
              </ProjectPane>
            ) : (
              <ProjectStack className="gap-1 p-2">
                {filtered.map((entry, idx) => {
                  const Icon = entry.icon
                  const showGroup = idx === 0 || filtered[idx - 1].group !== entry.group
                  const active = idx === clampedIndex

                  return (
                    <ProjectStack key={entry.id}>
                      {showGroup && (
                        <>
                          {idx > 0 && <Separator className="my-1" />}
                          <ProjectText className="px-2 py-1 text-xs font-medium text-muted-foreground">
                            {groupLabels[entry.group]}
                          </ProjectText>
                        </>
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={entry.run}
                        data-testid={`project-command-item-${entry.id}`}
                        className={`w-full cursor-pointer justify-between gap-2 px-2.5 font-normal ${
                          active ? 'bg-selected text-selected-foreground font-medium' : ''
                        }`}
                      >
                        <ProjectRow className="min-w-0 gap-2">
                          {entry.group === 'issues' ? (
                            <>
                              {entry.issuePriority && <PriorityIcon priority={entry.issuePriority} />}
                              {entry.issueStatus !== undefined && <StatusIcon status={entry.issueStatus} />}
                              {entry.issueType && <IssueTypeIcon type={entry.issueType} />}
                            </>
                          ) : (
                            <Icon className="size-3.5 shrink-0 text-muted-foreground" />
                          )}
                          {entry.meta && (
                            <Badge variant="outline" className="shrink-0 font-mono text-xs font-normal">
                              {entry.meta}
                            </Badge>
                          )}
                          <ProjectText className="truncate text-sm">{entry.label}</ProjectText>
                        </ProjectRow>
                        {entry.shortcut && <Kbd className="shrink-0">{entry.shortcut}</Kbd>}
                      </Button>
                    </ProjectStack>
                  )
                })}
              </ProjectStack>
            )}
          </ScrollArea>
        </ProjectStack>
      </DialogContent>
  )
}
