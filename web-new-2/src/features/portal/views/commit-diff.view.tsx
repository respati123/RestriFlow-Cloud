import { ChevronRight, Copy, Folder, PanelLeft } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { FieldDescription, FieldGroup } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import { type DiffStatus, diffTrees, type NodeDiff } from '../utils/commit-diff'
import { methodLabelClass } from '../utils/request-documentation.utils'
import { EmptyView, ErrorView, LoadingView } from './state.view'

interface TreeFolder {
  name: string
  path: string
  folders: Map<string, TreeFolder>
  files: NodeDiff[]
}

function buildFolderTree(diffs: NodeDiff[]): TreeFolder {
  const root: TreeFolder = { name: '', path: '', folders: new Map(), files: [] }
  for (const diff of diffs) {
    const parts = diff.path.split(' / ')
    let current = root
    for (let i = 0; i < parts.length - 1; i += 1) {
      const part = parts[i]
      const nextPath = current.path ? `${current.path} / ${part}` : part
      let child = current.folders.get(part)
      if (!child) {
        child = { name: part, path: nextPath, folders: new Map(), files: [] }
        current.folders.set(part, child)
      }
      current = child
    }
    current.files.push(diff)
  }
  return root
}

function statusBadgeClass(status: DiffStatus): string {
  if (status === 'added') return 'border-success/25 bg-success/10 text-success'
  if (status === 'removed') return 'border-destructive/25 bg-destructive/10 text-destructive'
  return 'border-warning/25 bg-warning/10 text-warning'
}

function statusLetterClass(status: DiffStatus): string {
  if (status === 'added') return 'text-success'
  if (status === 'removed') return 'text-destructive'
  return 'text-warning'
}

function statusLabelKey(node: NodeDiff): string {
  if (node.kind === 'folder') {
    if (node.status === 'added') return 'workspace.folderDiffStatus.added'
    if (node.status === 'removed') return 'workspace.folderDiffStatus.removed'
    return 'workspace.folderDiffStatus.modified'
  }
  if (node.status === 'added') return 'workspace.diffStatus.added'
  if (node.status === 'removed') return 'workspace.diffStatus.removed'
  return 'workspace.diffStatus.modified'
}

export function CommitDiffDetailView({ vm }: { vm: PortalViewModel }) {
  return <CommitDiffDetailContent key={vm.selectedCommitId ?? 'none'} vm={vm} />
}

