import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Archive,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { IssueTypeIcon, StatusIcon } from '@/components/ui/issue-indicators'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import type { ProjectRelease, ProjectReleaseSummary, ReleaseChecklistItem, ReleaseStatus } from '../models/portal.model'
import { EmptyView, ErrorView, RowsSkeleton } from './state.view'
import { SummaryCard } from './summary-card.view'

type ReleaseDetailTab = 'scope' | 'checklist' | 'notes'

function statusVariant(status: ReleaseStatus): 'default' | 'secondary' | 'outline' {
  if (status === 'released') return 'default'
  if (status === 'planned') return 'secondary'
  return 'outline'
}

export function ProjectReleasesView({ vm }: { vm: ProjectsViewModel }) {
  const { t } = useTranslation()
  const [showArchived, setShowArchived] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)

  if (vm.selectedReleaseId) {
    return <ReleaseDetailView vm={vm} />
  }

  const visibleReleases = showArchived
    ? vm.releaseList
    : vm.releaseList.filter(rel => rel.status !== 'archived')
  const archivedCount = vm.releaseList.filter(rel => rel.status === 'archived').length

  return (
    <ProjectStack className="gap-4" data-testid="project-releases-list-view">
      <ProjectRow className="flex-wrap items-start justify-between gap-3">
        <ProjectStack className="gap-1">
          <ProjectRow className="gap-2">
            <ProjectText className="text-lg font-semibold">{t('projects.releases.title')}</ProjectText>
            <Badge variant="secondary" className="font-mono text-xs font-normal">
              {vm.releaseList.length}
            </Badge>
          </ProjectRow>
          <ProjectText className="text-sm text-muted-foreground">{t('projects.releases.subtitle')}</ProjectText>
        </ProjectStack>

        <ProjectRow className="flex-wrap gap-2">
          {archivedCount > 0 && (
            <Button
              type="button"
              size="sm"
              variant={showArchived ? 'secondary' : 'outline'}
              className="h-8 cursor-pointer text-xs"
              onClick={() => setShowArchived(prev => !prev)}
              data-testid="releases-toggle-archived"
            >
              {t('projects.releases.showArchived', { count: archivedCount })}
            </Button>
          )}

          {vm.isApprover && (
            <Button
              type="button"
              size="sm"
              className="h-8 cursor-pointer gap-1.5 text-xs"
              onClick={() => {
                vm.createRelease.reset()
                setCreateOpen(true)
              }}
              data-testid="releases-new-button"
            >
              <Plus className="size-3.5" />
              <ProjectText className="text-xs">{t('projects.releases.newRelease')}</ProjectText>
            </Button>
          )}
        </ProjectRow>
      </ProjectRow>

      {vm.releases.isPending ? (
        <RowsSkeleton rows={4} />
      ) : vm.releases.error ? (
        <ErrorView error={vm.releases.error} retry={() => void vm.releases.refetch()} />
      ) : visibleReleases.length === 0 ? (
        <Card className="rounded-lg p-6 shadow-none" data-testid="releases-empty-card">
          <ProjectStack className="items-center gap-4">
            <EmptyView
              title={t('projects.releases.emptyTitle')}
              description={t('projects.releases.emptyDescription')}
            />
            {vm.isApprover && (
              <Button
                className="cursor-pointer"
                onClick={() => {
                  vm.createRelease.reset()
                  setCreateOpen(true)
                }}
              >
                {t('projects.releases.newRelease')}
              </Button>
            )}
          </ProjectStack>
        </Card>
      ) : (
        <Card className="rounded-lg shadow-none">
          <CardContent className="px-0 py-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('projects.releases.colVersion')}</TableHead>
                  <TableHead>{t('projects.tableStatus')}</TableHead>
                  <TableHead>{t('projects.releases.colDate')}</TableHead>
                  <TableHead>{t('projects.releases.colProgress')}</TableHead>
                  <TableHead>{t('projects.releases.colChecklist')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleReleases.map(rel => (
                  <ReleaseRow
                    key={rel.id}
                    release={rel}
                    onOpen={() => vm.setSelectedReleaseId(rel.id)}
                  />
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <CreateReleaseDialog
        vm={vm}
        open={createOpen}
        onOpenChange={setCreateOpen}
      />
    </ProjectStack>
  )
}

function ReleaseRow({
  release,
  onOpen,
}: {
  release: ProjectReleaseSummary
  onOpen: () => void
}) {
  const { t } = useTranslation()
  const pct = release.totalIssues > 0 ? Math.round((release.doneIssues / release.totalIssues) * 100) : 0
  const dateText = release.releasedAt
    ? release.releasedAt.slice(0, 10)
    : release.targetDate ?? '—'

  return (
    <TableRow
      className="cursor-pointer hover:bg-accent/40"
      onClick={onOpen}
      data-testid={`release-row-${release.id}`}
    >
      <TableCell>
        <ProjectStack className="gap-0.5">
          <ProjectRow className="gap-2">
            <Tag className="size-3.5 text-muted-foreground" />
            <ProjectText className="font-medium">{release.name}</ProjectText>
          </ProjectRow>
          {release.description && (
            <ProjectText className="line-clamp-1 text-xs text-muted-foreground">{release.description}</ProjectText>
          )}
        </ProjectStack>
      </TableCell>
      <TableCell>
        <Badge variant={statusVariant(release.status)} className="font-normal">
          {t(`projects.releases.status.${release.status}`)}
        </Badge>
      </TableCell>
      <TableCell className="font-mono text-xs text-muted-foreground">{dateText}</TableCell>
      <TableCell>
        <ProjectRow className="w-40 gap-2">
          <ProjectPane className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
            <ProjectPane
              className={`h-full rounded-full ${pct === 100 && release.totalIssues > 0 ? 'bg-success' : 'bg-primary'}`}
              style={{ width: `${pct}%` }}
            />
          </ProjectPane>
          <ProjectText className="font-mono text-xs text-muted-foreground">
            {`${release.doneIssues}/${release.totalIssues}`}
          </ProjectText>
        </ProjectRow>
      </TableCell>
      <TableCell className="font-mono text-xs text-muted-foreground">
        {release.checklistTotal > 0 ? `${release.checklistDone}/${release.checklistTotal}` : '—'}
      </TableCell>
    </TableRow>
  )
}

function ReleaseDetailView({ vm }: { vm: ProjectsViewModel }) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<ReleaseDetailTab>('scope')
  const [editOpen, setEditOpen] = useState(false)
  const [addIssuesOpen, setAddIssuesOpen] = useState(false)
  const [publishOpen, setPublishOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [newChecklistTitle, setNewChecklistTitle] = useState('')
  const [notesState, setNotesState] = useState<{ releaseId: string; draft: string } | null>(null)
  const [copiedNotes, setCopiedNotes] = useState(false)

  const release = vm.selectedRelease.data ?? null

  // The way back to the list stays on screen while the release loads or fails.
  if (vm.selectedRelease.isPending || vm.selectedRelease.error) {
    return (
      <ProjectStack className="gap-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="w-fit cursor-pointer gap-1.5"
          onClick={() => vm.setSelectedReleaseId(null)}
        >
          <ArrowLeft className="size-3.5" />
          <ProjectText className="text-xs">{t('projects.releases.backToList')}</ProjectText>
        </Button>
        {vm.selectedRelease.error ? (
          <ErrorView error={vm.selectedRelease.error} retry={() => void vm.selectedRelease.refetch()} />
        ) : (
          <RowsSkeleton rows={6} />
        )}
      </ProjectStack>
    )
  }
  if (!release) return null

  const notesDraft = notesState?.releaseId === release.id ? notesState.draft : release.releaseNotes
  const notesDirty = notesState?.releaseId === release.id && notesState.draft !== release.releaseNotes

  const pct = release.totalIssues > 0 ? Math.round((release.doneIssues / release.totalIssues) * 100) : 0
  const dateDisplay = release.releasedAt
    ? release.releasedAt.slice(0, 10)
    : release.targetDate ?? t('projects.releases.noTargetDate')

  const toggleChecklist = (itemId: string, done: boolean) => {
    if (!vm.isApprover) return
    const next: ReleaseChecklistItem[] = release.checklist.map(item =>
      item.id === itemId ? { ...item, done } : item,
    )
    vm.updateRelease.mutate({ releaseId: release.id, input: { checklist: next } })
  }

  const addChecklistItem = () => {
    const title = newChecklistTitle.trim()
    if (!title || !vm.isApprover) return
    const id = `chk_${Date.now().toString(36)}`
    const next: ReleaseChecklistItem[] = [...release.checklist, { id, title, done: false }]
    vm.updateRelease.mutate(
      { releaseId: release.id, input: { checklist: next } },
      { onSuccess: () => setNewChecklistTitle('') },
    )
  }

  const removeChecklistItem = (itemId: string) => {
    if (!vm.isApprover) return
    const next = release.checklist.filter(item => item.id !== itemId)
    vm.updateRelease.mutate({ releaseId: release.id, input: { checklist: next } })
  }

  const handleCopyNotes = async () => {
    try {
      await navigator.clipboard.writeText(notesDraft)
      setCopiedNotes(true)
      window.setTimeout(() => setCopiedNotes(false), 1800)
    } catch {
      // Clipboard unavailable.
    }
  }

  return (
    <ProjectStack className="gap-4" data-testid="project-release-detail-view">
      <ProjectRow className="flex-wrap items-start justify-between gap-3">
        <ProjectStack className="gap-1.5">
          <ProjectRow className="flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground"
              onClick={() => vm.setSelectedReleaseId(null)}
              data-testid="release-back-button"
            >
              <ArrowLeft className="size-3.5" />
              <ProjectText className="text-xs">{t('projects.releases.backToList')}</ProjectText>
            </Button>
            <ProjectText className="text-lg font-semibold">{release.name}</ProjectText>
            <Badge variant={statusVariant(release.status)} className="font-normal">
              {t(`projects.releases.status.${release.status}`)}
            </Badge>
          </ProjectRow>
          {release.description && (
            <ProjectText className="text-sm text-muted-foreground">{release.description}</ProjectText>
          )}
        </ProjectStack>

        {vm.isApprover && (
          <ProjectRow className="flex-wrap gap-2">
            {release.status === 'planned' && (
              <Button
                type="button"
                size="sm"
                className="h-8 cursor-pointer gap-1.5 text-xs"
                onClick={() => setPublishOpen(true)}
                data-testid="release-publish-open"
              >
                <CheckCircle2 className="size-3.5" />
                <ProjectText className="text-xs">{t('projects.releases.markReleased')}</ProjectText>
              </Button>
            )}
            {release.status !== 'planned' && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 cursor-pointer gap-1.5 text-xs"
                disabled={vm.reopenRelease.isPending}
                onClick={() => vm.reopenRelease.mutate(release.id)}
                data-testid="release-reopen-button"
              >
                <RotateCcw className="size-3.5" />
                <ProjectText className="text-xs">{t('projects.releases.reopen')}</ProjectText>
              </Button>
            )}
            {release.status !== 'archived' && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 cursor-pointer gap-1.5 text-xs"
                disabled={vm.archiveRelease.isPending}
                onClick={() => vm.archiveRelease.mutate(release.id)}
                data-testid="release-archive-button"
              >
                <Archive className="size-3.5" />
                <ProjectText className="text-xs">{t('projects.releases.archive')}</ProjectText>
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 cursor-pointer gap-1.5 text-xs"
              onClick={() => setEditOpen(true)}
              data-testid="release-edit-button"
            >
              <Pencil className="size-3.5" />
              <ProjectText className="text-xs">{t('projects.editAction')}</ProjectText>
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              className="size-8 cursor-pointer text-destructive"
              aria-label={t('common.remove')}
              onClick={() => setDeleteOpen(true)}
              data-testid="release-delete-open"
            >
              <Trash2 className="size-3.5" />
            </Button>
          </ProjectRow>
        )}
      </ProjectRow>

      <ProjectPane className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label={t('projects.releases.kpiIssues')}
          value={`${release.doneIssues} / ${release.totalIssues}`}
          detail={t('projects.releases.percentDone', { pct })}
        />
        <SummaryCard
          label={t('projects.releases.kpiPoints')}
          value={`${release.donePoints} / ${release.totalPoints}`}
          detail={t('projects.pointsShort', { count: release.totalPoints })}
        />
        <SummaryCard
          label={t('projects.releases.kpiChecklist')}
          value={`${release.checklistDone} / ${release.checklistTotal}`}
          detail={t('projects.releases.checklistSummary')}
        />
        <SummaryCard
          label={release.releasedAt ? t('projects.releases.releasedOn') : t('projects.releases.targetDateLabel')}
          value={dateDisplay}
          detail={t(`projects.releases.status.${release.status}`)}
        />
      </ProjectPane>

      <Tabs value={tab} onValueChange={val => setTab(val as ReleaseDetailTab)}>
        <TabsList>
          <TabsTrigger value="scope" className="cursor-pointer" data-testid="release-tab-scope">
            {t('projects.releases.tabs.scope', { count: release.issues.length })}
          </TabsTrigger>
          <TabsTrigger value="checklist" className="cursor-pointer" data-testid="release-tab-checklist">
            {t('projects.releases.tabs.checklist', { done: release.checklistDone, total: release.checklistTotal })}
          </TabsTrigger>
          <TabsTrigger value="notes" className="cursor-pointer" data-testid="release-tab-notes">
            {t('projects.releases.tabs.notes')}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {tab === 'scope' && (
        <Card className="rounded-lg shadow-none">
          <CardHeader className="pb-3">
            <ProjectRow className="flex-wrap items-center justify-between gap-2">
              <ProjectStack className="gap-0.5">
                <CardTitle className="text-base">{t('projects.releases.scopeTitle')}</CardTitle>
                <CardDescription>
                  {release.status === 'planned'
                    ? t('projects.releases.scopePlannedHint')
                    : t('projects.releases.scopeLockedHint')}
                </CardDescription>
              </ProjectStack>
              {vm.isApprover && release.status === 'planned' && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 cursor-pointer gap-1.5 text-xs"
                  onClick={() => setAddIssuesOpen(true)}
                  data-testid="release-add-issues-open"
                >
                  <Plus className="size-3.5" />
                  <ProjectText className="text-xs">{t('projects.releases.addIssuesAction')}</ProjectText>
                </Button>
              )}
            </ProjectRow>
          </CardHeader>
          <CardContent className="px-0 pb-0">
            {release.issues.length === 0 ? (
              <ProjectPane className="px-6 pb-6">
                <EmptyView
                  title={t('projects.releases.scopeEmptyTitle')}
                  description={t('projects.releases.scopeEmptyDescription')}
                />
              </ProjectPane>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('projects.tableKey')}</TableHead>
                    <TableHead>{t('projects.tableTitle')}</TableHead>
                    <TableHead>{t('projects.tableType')}</TableHead>
                    <TableHead>{t('projects.tableStatus')}</TableHead>
                    <TableHead className="text-right">{t('projects.tablePoints')}</TableHead>
                    {vm.isApprover && release.status === 'planned' && <TableHead className="w-12" />}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {release.issues.map(issue => (
                    <TableRow
                      key={issue.id}
                      className="cursor-pointer hover:bg-accent/40"
                      onClick={() => vm.setSelectedIssueId(issue.id)}
                      data-testid={`release-issue-row-${issue.key}`}
                    >
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {issue.ticketCode ?? issue.key}
                      </TableCell>
                      <TableCell className="font-medium">{issue.title}</TableCell>
                      <TableCell>
                        <ProjectRow className="gap-1.5">
                          <IssueTypeIcon type={issue.type} />
                          <ProjectText className="text-xs">{t(`projects.type.${issue.type}`)}</ProjectText>
                        </ProjectRow>
                      </TableCell>
                      <TableCell>
                        <ProjectRow className="gap-1.5">
                          <StatusIcon status={issue.status} />
                          <ProjectText className="text-xs">
                            {issue.status ? t(`projects.status.${issue.status}`) : '—'}
                          </ProjectText>
                        </ProjectRow>
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs">{issue.points ?? '—'}</TableCell>
                      {vm.isApprover && release.status === 'planned' && (
                        <TableCell>
                          <Button
                            type="button"
                            size="icon-xs"
                            variant="ghost"
                            className="cursor-pointer text-muted-foreground hover:text-destructive"
                            aria-label={t('common.remove')}
                            onClick={event => {
                              event.stopPropagation()
                              vm.assignReleaseIssues.mutate({
                                releaseId: release.id,
                                input: { removeIssueIds: [issue.id] },
                              })
                            }}
                            data-testid={`release-remove-issue-${issue.key}`}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'checklist' && (
        <Card className="rounded-lg shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{t('projects.releases.checklistTitle')}</CardTitle>
            <CardDescription>{t('projects.releases.checklistDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {release.checklist.length === 0 ? (
              <ProjectText className="text-sm text-muted-foreground">
                {t('projects.checklistEmpty')}
              </ProjectText>
            ) : (
              <ProjectStack className="gap-2">
                {release.checklist.map(item => (
                  <ProjectRow
                    key={item.id}
                    className="justify-between gap-2 rounded-md border border-border bg-background px-3 py-2"
                    data-testid={`release-checklist-item-${item.id}`}
                  >
                    <ProjectRow className="min-w-0 flex-1 gap-2.5">
                      <Checkbox
                        checked={item.done}
                        disabled={!vm.isApprover}
                        onCheckedChange={checked => toggleChecklist(item.id, checked === true)}
                      />
                      <ProjectText className={`text-sm ${item.done ? 'text-muted-foreground line-through' : ''}`}>
                        {item.title}
                      </ProjectText>
                    </ProjectRow>
                    {vm.isApprover && (
                      <Button
                        type="button"
                        size="icon-xs"
                        variant="ghost"
                        className="cursor-pointer text-muted-foreground hover:text-destructive"
                        onClick={() => removeChecklistItem(item.id)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    )}
                  </ProjectRow>
                ))}
              </ProjectStack>
            )}

            {vm.isApprover && (
              <ProjectRow className="gap-2 pt-1">
                <Input
                  value={newChecklistTitle}
                  onChange={event => setNewChecklistTitle(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === 'Enter') {
                      event.preventDefault()
                      addChecklistItem()
                    }
                  }}
                  placeholder={t('projects.checklistPlaceholder')}
                  className="h-8 text-xs"
                  data-testid="release-checklist-input"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 cursor-pointer text-xs"
                  disabled={!newChecklistTitle.trim() || vm.updateRelease.isPending}
                  onClick={addChecklistItem}
                  data-testid="release-checklist-add"
                >
                  {t('projects.addChecklistItem')}
                </Button>
              </ProjectRow>
            )}
          </CardContent>
        </Card>
      )}

      {tab === 'notes' && (
        <Card className="rounded-lg shadow-none">
          <CardHeader className="pb-3">
            <ProjectRow className="flex-wrap items-center justify-between gap-2">
              <ProjectStack className="gap-0.5">
                <CardTitle className="text-base">{t('projects.releases.notesTitle')}</CardTitle>
                <CardDescription>{t('projects.releases.notesDescription')}</CardDescription>
              </ProjectStack>
              <ProjectRow className="flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 cursor-pointer gap-1.5 text-xs"
                  disabled={!notesDraft.trim()}
                  onClick={() => void handleCopyNotes()}
                  data-testid="release-copy-notes"
                >
                  {copiedNotes ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5 text-muted-foreground" />}
                  <ProjectText className="text-xs">
                    {copiedNotes ? t('common.copied') : t('projects.releases.copyNotes')}
                  </ProjectText>
                </Button>
                {vm.isApprover && (
                  <>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 cursor-pointer gap-1.5 text-xs"
                      disabled={vm.generateReleaseNotes.isPending}
                      onClick={() => vm.generateReleaseNotes.mutate(release.id, { onSuccess: () => setNotesState(null) })}
                      data-testid="release-generate-notes"
                    >
                      <Sparkles className="size-3.5 text-primary" />
                      <ProjectText className="text-xs">{t('projects.releases.generateNotes')}</ProjectText>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      className="h-8 cursor-pointer text-xs"
                      disabled={!notesDirty || vm.updateRelease.isPending}
                      onClick={() =>
                        vm.updateRelease.mutate(
                          {
                            releaseId: release.id,
                            input: { releaseNotes: notesDraft },
                          },
                          { onSuccess: () => setNotesState(null) },
                        )
                      }
                      data-testid="release-save-notes"
                    >
                      {vm.updateRelease.isPending ? t('common.saving') : t('projects.saveChanges')}
                    </Button>
                  </>
                )}
              </ProjectRow>
            </ProjectRow>
          </CardHeader>
          <CardContent>
            <Textarea
              rows={14}
              value={notesDraft}
              disabled={!vm.isApprover}
              onChange={event => setNotesState({ releaseId: release.id, draft: event.target.value })}
              placeholder={t('projects.releases.notesPlaceholder')}
              className="font-mono text-xs leading-relaxed"
              data-testid="release-notes-textarea"
            />
          </CardContent>
        </Card>
      )}

      <EditReleaseDialog vm={vm} release={release} open={editOpen} onOpenChange={setEditOpen} />
      <AddReleaseIssuesDialog vm={vm} release={release} open={addIssuesOpen} onOpenChange={setAddIssuesOpen} />
      <PublishReleaseDialog vm={vm} release={release} open={publishOpen} onOpenChange={setPublishOpen} />
      <DeleteReleaseDialog vm={vm} release={release} open={deleteOpen} onOpenChange={setDeleteOpen} />
    </ProjectStack>
  )
}

function CreateReleaseDialog({
  vm,
  open,
  onOpenChange,
}: {
  vm: ProjectsViewModel
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [withStarterChecklist, setWithStarterChecklist] = useState(true)

  const submit = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    vm.createRelease.mutate(
      {
        name: trimmed,
        description: description.trim(),
        targetDate: targetDate || null,
        withStarterChecklist,
      },
      {
        onSuccess: created => {
          onOpenChange(false)
          setName('')
          setDescription('')
          setTargetDate('')
          setWithStarterChecklist(true)
          vm.setSelectedReleaseId(created.id)
        },
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="release-create-dialog">
        <DialogHeader>
          <DialogTitle>{t('projects.releases.createTitle')}</DialogTitle>
          <DialogDescription>{t('projects.releases.createDescription')}</DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-3">
          <Field>
            <FieldLabel>{t('projects.releases.nameLabel')}</FieldLabel>
            <Input
              value={name}
              onChange={event => setName(event.target.value)}
              placeholder={t('projects.releases.namePlaceholder')}
              data-testid="release-create-name"
            />
          </Field>
          <Field>
            <FieldLabel>{t('projects.releases.targetDateLabel')}</FieldLabel>
            <Input
              type="date"
              value={targetDate}
              onChange={event => setTargetDate(event.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel>{t('projects.descriptionLabel')}</FieldLabel>
            <Textarea
              rows={2}
              value={description}
              onChange={event => setDescription(event.target.value)}
              placeholder={t('projects.descriptionPlaceholder')}
            />
          </Field>
          <ProjectRow className="gap-2 pt-1">
            <Checkbox
              checked={withStarterChecklist}
              onCheckedChange={checked => setWithStarterChecklist(checked === true)}
              data-testid="release-starter-checklist"
            />
            <ProjectText className="text-xs text-muted-foreground">
              {t('projects.releases.starterChecklistOption')}
            </ProjectText>
          </ProjectRow>
          {vm.createRelease.error && <FieldError>{vm.createRelease.error.message}</FieldError>}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            className="cursor-pointer"
            disabled={!name.trim() || vm.createRelease.isPending}
            onClick={submit}
            data-testid="release-create-submit"
          >
            {vm.createRelease.isPending ? t('common.saving') : t('projects.releases.createAction')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function EditReleaseDialog({
  vm,
  release,
  open,
  onOpenChange,
}: {
  vm: ProjectsViewModel
  release: ProjectRelease
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <EditReleaseDialogContent key={release.id} vm={vm} release={release} onOpenChange={onOpenChange} />}
    </Dialog>
  )
}

function EditReleaseDialogContent({
  vm,
  release,
  onOpenChange,
}: {
  vm: ProjectsViewModel
  release: ProjectRelease
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(release.name)
  const [description, setDescription] = useState(release.description)
  const [targetDate, setTargetDate] = useState(release.targetDate ?? '')

  return (
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('projects.releases.editTitle')}</DialogTitle>
          <DialogDescription>{t('projects.releases.editDescription')}</DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-3">
          <Field>
            <FieldLabel>{t('projects.releases.nameLabel')}</FieldLabel>
            <Input value={name} onChange={event => setName(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel>{t('projects.releases.targetDateLabel')}</FieldLabel>
            <Input type="date" value={targetDate} onChange={event => setTargetDate(event.target.value)} />
          </Field>
          <Field>
            <FieldLabel>{t('projects.descriptionLabel')}</FieldLabel>
            <Textarea rows={3} value={description} onChange={event => setDescription(event.target.value)} />
          </Field>
          {vm.updateRelease.error && <FieldError>{vm.updateRelease.error.message}</FieldError>}
        </FieldGroup>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            className="cursor-pointer"
            disabled={!name.trim() || vm.updateRelease.isPending}
            onClick={() =>
              vm.updateRelease.mutate(
                {
                  releaseId: release.id,
                  input: { name: name.trim(), description, targetDate: targetDate || null },
                },
                { onSuccess: () => onOpenChange(false) },
              )
            }
          >
            {vm.updateRelease.isPending ? t('common.saving') : t('projects.saveChanges')}
          </Button>
        </DialogFooter>
      </DialogContent>
  )
}

function AddReleaseIssuesDialog({
  vm,
  release,
  open,
  onOpenChange,
}: {
  vm: ProjectsViewModel
  release: ProjectRelease
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <AddReleaseIssuesDialogContent key={release.id} vm={vm} release={release} onOpenChange={onOpenChange} />}
    </Dialog>
  )
}

function AddReleaseIssuesDialogContent({
  vm,
  release,
  onOpenChange,
}: {
  vm: ProjectsViewModel
  release: ProjectRelease
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [search, setSearch] = useState('')
  const [bulkSprintId, setBulkSprintId] = useState('')
  const [bulkEpicId, setBulkEpicId] = useState('')

  const alreadyInIds = useMemo(() => new Set(release.issues.map(i => i.id)), [release.issues])
  const candidateIssues = useMemo(() => {
    const q = search.trim().toLowerCase()
    return vm.allWorkIssues.filter(issue => {
      if (issue.type !== 'story' && issue.type !== 'task' && issue.type !== 'bug') return false
      if (alreadyInIds.has(issue.id)) return false
      if (!q) return true
      return issue.title.toLowerCase().includes(q) || issue.key.toLowerCase().includes(q)
    })
  }, [vm.allWorkIssues, alreadyInIds, search])

  const toggleId = (id: string, checked: boolean) => {
    setSelectedIds(prev => (checked ? [...prev, id] : prev.filter(x => x !== id)))
  }

  return (
      <DialogContent className="sm:max-w-lg" data-testid="release-add-issues-dialog">
        <DialogHeader>
          <DialogTitle>{t('projects.releases.addIssuesTitle')}</DialogTitle>
          <DialogDescription>{t('projects.releases.addIssuesDescription')}</DialogDescription>
        </DialogHeader>

        <ProjectStack className="gap-3">
          {(vm.sprints.length > 0 || vm.epicList.length > 0) && (
            <ProjectRow className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {vm.sprints.length > 0 && (
                <Field>
                  <FieldLabel className="text-xs">{t('projects.releases.bulkFromSprint')}</FieldLabel>
                  <Select value={bulkSprintId} onValueChange={setBulkSprintId}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder={t('projects.sprintLabel')} />
                    </SelectTrigger>
                    <SelectContent>
                      {vm.sprints.map(sprint => (
                        <SelectItem key={sprint.id} value={sprint.id}>{sprint.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
              {vm.epicList.length > 0 && (
                <Field>
                  <FieldLabel className="text-xs">{t('projects.releases.bulkFromEpic')}</FieldLabel>
                  <Select value={bulkEpicId} onValueChange={setBulkEpicId}>
                    <SelectTrigger className="h-8 text-xs">
                      <SelectValue placeholder={t('projects.epicLabel')} />
                    </SelectTrigger>
                    <SelectContent>
                      {vm.epicList.map(epic => (
                        <SelectItem key={epic.id} value={epic.id}>
                          {`${epic.featureCode ?? epic.key} · ${epic.title}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              )}
            </ProjectRow>
          )}

          <Input
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder={t('projects.searchPlaceholder')}
            className="h-8 text-xs"
          />

          <ProjectStack className="max-h-60 gap-1 overflow-hidden rounded-md border border-border p-1.5">
            {candidateIssues.length === 0 ? (
              <ProjectPane className="p-4 text-center">
                <FieldDescription className="text-xs">{t('projects.releases.noCandidateIssues')}</FieldDescription>
              </ProjectPane>
            ) : (
              candidateIssues.slice(0, 10).map(issue => (
                <ProjectRow
                  key={issue.id}
                  className="cursor-pointer justify-between gap-2 rounded-sm px-2 py-1.5 hover:bg-accent/40"
                  onClick={() => toggleId(issue.id, !selectedIds.includes(issue.id))}
                >
                  <ProjectRow className="min-w-0 flex-1 gap-2">
                    <Checkbox
                      checked={selectedIds.includes(issue.id)}
                      onCheckedChange={checked => toggleId(issue.id, checked === true)}
                    />
                    <ProjectText className="font-mono text-xs text-muted-foreground">
                      {issue.ticketCode ?? issue.key}
                    </ProjectText>
                    <ProjectText className="truncate text-xs font-medium">{issue.title}</ProjectText>
                  </ProjectRow>
                  {issue.releaseName && (
                    <Badge variant="outline" className="text-xs font-normal">{issue.releaseName}</Badge>
                  )}
                </ProjectRow>
              ))
            )}
          </ProjectStack>
        </ProjectStack>

        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            className="cursor-pointer"
            disabled={(selectedIds.length === 0 && !bulkSprintId && !bulkEpicId) || vm.assignReleaseIssues.isPending}
            onClick={() =>
              vm.assignReleaseIssues.mutate(
                {
                  releaseId: release.id,
                  input: {
                    addIssueIds: selectedIds,
                    ...(bulkSprintId ? { addFromSprintId: bulkSprintId } : {}),
                    ...(bulkEpicId ? { addFromEpicId: bulkEpicId } : {}),
                  },
                },
                { onSuccess: () => onOpenChange(false) },
              )
            }
            data-testid="release-add-issues-submit"
          >
            {vm.assignReleaseIssues.isPending ? t('common.saving') : t('projects.releases.addIssuesSubmit')}
          </Button>
        </DialogFooter>
      </DialogContent>
  )
}

function PublishReleaseDialog({
  vm,
  release,
  open,
  onOpenChange,
}: {
  vm: ProjectsViewModel
  release: ProjectRelease
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <PublishReleaseDialogContent key={release.id} vm={vm} release={release} onOpenChange={onOpenChange} />}
    </Dialog>
  )
}

function PublishReleaseDialogContent({
  vm,
  release,
  onOpenChange,
}: {
  vm: ProjectsViewModel
  release: ProjectRelease
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  const plannedOthers = vm.releaseList.filter(r => r.id !== release.id && r.status === 'planned')
  const [action, setAction] = useState<'keep' | 'unassign' | 'move'>('keep')
  const [targetReleaseId, setTargetReleaseId] = useState(() => plannedOthers[0]?.id ?? '')

  const incompleteIssues = release.issues.filter(i => i.status !== 'done')
  const uncheckedCount = release.checklist.filter(i => !i.done).length

  return (
      <DialogContent data-testid="release-publish-dialog">
        <DialogHeader>
          <DialogTitle>{t('projects.releases.publishTitle', { name: release.name })}</DialogTitle>
          <DialogDescription>{t('projects.releases.publishDescription')}</DialogDescription>
        </DialogHeader>

        <ProjectStack className="gap-3">
          {(incompleteIssues.length > 0 || uncheckedCount > 0) && (
            <Alert>
              <AlertTitle>{t('projects.releases.publishWarningTitle')}</AlertTitle>
              <AlertDescription>
                {t('projects.releases.publishWarningBody', {
                  issues: incompleteIssues.length,
                  checklist: uncheckedCount,
                })}
              </AlertDescription>
            </Alert>
          )}

          {incompleteIssues.length > 0 && (
            <Field>
              <FieldLabel className="text-xs">{t('projects.releases.incompleteHandlingLabel')}</FieldLabel>
              <Select value={action} onValueChange={v => setAction(v as 'keep' | 'unassign' | 'move')}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="keep">{t('projects.releases.incompleteKeep')}</SelectItem>
                  <SelectItem value="unassign">{t('projects.releases.incompleteUnassign')}</SelectItem>
                  {plannedOthers.length > 0 && (
                    <SelectItem value="move">{t('projects.releases.incompleteMove')}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </Field>
          )}

          {action === 'move' && plannedOthers.length > 0 && (
            <Field>
              <FieldLabel className="text-xs">{t('projects.releases.moveToReleaseLabel')}</FieldLabel>
              <Select value={targetReleaseId} onValueChange={setTargetReleaseId}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {plannedOthers.map(rel => (
                    <SelectItem key={rel.id} value={rel.id}>{rel.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        </ProjectStack>

        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            className="cursor-pointer"
            disabled={vm.publishRelease.isPending || (action === 'move' && !targetReleaseId)}
            onClick={() =>
              vm.publishRelease.mutate(
                {
                  releaseId: release.id,
                  input: {
                    incompleteAction: incompleteIssues.length > 0 ? action : 'keep',
                    ...(action === 'move' ? { targetReleaseId } : {}),
                  },
                },
                { onSuccess: () => onOpenChange(false) },
              )
            }
            data-testid="release-publish-confirm"
          >
            {vm.publishRelease.isPending ? t('common.saving') : t('projects.releases.markReleased')}
          </Button>
        </DialogFooter>
      </DialogContent>
  )
}

function DeleteReleaseDialog({
  vm,
  release,
  open,
  onOpenChange,
}: {
  vm: ProjectsViewModel
  release: ProjectRelease
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { t } = useTranslation()
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="release-delete-dialog">
        <DialogHeader>
          <DialogTitle>{t('projects.releases.deleteTitle', { name: release.name })}</DialogTitle>
          <DialogDescription>{t('projects.releases.deleteDescription')}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" className="cursor-pointer" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="destructive"
            className="cursor-pointer"
            disabled={vm.deleteRelease.isPending}
            onClick={() => vm.deleteRelease.mutate(release.id, { onSuccess: () => onOpenChange(false) })}
            data-testid="release-delete-confirm"
          >
            {vm.deleteRelease.isPending ? t('common.saving') : t('common.remove')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
