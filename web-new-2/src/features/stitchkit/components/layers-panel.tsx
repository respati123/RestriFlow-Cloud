import { cn } from 'cn'
import { MoreHorizontal, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { selectedIds, toggleSelection } from '@/components/ui/design-canvas'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { type LayerRow, LayerTree } from '@/components/ui/layer-tree'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import type { StitchkitEditorModel } from '../hooks/use-stitchkit-editor'
import { buildTree, type ScreenDoc, type TreeNode } from '../model/node'

const VOID = new Set(['img', 'input', 'hr', 'br'])

function glyphOf(node: TreeNode): string {
  if (node.componentId) return '◆'
  if (/^h[1-6]$|^p$|^span$|^strong$|^em$|^small$|^label$/.test(node.tag)) return 'T'
  if (node.tag === 'img') return '▣'
  if (node.tag === 'button' || node.tag === 'a') return '◉'
  return node.tag === 'svg' ? '✦' : '#'
}

// The screens and components of the active page with their elements.
export function LayersPanel({
  model,
  onNodeMenu,
}: {
  model: StitchkitEditorModel
  onNodeMenu: (screenId: string, nodeId: string | null, point: { x: number; y: number }) => void
}) {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set())
  const { pageScreens, selection, hover, readOnly } = model
  const picked = useMemo(() => new Set(selectedIds(selection)), [selection])
  const componentNames = useMemo(
    () => new Map(model.screens.filter((d) => d.screen.kind === 'component').map((d) => [d.screen.id, d.screen.name])),
    [model.screens],
  )

  const rows = useMemo(() => {
    const out: LayerRow[] = []
    const ordered = [
      ...pageScreens.filter((d) => d.screen.kind === 'screen'),
      ...pageScreens.filter((d) => d.screen.kind === 'component').sort((a, b) => a.screen.name.localeCompare(b.screen.name)),
    ]
    const label = (n: TreeNode) =>
      n.name ??
      (n.componentId
        ? (componentNames.get(n.componentId) ?? t('stitchkit.layers.instance'))
        : n.text
          ? n.text.length > 28
            ? `${n.text.slice(0, 28)}…`
            : n.text
          : n.tag)
    const walk = (doc: ScreenDoc, node: TreeNode, depth: number) => {
      const open = !collapsed.has(node.id)
      out.push({
        id: node.id,
        groupId: doc.screen.id,
        label: label(node),
        detail: node.componentId ? (node.name ? componentNames.get(node.componentId) : undefined) : node.name ? node.tag : undefined,
        depth,
        instance: !!node.componentId,
        expandable: node.children.length > 0,
        open,
        selected: picked.has(node.id),
        hovered: hover.nodeId === node.id,
        leaf: VOID.has(node.tag) || !!node.componentId,
        glyph: glyphOf(node),
      })
      if (open) for (const child of node.children) walk(doc, child, depth + 1)
    }
    for (const doc of ordered) {
      const id = doc.screen.id
      const open = !collapsed.has(id)
      out.push({
        id,
        groupId: id,
        label: doc.screen.name,
        detail: String(doc.nodes.length),
        depth: 0,
        head: true,
        instance: doc.screen.kind === 'component',
        expandable: doc.nodes.length > 0,
        open,
        selected: selection.screenId === id && !selection.nodeId,
        hovered: false,
        leaf: false,
        glyph: doc.screen.kind === 'component' ? '◆' : '▢',
      })
      if (open) for (const root of buildTree(doc.nodes)) walk(doc, root, 1)
    }
    return out
  }, [pageScreens, collapsed, picked, hover.nodeId, selection, componentNames, t])

  return (
    <ProjectStack className="min-h-0 flex-1">
      <ScrollArea className="min-h-0 flex-1">
        <LayerTree
          rows={rows}
          draggable={!readOnly}
          labels={{ toggle: t('stitchkit.layers.toggle') }}
          onSelect={(row, additive) =>
            model.select(
              row.head
                ? { screenId: row.id, nodeId: null }
                : additive
                  ? toggleSelection(selection, row.groupId, row.id)
                  : { screenId: row.groupId, nodeId: row.id },
            )
          }
          onToggle={(row) =>
            setCollapsed((current) => {
              const next = new Set(current)
              if (!next.delete(row.id)) next.add(row.id)
              return next
            })
          }
          onHover={(row) => model.setHover(row && !row.head ? { screenId: row.groupId, nodeId: row.id } : { screenId: null, nodeId: null })}
          onContextMenu={(row, point) => onNodeMenu(row.groupId, row.head ? null : row.id, point)}
          onDrop={(groupId, dragId, targetId, zone) => model.moveNode(groupId, dragId, targetId, zone)}
        />
      </ScrollArea>
    </ProjectStack>
  )
}

// The pages of the project; the active one carries the rename and delete actions.
export function PagesSection({
  model,
  onPageMenu,
  onPageContext,
}: {
  model: StitchkitEditorModel
  onPageMenu: (action: 'create' | 'rename' | 'delete') => void
  onPageContext: (pageId: string, point: { x: number; y: number }) => void
}) {
  const { t } = useTranslation()
  const { readOnly } = model
  return (
    <ProjectStack className="gap-1 border-b border-border p-2" data-testid="stitchkit-pages">
      <ProjectRow className="items-center justify-between px-1">
        <ProjectText className="text-xs/4 font-medium tracking-wider text-muted-foreground uppercase">
          {t('stitchkit.pages.title')}
        </ProjectText>
        {!readOnly && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('stitchkit.pages.create')}
            onClick={() => onPageMenu('create')}
            data-testid="stitchkit-page-create"
          >
            <Plus />
          </Button>
        )}
      </ProjectRow>
      <ScrollArea className="max-h-40">
        <ProjectStack className="gap-0.5">
          {model.pages.map((page) => {
            const active = page.id === model.pageId
            return (
              <ProjectRow
                key={page.id}
                className={cn('items-center rounded-md', active ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/60')}
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 min-w-0 flex-1 justify-start px-2 font-normal hover:bg-transparent"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => model.openPage(page.id)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    onPageContext(page.id, { x: e.clientX, y: e.clientY })
                  }}
                  data-testid="stitchkit-page"
                  data-page-id={page.id}
                >
                  <ProjectText className="truncate text-xs/4">{page.name}</ProjectText>
                </Button>
                {active && !readOnly && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={t('stitchkit.pages.actions')}
                        data-testid="stitchkit-page-actions"
                      >
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onSelect={() => onPageMenu('rename')}>{t('stitchkit.pages.rename')}</DropdownMenuItem>
                      <DropdownMenuItem variant="destructive" disabled={model.pages.length < 2} onSelect={() => onPageMenu('delete')}>
                        {t('stitchkit.pages.delete')}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </ProjectRow>
            )
          })}
        </ProjectStack>
      </ScrollArea>
    </ProjectStack>
  )
}
