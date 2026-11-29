import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight, Folder } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { FieldDescription, FieldGroup, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ScrollArea } from '@/components/ui/scroll-area'
import { collectionsPreviewDefaultRequest, collectionsPreviewTree } from '../data/collections-preview.data'
import type { ApiNode } from '../models/portal.model'
import type { PortalViewModel } from '../hooks/use-portal.viewmodel'
import { methodLabelClass } from '../utils/request-documentation.utils'
import { EndpointDocumentView } from './endpoint-document.view'
import { ChartSkeleton, EmptyView, ErrorView, RowsSkeleton } from './state.view'

function countRequests(nodes: ApiNode[]): number {
  return nodes.reduce((total, node) => {
    return total + (node.kind === 'request' ? 1 : countRequests(node.children ?? []))
  }, 0)
}

function containsRequest(nodes: ApiNode[], id: string | undefined): boolean {
  if (!id) return false
  return nodes.some(node => node.id === id || containsRequest(node.children ?? [], id))
}

function hasRequestMatch(nodes: ApiNode[], query: string): boolean {
  if (!query) return true
  const normalizedQuery = query.toLowerCase()
  return nodes.some(node => {
    if (node.kind === 'folder') return hasRequestMatch(node.children ?? [], query)
    return `${node.name} ${node.url ?? ''}`.toLowerCase().includes(normalizedQuery)
  })
}

function RequestRow({
  node,
  select,
  selected,
}: {
  node: ApiNode
  select: (node: ApiNode) => void
  selected: boolean
}) {
  return (
    <Button
      data-testid={`collection-request-${node.id}`}
      data-selected={selected || undefined}
      aria-pressed={selected}
      variant="ghost"
      className="h-auto min-h-9 w-full cursor-pointer items-center justify-start gap-2 px-2 py-1.5 text-left font-normal data-[selected=true]:bg-selected data-[selected=true]:text-selected-foreground"
      onClick={() => select(node)}
    >
      <FieldTitle className={`w-12 shrink-0 justify-start font-mono text-xs leading-none font-medium ${methodLabelClass(node.method ?? 'GET')}`}>
        {node.method ?? 'GET'}
      </FieldTitle>
      <FieldTitle
        className={`min-w-0 flex-1 truncate justify-start text-left text-xs leading-snug ${
          selected ? 'font-medium text-selected-foreground' : 'font-normal text-foreground'
        }`}
      >
        {node.name}
      </FieldTitle>
    </Button>
  )
}

function FolderNode({
  node,
  select,
  query,
  selectedId,
}: {
  node: ApiNode
  select: (node: ApiNode) => void
  query: string
  selectedId?: string
}) {
  const { t } = useTranslation()
  const children = node.children ?? []
  const containsSelected = containsRequest(children, selectedId)
  const containsMatches = hasRequestMatch(children, query)
  const [manualState, setManualState] = useState<{ selectedId?: string; open: boolean } | null>(null)
  const open = query
    ? containsMatches
    : (manualState && manualState.selectedId === selectedId ? manualState.open : containsSelected)

  if (query && !containsMatches) return null

  return (
    <Collapsible open={open} onOpenChange={nextOpen => setManualState({ selectedId, open: nextOpen })}>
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
          <Badge variant="outline" className="shrink-0">{countRequests(children)}</Badge>
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="data-[state=closed]:animate-none data-[state=open]:animate-none">
        <Tree
          nodes={children}
          select={select}
          query={query}
          selectedId={selectedId}
          className="ml-3 border-l border-border pl-2 pb-1"
        />
      </CollapsibleContent>
    </Collapsible>
  )
}

function Tree({
  nodes,
  select,
  query,
  selectedId,
  className,
}: {
  nodes: ApiNode[]
  select: (node: ApiNode) => void
  query: string
  selectedId?: string
  className?: string
}) {
  return (
    <FieldGroup className={`gap-0.5 ${className ?? ''}`}>
      {nodes.map(node => {
        if (node.kind === 'folder') {
          return (
            <FolderNode
              key={node.id}
              node={node}
              select={select}
              query={query}
              selectedId={selectedId}
            />
          )
        }

        if (query && !`${node.name} ${node.url}`.toLowerCase().includes(query.toLowerCase())) {
          return null
        }

        return (
          <RequestRow
            key={node.id}
            node={node}
            select={select}
            selected={node.id === selectedId}
          />
        )
      })}
    </FieldGroup>
  )
}

export function CollectionsView({ vm }: { vm: PortalViewModel }) {
  const { t } = useTranslation()
  const [previewRequested, setPreviewRequested] = useState(false)
  const syncedTree = vm.snapshot.data?.tree ?? []

  // The tree card and its filter render at once; only the tree and the detail wait for the snapshot.
  const loaded = vm.snapshot.isSuccess
  const isPreview = previewRequested && !syncedTree.length
  const activeSelected = syncedTree.length && vm.selected?.id.startsWith('sample-') ? null : vm.selected
  const tree = isPreview ? collectionsPreviewTree : syncedTree

  if (loaded && !tree.length) {
    return (
      <FieldGroup className="items-center gap-4 py-4">
        <EmptyView
          title={t('collections.noCollections')}
          description={t('collections.noCollectionsDescription')}
        />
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
              <FieldDescription className="max-w-[72ch] break-words text-xs">
                {t('collections.sampleDescription')}
              </FieldDescription>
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

      <FieldGroup className="grid min-w-0 max-w-full items-start gap-5 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Card
          className="gap-2 rounded-lg p-3 shadow-none lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] lg:flex-col"
          data-testid="collections-tree-card"
        >
          <CardHeader className="shrink-0 px-0 py-0">
            <Input
              value={vm.search}
              onChange={event => vm.setSearch(event.target.value)}
              placeholder={t('shell.findRequest')}
              className="h-8 text-xs"
              data-testid="collections-tree-filter"
            />
          </CardHeader>
          <CardContent className="min-h-0 flex-1 px-0">
            <ScrollArea className="pr-1" viewportClassName="max-h-[calc(100vh-8rem)]" data-testid="collections-tree-scroll">
              {vm.snapshot.isPending ? (
                <RowsSkeleton rows={8} />
              ) : vm.snapshot.error ? (
                <ErrorView error={vm.snapshot.error} retry={() => void vm.snapshot.refetch()} />
              ) : (
                <Tree
                  nodes={tree}
                  select={vm.setSelected}
                  query={vm.search}
                  selectedId={activeSelected?.id}
                />
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        <FieldGroup className="min-w-0 max-w-full" data-testid="collections-detail-scroll">
          {vm.snapshot.isPending ? (
            <ChartSkeleton />
          ) : activeSelected ? (
            <EndpointDocumentView key={activeSelected.id} request={activeSelected} />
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
