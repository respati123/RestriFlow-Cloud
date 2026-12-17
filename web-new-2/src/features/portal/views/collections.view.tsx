import { ChevronRight, Download, Folder } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { FieldDescription, FieldGroup, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { collectionsPreviewDefaultRequest, collectionsPreviewTree } from '../data/collections-preview.data'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import type { ApiNode } from '../models/portal.model'
import { buildOpenApiSpec } from '../utils/openapi-export'
import { methodLabelClass } from '../utils/request-documentation.utils'
import { EndpointDocumentView } from './endpoint-document.view'
import { ChartSkeleton, EmptyView, ErrorView, RowsSkeleton } from './state.view'

interface TreeFilter {
  query: string
  method: string | null
  deprecatedOnly: boolean
}

const METHOD_ORDER = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']

function isFilterActive(filter: TreeFilter): boolean {
  return Boolean(filter.query.trim() || filter.method || filter.deprecatedOnly)
}

function matchesRequest(node: ApiNode, filter: TreeFilter): boolean {
  if (node.kind !== 'request') return false
  const method = (node.method ?? 'GET').toUpperCase()
  if (filter.method && method !== filter.method) return false
  if (filter.deprecatedOnly && !node.deprecated) return false
  const query = filter.query.trim().toLowerCase()
  if (!query) return true
  return `${method} ${node.name} ${node.url ?? ''} ${node.documentation ?? ''}`.toLowerCase().includes(query)
}

function collectMeta(nodes: ApiNode[]): { methods: string[]; hasDeprecated: boolean } {
  const seen = new Set<string>()
  let hasDeprecated = false
  const walk = (list: ApiNode[]) => {
    for (const node of list) {
      if (node.kind === 'folder') {
        walk(node.children ?? [])
      } else {
        seen.add((node.method ?? 'GET').toUpperCase())
        if (node.deprecated) hasDeprecated = true
      }
    }
  }
  walk(nodes)
  const methods = [...seen].sort((a, b) => {
    const ai = METHOD_ORDER.indexOf(a)
    const bi = METHOD_ORDER.indexOf(b)
    if (ai >= 0 && bi >= 0) return ai - bi
    if (ai >= 0) return -1
    if (bi >= 0) return 1
    return a.localeCompare(b)
  })
  return { methods, hasDeprecated }
}

function countMatchingRequests(nodes: ApiNode[], filter: TreeFilter): number {
  return nodes.reduce((total, node) => {
    if (node.kind === 'folder') return total + countMatchingRequests(node.children ?? [], filter)
    return total + (matchesRequest(node, filter) ? 1 : 0)
  }, 0)
}

function containsRequest(nodes: ApiNode[], id: string | undefined): boolean {
  if (!id) return false
  return nodes.some((node) => node.id === id || containsRequest(node.children ?? [], id))
}

function downloadJsonFile(fileName: string, content: unknown) {
  const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function RequestRow({ node, select, selected }: { node: ApiNode; select: (node: ApiNode) => void; selected: boolean }) {
  return (
    <Button
      data-testid={`collection-request-${node.id}`}
      data-selected={selected || undefined}
      aria-pressed={selected}
      variant="ghost"
      className="h-auto min-h-9 w-full cursor-pointer items-center justify-start gap-2 px-2 py-1.5 text-left font-normal data-[selected=true]:bg-selected data-[selected=true]:text-selected-foreground"
      onClick={() => select(node)}
    >
      <FieldTitle
        className={`w-12 shrink-0 justify-start font-mono text-xs leading-none font-medium ${methodLabelClass(node.method ?? 'GET')}`}
      >
        {node.method ?? 'GET'}
      </FieldTitle>
      <FieldTitle
        className={`min-w-0 flex-1 truncate justify-start text-left text-xs/4 ${
          selected ? 'font-medium text-selected-foreground' : 'font-normal text-foreground'
        } ${node.deprecated ? 'line-through opacity-70' : ''}`}
      >
        {node.name}
      </FieldTitle>
    </Button>
  )
}

function FolderNode({
  node,
  select,
  filter,
  selectedId,
}: {
  node: ApiNode
  select: (node: ApiNode) => void
  filter: TreeFilter
  selectedId?: string
}) {
  const { t } = useTranslation()
  const children = node.children ?? []
  const filtering = isFilterActive(filter)
  const matchingCount = countMatchingRequests(children, filter)
  const containsSelected = containsRequest(children, selectedId)
  const [manualState, setManualState] = useState<{ selectedId?: string; open: boolean } | null>(null)
  const open = filtering ? matchingCount > 0 : manualState && manualState.selectedId === selectedId ? manualState.open : containsSelected

  if (filtering && matchingCount === 0) return null

  return (
    <Collapsible open={open} onOpenChange={(nextOpen) => setManualState({ selectedId, open: nextOpen })}>
      <CollapsibleTrigger asChild>
        <Button
          variant="ghost"
          className="h-auto min-h-8 w-full cursor-pointer items-center justify-start gap-1.5 px-2 py-1 text-left font-normal"
          aria-label={open ? t('collections.collapse', { name: node.name }) : t('collections.expand', { name: node.name })}
        >
          <ChevronRight
            aria-hidden="true"
            className={`size-3.5 shrink-0 text-muted-foreground transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
          />
          <Folder className="size-3.5 shrink-0 text-muted-foreground" />
          <FieldTitle className="min-w-0 flex-1 truncate justify-start text-left text-xs font-medium text-foreground">
            {node.name}
          </FieldTitle>
          <Badge variant="outline" className="shrink-0">
            {matchingCount}
          </Badge>
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="data-[state=closed]:animate-none data-[state=open]:animate-none">
        <Tree nodes={children} select={select} filter={filter} selectedId={selectedId} className="ml-3 border-l border-border pb-1 pl-2" />
      </CollapsibleContent>
    </Collapsible>
  )
}

function Tree({
  nodes,
  select,
  filter,
  selectedId,
  className,
}: {
  nodes: ApiNode[]
  select: (node: ApiNode) => void
  filter: TreeFilter
  selectedId?: string
  className?: string
}) {
  return (
    <FieldGroup className={`gap-0.5 ${className ?? ''}`}>
      {nodes.map((node) => {
        if (node.kind === 'folder') {
          return <FolderNode key={node.id} node={node} select={select} filter={filter} selectedId={selectedId} />
        }

        if (!matchesRequest(node, filter)) {
          return null
        }

        return <RequestRow key={node.id} node={node} select={select} selected={node.id === selectedId} />
      })}
    </FieldGroup>
  )
}

export function CollectionsView({ vm }: { vm: PortalViewModel }) {
  const { t } = useTranslation()
  const [previewRequested, setPreviewRequested] = useState(false)
  const [methodFilter, setMethodFilter] = useState<string | null>(null)
  const [deprecatedOnly, setDeprecatedOnly] = useState(false)
  const syncedTree = vm.collectionTree
  const viewedBranch = vm.branches.find((branch) => branch.id === vm.treeBranchId)
  // A branch names its collection by the id of the top-level folder. Show the folder's name from main when main has it.
  const branchLabel = (branch: { collectionKey: string; name: string }) =>
    `${vm.snapshot.data?.tree.find((node) => node.id === branch.collectionKey)?.name ?? branch.collectionKey} · ${branch.name}`

  // The tree card and its filter render at once; only the tree and the detail wait for the snapshot.
  const loaded = vm.collectionQuery.isSuccess
  const isPreview = previewRequested && !syncedTree.length
  const activeSelected = syncedTree.length && vm.selected?.id.startsWith('sample-') ? null : vm.selected
  const tree = isPreview ? collectionsPreviewTree : syncedTree
  const { methods, hasDeprecated } = useMemo(() => collectMeta(tree), [tree])
  const activeMethod = methodFilter && methods.includes(methodFilter) ? methodFilter : null
  const activeDeprecated = hasDeprecated && deprecatedOnly
  const filter = useMemo<TreeFilter>(
    () => ({ query: vm.search, method: activeMethod, deprecatedOnly: activeDeprecated }),
    [vm.search, activeMethod, activeDeprecated],
  )
  const totalMatches = useMemo(() => countMatchingRequests(tree, filter), [tree, filter])

  const exportOpenApi = () => {
    const title = vm.snapshot.data?.name || 'RestriFlow API'
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    downloadJsonFile(`${slug || 'restriflow'}-openapi.json`, buildOpenApiSpec(title, tree))
  }

  const clearFilters = () => {
    vm.setSearch('')
    setMethodFilter(null)
    setDeprecatedOnly(false)
  }

  if (loaded && !tree.length) {
    return (
      <FieldGroup className="items-center gap-4 py-4">
        <EmptyView title={t('collections.noCollections')} description={t('collections.noCollectionsDescription')} />
        <Button
          variant="outline"
          onClick={() => {
            vm.setSearch('')
            vm.setSelected(collectionsPreviewDefaultRequest)
            setPreviewRequested(true)
          }}
          data-testid="collections-preview-button"
        >
          {t('collections.previewSample')}
        </Button>
      </FieldGroup>
    )
  }

  return (
    <FieldGroup className="min-w-0 max-w-full gap-4" data-testid="collections-view-container">
      {isPreview && (
        <Card className="w-full min-w-0 rounded-lg bg-muted/40 py-0 shadow-none">
          <CardContent className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <FieldGroup className="min-w-0 flex-1 gap-1">
              <FieldTitle className="text-sm">{t('collections.sampleTitle')}</FieldTitle>
              <FieldDescription className="max-w-[72ch] break-words text-xs">{t('collections.sampleDescription')}</FieldDescription>
            </FieldGroup>
            <Button
              variant="ghost"
              size="sm"
              className="shrink-0 cursor-pointer"
              onClick={() => {
                vm.setSelected(null)
                setPreviewRequested(false)
              }}
              data-testid="collections-preview-exit-button"
            >
              {t('collections.exitPreview')}
            </Button>
          </CardContent>
        </Card>
      )}

      <FieldGroup className="grid min-w-0 max-w-full items-start gap-5 lg:grid-cols-[272px_minmax(0,1fr)]">
        <Card
          className="gap-2.5 rounded-lg p-3 shadow-none lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] lg:flex-col"
          data-testid="collections-tree-card"
        >
          <CardHeader className="shrink-0 gap-2 px-0 py-0">
            {vm.snapshot.data?.usesBranches && (
              <FieldGroup className="gap-1.5">
                <Select value={vm.treeBranchId || 'main'} onValueChange={(value) => vm.setTreeBranchId(value === 'main' ? '' : value)}>
                  <SelectTrigger
                    aria-label={t('collections.branchPicker')}
                    className="h-8 w-full text-xs"
                    data-testid="collections-branch-select"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="main">{t('collections.branchMain')}</SelectItem>
                    {vm.branches
                      .filter((branch) => branch.name !== 'main' && !branch.mergedAt)
                      .map((branch) => (
                        <SelectItem key={branch.id} value={branch.id}>
                          {branchLabel(branch)}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                {viewedBranch && (
                  <>
                    <FieldDescription>{t('collections.branchReadOnly', { branch: branchLabel(viewedBranch) })}</FieldDescription>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="cursor-pointer text-xs"
                      onClick={vm.openBranchChanges}
                      data-testid="collections-branch-changes"
                    >
                      {t('collections.branchChanges')}
                    </Button>
                  </>
                )}
              </FieldGroup>
            )}
            <FieldGroup className="flex-row items-center gap-1.5">
              <Input
                value={vm.search}
                onChange={(event) => vm.setSearch(event.target.value)}
                placeholder={t('shell.findRequest')}
                className="h-8 min-w-0 flex-1 text-xs"
                data-testid="collections-tree-filter"
              />
              {tree.length > 0 && (
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  className="size-8 shrink-0 cursor-pointer"
                  onClick={exportOpenApi}
                  title={t('collections.exportOpenApi')}
                  aria-label={t('collections.exportOpenApi')}
                  data-testid="collections-export-openapi"
                >
                  <Download className="size-3.5" />
                </Button>
              )}
            </FieldGroup>

            {(methods.length > 1 || hasDeprecated) && (
              <CardContent className="flex flex-wrap items-center gap-1 px-0">
                <Button
                  type="button"
                  variant={activeMethod === null && !activeDeprecated ? 'secondary' : 'ghost'}
                  size="sm"
                  className="h-6 cursor-pointer px-2 text-[11px]"
                  onClick={() => {
                    setMethodFilter(null)
                    setDeprecatedOnly(false)
                  }}
                  data-testid="collections-method-all"
                >
                  {t('collections.allMethods')}
                </Button>
                {methods.map((method) => (
                  <Button
                    key={method}
                    type="button"
                    variant={activeMethod === method ? 'secondary' : 'ghost'}
                    size="sm"
                    className={`h-6 cursor-pointer px-2 font-mono text-[11px] ${methodLabelClass(method)}`}
                    onClick={() => setMethodFilter((current) => (current === method ? null : method))}
                    data-testid={`collections-method-${method.toLowerCase()}`}
                  >
                    {method}
                  </Button>
                ))}
                {hasDeprecated && (
                  <Button
                    type="button"
                    variant={activeDeprecated ? 'secondary' : 'ghost'}
                    size="sm"
                    className="h-6 cursor-pointer px-2 text-[11px] text-destructive"
                    onClick={() => setDeprecatedOnly((current) => !current)}
                    data-testid="collections-filter-deprecated"
                  >
                    {t('collections.deprecatedOnly')}
                  </Button>
                )}
              </CardContent>
            )}
          </CardHeader>
          <CardContent className="min-h-0 flex-1 px-0">
            <ScrollArea className="pr-1" viewportClassName="max-h-[calc(100vh-11rem)]" data-testid="collections-tree-scroll">
              {vm.collectionQuery.isPending ? (
                <RowsSkeleton rows={8} />
              ) : vm.collectionQuery.error ? (
                <ErrorView error={vm.collectionQuery.error} retry={() => void vm.collectionQuery.refetch()} />
              ) : isFilterActive(filter) && totalMatches === 0 ? (
                <FieldGroup className="items-center gap-2 py-6 text-center">
                  <EmptyView title={t('collections.noFilterMatch')} description={t('collections.noFilterMatchDescription')} />
                  <Button type="button" variant="outline" size="sm" className="cursor-pointer text-xs" onClick={clearFilters}>
                    {t('collections.clearFilters')}
                  </Button>
                </FieldGroup>
              ) : (
                <Tree nodes={tree} select={vm.setSelected} filter={filter} selectedId={activeSelected?.id} />
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        <FieldGroup className="min-w-0 max-w-full" data-testid="collections-detail-scroll">
          {vm.collectionQuery.isPending ? (
            <ChartSkeleton />
          ) : activeSelected ? (
            <EndpointDocumentView
              key={activeSelected.id}
              request={activeSelected}
              workspaceId={vm.workspaceId}
              isPreview={isPreview}
              onOpenProjectLink={vm.openProjectLink}
            />
          ) : (
            <Card className="rounded-lg p-6 shadow-none">
              <EmptyView title={t('collections.selectRequest')} description={t('collections.selectRequestDescription')} />
            </Card>
          )}
        </FieldGroup>
      </FieldGroup>
    </FieldGroup>
  )
}