function CommitDiffDetailContent({ vm }: { vm: PortalViewModel }) {
  const { t } = useTranslation()
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [fileFilter, setFileFilter] = useState('')
  const [codeQuery, setCodeQuery] = useState('')
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set())
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const detail = vm.selectedCommitDetail.data
  const parentId = detail?.parentIds?.[0]
  const waitingForParent = !!parentId && vm.selectedCommitParent.isPending
  const diffs = useMemo(
    () => (detail && !waitingForParent ? diffTrees(vm.selectedCommitParent.data?.tree ?? [], detail.tree ?? []) : []),
    [detail, waitingForParent, vm.selectedCommitParent.data?.tree],
  )
  const activeNodeId = selectedNodeId && diffs.some((item) => item.id === selectedNodeId) ? selectedNodeId : (diffs[0]?.id ?? null)

  const filteredTreeDiffs = useMemo(() => {
    const needle = fileFilter.trim().toLowerCase()
    if (!needle) return diffs
    return diffs.filter((item) => item.path.toLowerCase().includes(needle))
  }, [diffs, fileFilter])

  const visibleDiffs = useMemo(() => {
    const needle = codeQuery.trim().toLowerCase()
    if (!needle) return diffs
    return diffs.filter(
      (item) => item.path.toLowerCase().includes(needle) || item.lines.some((line) => line.text.toLowerCase().includes(needle)),
    )
  }, [diffs, codeQuery])

  const folderTree = useMemo(() => buildFolderTree(filteredTreeDiffs), [filteredTreeDiffs])
  const allExpanded = visibleDiffs.length > 0 && visibleDiffs.every((item) => expandedIds.has(item.id))

  const toggleNode = (id: string, open: boolean) => {
    setExpandedIds((prev) => {
      const next = new Set(prev)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const toggleAll = () => {
    if (allExpanded) setExpandedIds(new Set())
    else setExpandedIds(new Set(visibleDiffs.map((item) => item.id)))
  }

  const selectFile = (id: string) => {
    setSelectedNodeId(id)
    setExpandedIds((prev) => {
      const next = new Set(prev)
      next.add(id)
      return next
    })
    document.getElementById(`commit-diff-node-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  const copyPath = (id: string, path: string) => {
    void navigator.clipboard?.writeText(path)
    setCopiedId(id)
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500)
  }

  return (
    <FieldGroup className="min-w-0 max-w-full gap-4" data-testid="commit-diff-detail">
      {vm.selectedCommitDetail.isPending || waitingForParent ? (
        <LoadingView />
      ) : vm.selectedCommitDetail.error ? (
        <ErrorView error={vm.selectedCommitDetail.error} retry={() => void vm.selectedCommitDetail.refetch()} />
      ) : vm.selectedCommitParent.error ? (
        <ErrorView error={vm.selectedCommitParent.error} retry={() => void vm.selectedCommitParent.refetch()} />
      ) : diffs.length === 0 ? (
        <EmptyView title={t('workspace.diffNoChangesTitle')} description={t('workspace.diffNoChangesDescription')} />
      ) : (
        <FieldGroup
          className={`grid min-w-0 max-w-full items-start gap-4 ${sidebarOpen ? 'lg:grid-cols-[260px_minmax(0,1fr)]' : 'grid-cols-1'}`}
        >
          {sidebarOpen && (
            <Card
              className="gap-2 rounded-lg p-3 shadow-none lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] lg:flex-col"
              data-testid="commit-diff-file-nav"
            >
              <CardHeader className="shrink-0 px-0 py-0">
                <Input
                  value={fileFilter}
                  onChange={(event) => setFileFilter(event.target.value)}
                  placeholder={t('workspace.filterFilesPlaceholder')}
                  className="h-8 text-xs"
                  data-testid="commit-diff-file-filter"
                />
              </CardHeader>
              <CardContent className="min-h-0 flex-1 px-0">
                <ScrollArea className="pr-1" viewportClassName="max-h-[calc(100vh-8rem)]">
                  <FolderBranch folder={folderTree} activeNodeId={activeNodeId} onSelect={selectFile} />
                </ScrollArea>
              </CardContent>
            </Card>
          )}

          <FieldGroup className="min-w-0 max-w-full gap-3">
            <Card className="w-full min-w-0 rounded-lg py-0 shadow-none">
              <CardContent className="flex flex-wrap items-center gap-2 px-3 py-3">
                <Button
                  variant="outline"
                  size="icon-sm"
                  className="shrink-0 cursor-pointer"
                  onClick={() => setSidebarOpen((prev) => !prev)}
                  aria-label={t('workspace.toggleFileTree')}
                  data-testid="commit-diff-toggle-tree"
                >
                  <PanelLeft className="size-4" />
                </Button>
                <Input
                  value={codeQuery}
                  onChange={(event) => setCodeQuery(event.target.value)}
                  placeholder={t('workspace.searchCodePlaceholder')}
                  className="h-8 min-w-0 flex-1 text-xs sm:max-w-72"
                  data-testid="commit-diff-code-search"
                />
                <CardDescription className="ml-auto whitespace-nowrap text-xs">
                  {detail?.id.slice(0, 7)} · {t('workspace.diffFilesChanged', { count: visibleDiffs.length })}
                </CardDescription>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 shrink-0 cursor-pointer text-xs"
                  onClick={toggleAll}
                  data-testid="commit-diff-toggle-all"
                >
                  {allExpanded ? t('workspace.collapseAll') : t('workspace.expandAll')}
                </Button>
              </CardContent>
            </Card>

            <FieldGroup className="min-w-0 max-w-full gap-2" data-testid="commit-diff-list">
              {visibleDiffs.length === 0 ? (
                <EmptyView title={t('workspace.diffNoMatchTitle')} description={t('workspace.diffNoMatchDescription')} />
              ) : (
                visibleDiffs.map((node) => {
                  const isOpen = expandedIds.has(node.id)
                  let beforeLine = 0
                  let afterLine = 0
                  return (
                    <Collapsible
                      key={node.id}
                      open={isOpen}
                      onOpenChange={(open) => toggleNode(node.id, open)}
                      className="min-w-0 max-w-full"
                    >
                      <Card
                        id={`commit-diff-node-${node.id}`}
                        className="w-full min-w-0 gap-0 overflow-hidden rounded-lg py-0 shadow-none"
                        data-testid={`commit-diff-node-${node.id}`}
                      >
                        <CardContent className="flex min-w-0 items-center gap-2 px-3 py-2 hover:bg-accent/50">
                          <CollapsibleTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              className="h-8 min-w-0 flex-1 cursor-pointer items-center justify-start gap-2 overflow-hidden px-1 py-0 text-left font-normal hover:bg-transparent"
                              data-testid={`commit-diff-trigger-${node.id}`}
                            >
                              <ChevronRight
                                aria-hidden="true"
                                className={`size-4 shrink-0 text-muted-foreground transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
                              />
                              {node.kind === 'folder' ? (
                                <Folder className="size-4 shrink-0 text-muted-foreground" />
                              ) : (
                                <CardDescription
                                  className={`w-14 shrink-0 text-left font-mono text-xs leading-none font-medium ${methodLabelClass(node.method)}`}
                                >
                                  {node.method ?? 'GET'}
                                </CardDescription>
                              )}
                              <CardDescription className="min-w-0 flex-1 truncate text-left font-mono text-xs leading-none font-medium text-foreground">
                                {node.path}
                              </CardDescription>
                            </Button>
                          </CollapsibleTrigger>

                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="size-7 shrink-0 cursor-pointer text-muted-foreground"
                            onClick={() => copyPath(node.id, node.path)}
                            aria-label={t('common.copy')}
                            data-testid={`commit-diff-copy-${node.id}`}
                          >
                            <Copy className="size-3.5" />
                          </Button>
                          {copiedId === node.id && (
                            <CardDescription className="shrink-0 text-xs leading-none text-success">{t('common.copied')}</CardDescription>
                          )}
                          <CardDescription className="shrink-0 font-mono text-xs leading-none font-medium text-success">
                            +{node.additions}
                          </CardDescription>
                          <CardDescription className="shrink-0 font-mono text-xs leading-none font-medium text-destructive">
                            -{node.deletions}
                          </CardDescription>
                          <Badge variant="outline" className={`shrink-0 ${statusBadgeClass(node.status)}`}>
                            {t(statusLabelKey(node))}
                          </Badge>
                        </CardContent>

                        <CollapsibleContent>
                          <CardContent className="border-t border-border px-0 py-0">
                            <Table className="w-full table-fixed">
                              <TableBody>
                                {node.lines.map((line, index) => {
                                  const leftNum = line.type === 'add' ? '' : String(++beforeLine)
                                  const rightNum = line.type === 'remove' ? '' : String(++afterLine)
                                  const prefix = line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '
                                  const rowTone =
                                    line.type === 'add'
                                      ? 'bg-success/10 hover:bg-success/15'
                                      : line.type === 'remove'
                                        ? 'bg-destructive/10 hover:bg-destructive/15'
                                        : 'hover:bg-transparent'
                                  const textTone =
                                    line.type === 'add' ? 'text-success' : line.type === 'remove' ? 'text-destructive' : 'text-foreground'
                                  return (
                                    // biome-ignore lint/suspicious/noArrayIndexKey: diff rows come from one ordered list and repeat their node id
                                    <TableRow key={`${node.id}-${index}`} className={`border-0 ${rowTone}`}>
                                      <TableCell className="w-11 select-none border-r border-border px-2 py-0.5 text-right font-mono text-xs text-muted-foreground">
                                        {leftNum}
                                      </TableCell>
                                      <TableCell className="w-11 select-none border-r border-border px-2 py-0.5 text-right font-mono text-xs text-muted-foreground">
                                        {rightNum}
                                      </TableCell>
                                      <TableCell className={`whitespace-pre-wrap break-all px-3 py-0.5 font-mono text-xs ${textTone}`}>
                                        {`${prefix} ${line.text}`}
                                      </TableCell>
                                    </TableRow>
                                  )
                                })}
                              </TableBody>
                            </Table>
                          </CardContent>
                        </CollapsibleContent>
                      </Card>
                    </Collapsible>
                  )
                })
              )}
            </FieldGroup>
          </FieldGroup>
        </FieldGroup>
      )}
    </FieldGroup>
  )
}

function FolderBranch({
  folder,
  activeNodeId,
  onSelect,
}: {
  folder: TreeFolder
  activeNodeId: string | null
  onSelect: (id: string) => void
}) {
  const childFolders = [...folder.folders.values()]
  return (
    <FieldGroup className="gap-0.5">
      {childFolders.map((child) => (
        <FolderGroup key={child.path} folder={child} activeNodeId={activeNodeId} onSelect={onSelect} />
      ))}
      {folder.files.map((file) => {
        const name = file.path.split(' / ').pop() ?? file.path
        const isActive = activeNodeId === file.id
        return (
          <Button
            key={file.id}
            variant="ghost"
            className={`h-auto min-h-8 w-full cursor-pointer justify-between gap-2 px-2 py-1.5 text-left font-normal ${
              isActive ? 'bg-selected text-selected-foreground hover:bg-selected' : ''
            }`}
            onClick={() => onSelect(file.id)}
            data-testid={`commit-diff-nav-${file.id}`}
          >
            {file.kind === 'folder' && <Folder className="size-3.5 shrink-0 text-muted-foreground" />}
            <FieldDescription
              className={`min-w-0 flex-1 truncate text-left text-xs ${
                isActive ? 'font-medium text-selected-foreground' : 'text-foreground'
              }`}
            >
              {name}
            </FieldDescription>
            <FieldDescription className={`shrink-0 font-mono text-xs font-medium ${statusLetterClass(file.status)}`}>
              {file.status === 'added' ? 'A' : file.status === 'removed' ? 'D' : 'M'}
            </FieldDescription>
          </Button>
        )
      })}
    </FieldGroup>
  )
}

function FolderGroup({
  folder,
  activeNodeId,
  onSelect,
}: {
  folder: TreeFolder
  activeNodeId: string | null
  onSelect: (id: string) => void
}) {
  const [open, setOpen] = useState(true)
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <CollapsibleTrigger asChild>
        <Button variant="ghost" className="h-auto min-h-8 w-full cursor-pointer justify-start gap-1.5 px-2 py-1 text-left font-normal">
          <ChevronRight
            aria-hidden="true"
            className={`size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
          />
          <Folder className="size-3.5 shrink-0 text-muted-foreground" />
          <FieldDescription className="min-w-0 flex-1 truncate text-left text-xs font-medium text-foreground">
            {folder.name}
          </FieldDescription>
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="pl-4">
        <FolderBranch folder={folder} activeNodeId={activeNodeId} onSelect={onSelect} />
      </CollapsibleContent>
    </Collapsible>
  )
}
