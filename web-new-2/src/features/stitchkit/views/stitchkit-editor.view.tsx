import { useQueryClient } from '@tanstack/react-query'
import { cn } from 'cn'
import {
  ArrowLeft,
  Code2,
  Hand,
  LayoutGrid,
  Maximize,
  Maximize2,
  MessageSquare,
  Moon,
  MoreHorizontal,
  MousePointer2,
  Plus,
  Redo2,
  Share2,
  Sun,
  Undo2,
  Workflow,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DesignCanvas, selectedIds } from '@/components/ui/design-canvas'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { PointMenu, type PointMenuEntry } from '@/components/ui/point-menu'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from '@/components/ui/toast'
import { anchorStyle, CanvasComposer, CommentBubble } from '../components/canvas-comment'
import { CodeDialog } from '../components/code-dialog'
import { ConfirmDialog } from '../components/confirm-dialog'
import { EpicDialog } from '../components/epic-dialog'
import { ExportDialog } from '../components/export-dialog'
import { HistoryPanel } from '../components/history-panel'
import { LayersPanel, PagesSection } from '../components/layers-panel'
import { NameDialog } from '../components/name-dialog'
import { ReferencesDialog } from '../components/references-dialog'
import { ReleasesDialog } from '../components/releases-dialog'
import { TokensDialog } from '../components/tokens-dialog'
import { TrashDialog } from '../components/trash-dialog'
import { VariantPicker } from '../components/variant-picker'
import { useEditorShortcuts } from '../hooks/use-editor-shortcuts'
import { type LeftTab, useStitchkitEditor } from '../hooks/use-stitchkit-editor'
import { DEVICES, type DevicePreset, type NodeRow } from '../model/node'
import { copyText } from '../stitchkit.clipboard'
import { stitchkitKeys } from '../stitchkit.queries'
import { UnavailableAlert } from './stitchkit-section.view'

type Dialog =
  | { kind: 'rename'; screenId: string; node?: NodeRow }
  | { kind: 'page-create' }
  | { kind: 'page-rename' }
  | { kind: 'page-delete' }
  | { kind: 'delete-screen'; screenId: string }
  | { kind: 'componentize'; node: NodeRow }
  | { kind: 'tokens' }
  | { kind: 'references' }
  | { kind: 'releases' }
  | { kind: 'export' }
  | { kind: 'code'; screenId: string }
  | { kind: 'trash' }
  | { kind: 'epic'; screenId: string }

// One design project: a header bar, pages and layers docked on the left, the canvas in the middle, the inspector on the right.
export function StitchkitEditor({
  workspaceId,
  projectId,
  initialScreenId,
  canWrite,
  isOwner,
  onSelectScreen,
  onClose,
}: {
  workspaceId: string
  projectId: string
  initialScreenId: string | null
  canWrite: boolean
  isOwner: boolean
  onSelectScreen: (screenId: string | null) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const model = useStitchkitEditor({ workspaceId, projectId, initialScreenId, canWrite, onSelectScreen })
  const { state, selection, selectedDoc, readOnly, api, run } = model
  const [menu, setMenu] = useState<{ x: number; y: number; screenId: string | null; nodeIds: string[] } | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [pageMenu, setPageMenu] = useState<{ x: number; y: number } | null>(null)
  const [tool, setTool] = useState<'select' | 'hand'>('select')
  const client = useQueryClient()
  const canvasRef = useRef<HTMLDivElement>(null)

  const openMenu = (point: { x: number; y: number }, screenId: string | null, nodeId: string | null) => {
    let next = { screenId, nodeId: null as string | null, more: undefined as string[] | undefined }
    if (screenId && nodeId) {
      const kept = selection.screenId === screenId && selectedIds(selection).includes(nodeId)
      next = kept ? { screenId, nodeId: selection.nodeId, more: selection.more } : { screenId, nodeId, more: undefined }
    }
    if (screenId) model.select(next)
    setMenu({ ...point, screenId, nodeIds: screenId && nodeId ? selectedIds(next) : [] })
  }

  const handleKey = (e: { key: string; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }) => {
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.toLowerCase()
    const ids = selectedIds(selection)
    if (e.shiftKey && e.key === '!') return model.requestFit(null)
    if (e.key === 'Escape') {
      if (menu) return setMenu(null)
      const picked = model.pick(selectedDoc, ids)
      const first = picked[0]
      if (picked.length > 1 && first) return model.select({ screenId: selection.screenId, nodeId: first.id })
      if (first) return model.select({ screenId: selection.screenId, nodeId: first.parentId })
      return model.select({ screenId: null, nodeId: null })
    }
    if (!mod && !e.shiftKey && key === 'f') return selectedDoc && model.requestFit([selectedDoc.screen.id])
    if (readOnly) return
    if (e.key === 'F2' && selectedDoc) {
      const node = model.pick(selectedDoc, ids)[0]
      return setDialog({ kind: 'rename', screenId: selectedDoc.screen.id, node })
    }
    if (mod && (key === 'z' || key === 'y')) return model.undoRedo(key === 'y' || e.shiftKey)
    if (mod && key === 'c') return void model.copy()
    if (mod && key === 'x') return model.removeSelected(true)
    if (mod && key === 'v') return model.paste()
    if (e.key === 'Delete' || e.key === 'Backspace') return model.removeSelected(false)
    if (mod && key === 'd') return model.duplicateSelected()
    if (mod && key === 'g') return model.groupSelected()
    if (e.key === 'Enter' && selectedDoc) {
      const node = model.pick(selectedDoc, ids)[0]
      const child = node && selectedDoc.nodes.filter((n) => n.parentId === node.id).sort((a, b) => a.position - b.position)[0]
      if (child) model.select({ screenId: selection.screenId, nodeId: child.id })
    }
  }
  useEditorShortcuts(handleKey, !dialog)

  const copyExport = async (screenId: string, format: 'html' | 'react') => {
    try {
      const text = await api.exportScreen(screenId, format)
      if (await copyText(text)) toast.success(t('stitchkit.export.copied'))
      else toast.error(t('stitchkit.export.copyFailed'))
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error))
    }
  }

  const copyId = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(t('stitchkit.toast.copiedWhat', { what }))
    } catch {
      toast.error(t('stitchkit.toast.copyFailed'))
    }
  }

  // Copies a ready brief for the selected screen; the agent works through MCP.
  const presetBrief = (kind: 'variations' | 'redesign', name: string) =>
    void model.copyBrief(t(`stitchkit.agent.presets.${kind}`, { name }))

  // A click's screen point, in canvas units, so a comment box stays on the spot it was opened at.
  const worldAt = (p: { x: number; y: number }) => {
    const r = canvasRef.current?.getBoundingClientRect()
    if (!r) return null
    const { camera } = model
    return { x: (p.x - r.left - camera.x) / camera.zoom, y: (p.y - r.top - camera.y) / camera.zoom }
  }

  const buildMenu = (m: NonNullable<typeof menu>): PointMenuEntry[] => {
    const doc = m.screenId ? state.screens[m.screenId] : undefined
    const picked = model.pick(doc, m.nodeIds)
    const node = picked.length === 1 ? picked[0] : undefined
    const items: PointMenuEntry[] = []
    if (doc && picked.length) {
      items.push(
        { label: t('stitchkit.actions.copy'), shortcut: 'Ctrl+C', onSelect: () => void model.copy() },
        { label: t('stitchkit.actions.cut'), shortcut: 'Ctrl+X', disabled: readOnly, onSelect: () => model.removeSelected(true) },
        { label: t('stitchkit.actions.paste'), shortcut: 'Ctrl+V', disabled: readOnly, onSelect: () => model.paste() },
        { label: t('stitchkit.actions.duplicate'), shortcut: 'Ctrl+D', disabled: readOnly, onSelect: () => model.duplicateSelected() },
        {
          label: t('stitchkit.actions.delete'),
          shortcut: 'Del',
          disabled: readOnly,
          danger: true,
          onSelect: () => model.removeSelected(false),
        },
        { kind: 'separator' },
        {
          label: t('stitchkit.actions.rename'),
          shortcut: 'F2',
          disabled: readOnly || !node,
          onSelect: () => setDialog({ kind: 'rename', screenId: doc.screen.id, node }),
        },
        { label: t('stitchkit.actions.focus'), shortcut: 'F', onSelect: () => model.requestFit([doc.screen.id]) },
        {
          label: t('stitchkit.actions.copyIds', { count: picked.length }),
          onSelect: () => void copyId(picked.map((n) => n.id).join('\n'), t('stitchkit.toast.elementIds')),
        },
        {
          label: t('stitchkit.actions.viewCode'),
          onSelect: () => setDialog({ kind: 'code', screenId: doc.screen.id }),
        },
        {
          label: t('stitchkit.actions.addComment'),
          onSelect: () => model.openComposer({ screenId: doc.screen.id, nodeId: picked[0]?.id ?? null }, worldAt(m)),
        },
      )
      if (picked.length > 1)
        items.push({ label: t('stitchkit.actions.group'), shortcut: 'Ctrl+G', disabled: readOnly, onSelect: () => model.groupSelected() })
      if (node && !node.componentId)
        items.push({
          label: t('stitchkit.actions.makeComponent'),
          disabled: readOnly,
          onSelect: () => setDialog({ kind: 'componentize', node }),
        })
      if (node?.componentId) {
        items.push(
          { label: t('stitchkit.actions.editMaster'), onSelect: () => model.select({ screenId: node.componentId, nodeId: null }) },
          { label: t('stitchkit.actions.detach'), disabled: readOnly, onSelect: () => void run(api.detach(node.id)) },
        )
      }
      return items
    }
    if (doc) {
      const isComponent = doc.screen.kind === 'component'
      items.push(
        {
          label: t('stitchkit.actions.addComment'),
          onSelect: () => model.openComposer({ screenId: doc.screen.id, nodeId: null }, worldAt(m)),
        },
        { kind: 'separator' },
        {
          label: t('stitchkit.actions.copyId'),
          onSelect: () => void copyId(doc.screen.id, t(isComponent ? 'stitchkit.toast.componentId' : 'stitchkit.toast.screenId')),
        },
        {
          label: t('stitchkit.actions.copyAs'),
          children: [
            { label: t('stitchkit.export.copyHtml'), onSelect: () => void copyExport(doc.screen.id, 'html') },
            { label: t('stitchkit.export.copyReact'), onSelect: () => void copyExport(doc.screen.id, 'react') },
          ],
        },
        {
          label: t('stitchkit.actions.device'),
          disabled: readOnly || isComponent,
          children: (Object.keys(DEVICES) as DevicePreset[]).map((preset) => ({
            label: t(`stitchkit.devices.${preset}`, { width: DEVICES[preset].width, height: DEVICES[preset].height }),
            onSelect: () => void run(api.updateScreen(doc.screen.id, { device: preset, ...DEVICES[preset] })),
          })),
        },
        { label: t('stitchkit.actions.focusScreen'), shortcut: 'F', onSelect: () => model.requestFit([doc.screen.id]) },
        {
          label: t('stitchkit.actions.rename'),
          shortcut: 'F2',
          disabled: readOnly,
          onSelect: () => setDialog({ kind: 'rename', screenId: doc.screen.id }),
        },
        {
          label: t('stitchkit.actions.duplicate'),
          disabled: readOnly,
          onSelect: () => void run(api.duplicateScreen(doc.screen.id).then((d) => model.select({ screenId: d.screen.id, nodeId: null }))),
        },
        {
          label: t('stitchkit.actions.generate'),
          children: [
            { label: t('stitchkit.frame.variations'), onSelect: () => presetBrief('variations', doc.screen.name) },
            { label: t('stitchkit.frame.redesign'), onSelect: () => presetBrief('redesign', doc.screen.name) },
          ],
        },
        {
          label: t('stitchkit.actions.moveToPage'),
          disabled: readOnly || model.pages.length < 2,
          children: model.pages
            .filter((page) => page.id !== doc.screen.pageId)
            .map((page) => ({
              label: page.name,
              onSelect: () => {
                model.select({ screenId: null, nodeId: null })
                void run(api.updateScreen(doc.screen.id, { pageId: page.id }))
              },
            })),
        },
        { label: t('stitchkit.more.epic'), disabled: !state.project, onSelect: () => setDialog({ kind: 'epic', screenId: doc.screen.id }) },
        { label: t('stitchkit.more.export'), onSelect: () => setDialog({ kind: 'export' }) },
        { label: t('stitchkit.actions.viewCode'), onSelect: () => setDialog({ kind: 'code', screenId: doc.screen.id }) },
        {
          label: t('stitchkit.actions.reload'),
          onSelect: () => void client.invalidateQueries({ queryKey: stitchkitKeys.doc(workspaceId, projectId) }),
        },
        { kind: 'separator' },
        {
          label: t('stitchkit.actions.deleteScreen'),
          danger: true,
          disabled: readOnly,
          onSelect: () => setDialog({ kind: 'delete-screen', screenId: doc.screen.id }),
        },
      )
      return items
    }
    items.push(
      { label: t('stitchkit.actions.paste'), shortcut: 'Ctrl+V', disabled: readOnly || !selectedDoc, onSelect: () => model.paste() },
      {
        label: t('stitchkit.actions.add'),
        disabled: readOnly,
        children: [
          ...(Object.keys(DEVICES) as DevicePreset[]).map((preset) => ({
            label: t(`stitchkit.add.${preset}`),
            onSelect: () => void run(model.addScreen(preset)),
          })),
          { label: t('stitchkit.add.component'), onSelect: () => void run(model.addComponent()) },
        ],
      },
      { label: t('stitchkit.actions.showAll'), shortcut: 'Shift+1', onSelect: () => model.requestFit(null) },
      { label: t('stitchkit.actions.copyProjectId'), onSelect: () => void copyId(projectId, t('stitchkit.toast.projectId')) },
    )
    return items
  }

  const dialogView = () => {
    if (!dialog) return null
    const close = (open: boolean) => !open && setDialog(null)
    const page = model.pages.find((p) => p.id === model.pageId)
    if (dialog.kind === 'code')
      return (
        <CodeDialog
          open
          onOpenChange={close}
          workspaceId={workspaceId}
          screenId={dialog.screenId}
          screenName={state.screens[dialog.screenId]?.screen.name ?? ''}
        />
      )
    if (dialog.kind === 'rename') {
      const doc = state.screens[dialog.screenId]
      return (
        <NameDialog
          open
          onOpenChange={close}
          title={t('stitchkit.rename.title')}
          label={t('stitchkit.rename.label')}
          submitLabel={t('stitchkit.actions.rename')}
          initial={dialog.node ? (dialog.node.name ?? '') : (doc?.screen.name ?? '')}
          onSubmit={(name) => {
            setDialog(null)
            void run(dialog.node ? api.updateNode(dialog.node.id, { name }, dialog.node) : api.updateScreen(dialog.screenId, { name }))
          }}
        />
      )
    }
    if (dialog.kind === 'componentize') {
      return (
        <NameDialog
          open
          onOpenChange={close}
          title={t('stitchkit.componentize.title')}
          label={t('stitchkit.componentize.name')}
          submitLabel={t('stitchkit.actions.makeComponent')}
          initial={dialog.node.name ?? t('stitchkit.componentize.default')}
          onSubmit={(name) => {
            setDialog(null)
            void run(api.componentize(dialog.node.id, name))
          }}
        />
      )
    }
    if (dialog.kind === 'page-create') {
      return (
        <NameDialog
          open
          onOpenChange={close}
          title={t('stitchkit.pages.createTitle')}
          label={t('stitchkit.pages.name')}
          submitLabel={t('stitchkit.pages.create')}
          initial={t('stitchkit.pages.defaultName', { n: model.pages.length + 1 })}
          onSubmit={(name) => {
            setDialog(null)
            void run(api.createPage(projectId, name).then((created) => model.openPage(created.id)))
          }}
        />
      )
    }
    if (dialog.kind === 'page-rename') {
      return (
        <NameDialog
          open
          onOpenChange={close}
          title={t('stitchkit.pages.renameTitle')}
          label={t('stitchkit.pages.name')}
          submitLabel={t('stitchkit.pages.rename')}
          initial={page?.name ?? ''}
          onSubmit={(name) => {
            setDialog(null)
            if (page) void run(api.renamePage(page.id, name))
          }}
        />
      )
    }
    if (dialog.kind === 'page-delete') {
      const count = model.pageScreens.length
      return (
        <ConfirmDialog
          open
          onOpenChange={close}
          title={t('stitchkit.pages.deleteTitle', { name: page?.name ?? '' })}
          description={t('stitchkit.pages.deleteDescription', { count })}
          confirmLabel={t('stitchkit.pages.delete')}
          destructive
          onConfirm={() => {
            setDialog(null)
            const next = model.pages.find((p) => p.id !== page?.id)
            if (page) void run(api.deletePage(page.id).then(() => next && model.openPage(next.id)))
          }}
        />
      )
    }
    if (dialog.kind === 'epic') {
      const screen = state.screens[dialog.screenId]?.screen
      if (!screen || !state.project) return null
      return (
        <EpicDialog
          open
          onOpenChange={close}
          workspaceId={workspaceId}
          projectId={state.project.id}
          screen={{ id: screen.id, name: screen.name }}
        />
      )
    }
    if (dialog.kind !== 'delete-screen') {
      const project = state.project
      if (!project) return null
      if (dialog.kind === 'tokens') {
        return <TokensDialog open onOpenChange={close} workspaceId={workspaceId} project={project} readOnly={readOnly} />
      }
      if (dialog.kind === 'references') {
        return <ReferencesDialog open onOpenChange={close} workspaceId={workspaceId} projectId={project.id} readOnly={readOnly} />
      }
      if (dialog.kind === 'releases') {
        return <ReleasesDialog open onOpenChange={close} workspaceId={workspaceId} projectId={project.id} readOnly={readOnly} />
      }
      if (dialog.kind === 'trash') {
        return (
          <TrashDialog open onOpenChange={close} workspaceId={workspaceId} projectId={project.id} readOnly={readOnly} isOwner={isOwner} />
        )
      }
      return (
        <ExportDialog
          open
          onOpenChange={close}
          workspaceId={workspaceId}
          projectId={project.id}
          screenId={selectedDoc?.screen.id ?? null}
        />
      )
    }
    const doc = state.screens[dialog.screenId]
    return (
      <ConfirmDialog
        open
        onOpenChange={close}
        title={t('stitchkit.deleteScreen.title', { name: doc?.screen.name ?? '' })}
        description={t('stitchkit.deleteScreen.description')}
        confirmLabel={t('stitchkit.actions.deleteScreen')}
        destructive
        onConfirm={() => {
          setDialog(null)
          model.select({ screenId: null, nodeId: null })
          void run(api.deleteScreen(dialog.screenId))
        }}
      />
    )
  }

  if (state.deleted || (state.error && !state.project)) {
    return (
      <ProjectStack className="gap-3 py-6" data-testid="stitchkit-editor-gone">
        <UnavailableAlert error={new Error(state.deleted ? t('stitchkit.editor.deleted') : (state.error ?? ''))} onRetry={onClose} />
      </ProjectStack>
    )
  }

  const empty = model.screens.length === 0 && state.project
  const pageName = model.pages.find((p) => p.id === model.pageId)?.name
  const live = model.status === 'open' || model.status === 'saving'
  // The frame toolbar sits beside the selected screen, not beside a single element.
  const selectedFrame = selection.screenId && !selection.nodeId ? model.frames.find((f) => f.id === selection.screenId) : undefined
  return (
    <ProjectStack
      className="h-[calc(100svh-6.25rem)] min-h-[32rem] min-w-0 overflow-hidden rounded-lg border border-border bg-background"
      data-testid="stitchkit-editor"
    >
      <ProjectRow className="h-12 shrink-0 items-center gap-2 border-b border-border bg-card px-2">
        <ProjectRow className="min-w-0 flex-1 items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={t('stitchkit.editor.back')}
            onClick={onClose}
            data-testid="stitchkit-back"
          >
            <ArrowLeft />
          </Button>
          <ProjectText className="min-w-0 truncate text-sm/5 font-medium" data-testid="stitchkit-project-name">
            {state.project?.name ?? <Skeleton className="h-4 w-32" />}
          </ProjectText>
          {pageName && (
            <>
              <ProjectText className="hidden text-sm/5 text-muted-foreground sm:block">/</ProjectText>
              <ProjectText className="hidden min-w-0 truncate text-sm/5 text-muted-foreground sm:block">{pageName}</ProjectText>
            </>
          )}
          {readOnly && <Badge variant="outline">{t('stitchkit.editor.viewOnly')}</Badge>}
        </ProjectRow>
        <ProjectRow className="shrink-0 items-center gap-1.5">
          <ProjectRow className="items-center rounded-md border border-border">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('stitchkit.actions.undo')}
              disabled={readOnly || !selectedDoc?.screen.canUndo}
              onClick={() => model.undoRedo(false)}
              data-testid="stitchkit-undo"
            >
              <Undo2 />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="rounded-l-none border-l border-border"
              aria-label={t('stitchkit.actions.redo')}
              disabled={readOnly || !selectedDoc?.screen.canRedo}
              onClick={() => model.undoRedo(true)}
              data-testid="stitchkit-redo"
            >
              <Redo2 />
            </Button>
          </ProjectRow>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={!state.project}
            aria-label={t(model.colorMode === 'dark' ? 'stitchkit.editor.dark' : 'stitchkit.editor.light')}
            onClick={model.toggleColorMode}
            data-testid="stitchkit-color-mode"
          >
            {model.colorMode === 'dark' ? <Moon /> : <Sun />}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('stitchkit.more.label')}
                disabled={!state.project}
                data-testid="stitchkit-more"
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onSelect={() => setDialog({ kind: 'tokens' })} data-testid="stitchkit-more-tokens">
                {t('stitchkit.more.tokens')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog({ kind: 'references' })}>{t('stitchkit.more.references')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog({ kind: 'releases' })}>{t('stitchkit.more.releases')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog({ kind: 'export' })}>{t('stitchkit.more.export')}</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog({ kind: 'trash' })}>{t('stitchkit.more.trash')}</DropdownMenuItem>
              {!readOnly && state.project && (
                <DropdownMenuItem
                  onSelect={() =>
                    void run(api.updateProject(state.project?.id ?? '', { variantCount: state.project?.variantCount === 3 ? 0 : 3 }))
                  }
                  data-testid="stitchkit-more-variants"
                >
                  {t(state.project.variantCount === 3 ? 'stitchkit.variants.disable' : 'stitchkit.variants.enable')}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                disabled={selectedDoc?.screen.kind !== 'screen'}
                onSelect={() => selectedDoc && setDialog({ kind: 'epic', screenId: selectedDoc.screen.id })}
              >
                {t('stitchkit.more.epic')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="hidden sm:inline-flex"
            disabled={!state.project}
            onClick={() => setDialog({ kind: 'export' })}
            data-testid="stitchkit-code"
          >
            <Code2 />
            {t('stitchkit.editor.code')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="hidden sm:inline-flex"
            disabled={selectedDoc?.screen.kind !== 'screen'}
            onClick={() => selectedDoc && setDialog({ kind: 'epic', screenId: selectedDoc.screen.id })}
            data-testid="stitchkit-share"
          >
            <Share2 />
            {t('stitchkit.editor.share')}
          </Button>
          {!readOnly && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" size="sm" disabled={!state.project} data-testid="stitchkit-add">
                  <Plus />
                  {t('stitchkit.editor.new')}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {(Object.keys(DEVICES) as DevicePreset[]).map((preset) => (
                  <DropdownMenuItem key={preset} onSelect={() => void run(model.addScreen(preset))} data-testid={`stitchkit-add-${preset}`}>
                    {t(`stitchkit.add.${preset}`)}
                  </DropdownMenuItem>
                ))}
                <DropdownMenuItem onSelect={() => void run(model.addComponent())} data-testid="stitchkit-add-component">
                  {t('stitchkit.add.component')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </ProjectRow>
      </ProjectRow>

      <ProjectRow className="min-h-0 flex-1 items-stretch">
        <ProjectStack className="hidden w-68 shrink-0 border-r border-border bg-card md:flex">
          <PagesSection
            model={model}
            onPageMenu={(action) =>
              setDialog({ kind: action === 'create' ? 'page-create' : action === 'rename' ? 'page-rename' : 'page-delete' })
            }
            onPageContext={(pageId, point) => {
              if (readOnly) return
              model.openPage(pageId)
              setPageMenu(point)
            }}
          />
          <Tabs value={model.leftTab} onValueChange={(value) => model.setLeftTab(value as LeftTab)} className="min-h-0 flex-1 gap-0">
            <TabsList className="mx-2 mt-2 grid w-[calc(100%-1rem)] grid-cols-2">
              <TabsTrigger value="layers" className="text-xs/4">
                {t('stitchkit.tabs.layers')}
              </TabsTrigger>
              <TabsTrigger value="history" className="text-xs/4">
                {t('stitchkit.tabs.history')}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="layers" className="flex min-h-0 flex-1 flex-col">
              <LayersPanel model={model} onNodeMenu={(screenId, nodeId, point) => openMenu(point, screenId, nodeId)} />
            </TabsContent>
            <TabsContent value="history" className="flex min-h-0 flex-1 flex-col">
              <HistoryPanel workspaceId={workspaceId} model={model} />
            </TabsContent>
          </Tabs>
          <ProjectRow className="m-2 items-center gap-2 rounded-md border border-border bg-muted/50 px-2 py-1.5">
            <ProjectText aria-hidden className={cn('size-2 shrink-0 rounded-full', live ? 'bg-success' : 'bg-muted-foreground')} />
            <ProjectText
              className="text-xs/4 text-muted-foreground"
              role="status"
              data-testid="stitchkit-status"
              data-status={model.status}
            >
              {t(`stitchkit.status.${model.status}`)}
            </ProjectText>
          </ProjectRow>
        </ProjectStack>

        <ProjectStack ref={canvasRef} className="relative min-w-0 flex-1">
          {state.project ? (
            <DesignCanvas
              frames={model.frames}
              css={model.css}
              camera={model.camera}
              setCamera={model.setCamera}
              selection={selection}
              hover={model.hover}
              pins={model.commentPins.pins}
              showFlows={model.showFlows}
              contentHeights={model.contentHeights}
              setContentHeight={model.setContentHeight}
              aiActivity={model.aiActivity}
              renderNonce={model.renderNonce}
              fitRequest={model.fitRequest ? { ...model.fitRequest, extraBounds: model.catalogBounds } : null}
              sections={model.sections}
              labels={{
                zoomIn: t('stitchkit.canvas.zoomIn'),
                zoomOut: t('stitchkit.canvas.zoomOut'),
                resetZoom: t('stitchkit.canvas.resetZoom'),
                aiBuilding: t('stitchkit.canvas.aiBuilding'),
                canvas: t('stitchkit.canvas.label'),
              }}
              onSelect={model.select}
              onHover={model.setHover}
              onKey={handleKey}
              onEditText={model.editText}
              onMoveNode={model.moveNode}
              onResizeNode={model.resizeNode}
              onMoveScreen={model.moveScreen}
              onContextMenu={(target) => openMenu({ x: target.x, y: target.y }, target.screenId, target.nodeId)}
              onOpenMaster={(screenId, nodeId) => {
                const componentId = state.screens[screenId]?.nodes.find((n) => n.id === nodeId)?.componentId
                if (componentId && state.screens[componentId]) model.select({ screenId: componentId, nodeId: null })
              }}
              onPinClick={(screenId, nodeId) => {
                model.select({ screenId, nodeId })
              }}
              handMode={tool === 'hand'}
            />
          ) : (
            <Skeleton className="min-h-0 flex-1 rounded-none" />
          )}
          {empty && (
            <ProjectStack className="pointer-events-none absolute inset-0 items-center justify-center" data-testid="stitchkit-canvas-empty">
              <ProjectStack className="max-w-sm gap-1 rounded-md border border-border bg-popover p-4 text-center">
                <ProjectText className="text-sm/5 font-medium">{t('stitchkit.empty.title')}</ProjectText>
                <ProjectText className="text-sm/5 text-muted-foreground">
                  {readOnly ? t('stitchkit.empty.viewer') : t('stitchkit.empty.hint')}
                </ProjectText>
              </ProjectStack>
            </ProjectStack>
          )}
          <ProjectRow
            className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 items-center gap-1 rounded-lg border border-border bg-popover p-1 shadow-md"
            role="toolbar"
            aria-label={t('stitchkit.editor.toolbar')}
            data-testid="stitchkit-dock"
          >
            <Button type="button" variant="ghost" size="sm" onClick={() => model.requestFit(null)}>
              <Maximize />
              {t('stitchkit.actions.showAll')}
            </Button>
            <Button
              type="button"
              variant={model.showFlows ? 'secondary' : 'ghost'}
              size="sm"
              aria-pressed={model.showFlows}
              onClick={() => model.setShowFlows(!model.showFlows)}
              data-testid="stitchkit-toggle-flows"
            >
              <Workflow />
              {t('stitchkit.editor.flows')}
            </Button>
            <Separator orientation="vertical" className="mx-0.5 h-5" />
          </ProjectRow>
          <ProjectStack
            className="absolute top-1/2 right-3 z-10 hidden -translate-y-1/2 gap-1 rounded-lg border border-border bg-popover p-1 shadow-md md:flex"
            role="toolbar"
            aria-orientation="vertical"
            aria-label={t('stitchkit.editor.toolbar')}
            data-testid="stitchkit-tools"
          >
            <Button
              type="button"
              variant={tool === 'select' ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label={t('stitchkit.tools.select')}
              aria-pressed={tool === 'select'}
              onClick={() => setTool('select')}
              data-testid="stitchkit-tool-select"
            >
              <MousePointer2 />
            </Button>
            <Button
              type="button"
              variant={tool === 'hand' ? 'secondary' : 'ghost'}
              size="icon-sm"
              aria-label={t('stitchkit.tools.hand')}
              aria-pressed={tool === 'hand'}
              onClick={() => setTool('hand')}
              data-testid="stitchkit-tool-hand"
            >
              <Hand />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t('stitchkit.tools.comment')}
              onClick={() => model.openComposer(selection)}
              data-testid="stitchkit-tool-comment"
            >
              <MessageSquare />
            </Button>
          </ProjectStack>
          {model.redesignOf ? (
            <CanvasComposer
              style={anchorStyle(model.bubbleId === model.redesignOf ? model.bubbleAt : null, model.camera)}
              testId="stitchkit-redesign"
              placeholder={t('stitchkit.redesign.placeholder')}
              onSend={model.submitRedesign}
              onClose={model.closeRedesign}
            />
          ) : (
            model.composer && (
              <CanvasComposer
                style={anchorStyle(model.composer?.at ?? null, model.camera)}
                testId="stitchkit-composer"
                placeholder={t('stitchkit.canvasComment.placeholder')}
                onSend={(text) => void model.addComment(text)}
                onClose={model.closeComposer}
              />
            )
          )}
          <CommentBubble model={model} />
          {selectedFrame && (
            <ProjectStack
              className="absolute z-10 gap-1 rounded-lg border border-border bg-popover p-1 shadow-md"
              style={{
                left: model.camera.x + (selectedFrame.x + selectedFrame.width) * model.camera.zoom + 12,
                top: model.camera.y + selectedFrame.y * model.camera.zoom,
              }}
              data-testid="stitchkit-frame-tools"
            >
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('stitchkit.actions.generate')}
                    disabled={readOnly}
                    data-testid="stitchkit-frame-generate"
                  >
                    <LayoutGrid />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent side="left" align="start">
                  <DropdownMenuItem onSelect={() => presetBrief('variations', selectedFrame.name)}>
                    {t('stitchkit.frame.variations')}
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => presetBrief('redesign', selectedFrame.name)}>
                    {t('stitchkit.frame.redesign')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('stitchkit.actions.focusScreen')}
                onClick={() => model.requestFit([selectedFrame.id])}
              >
                <Maximize2 />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={t('stitchkit.more.label')}
                data-testid="stitchkit-frame-more"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect()
                  openMenu({ x: r.right + 4, y: r.top }, selectedFrame.id, null)
                }}
              >
                <MoreHorizontal />
              </Button>
            </ProjectStack>
          )}
          <VariantPicker model={model} />
        </ProjectStack>
      </ProjectRow>

      <PointMenu
        point={pageMenu}
        items={[
          {
            label: t('stitchkit.actions.viewCode'),
            disabled: !model.pageScreens[0],
            onSelect: () => {
              const first = model.pageScreens[0]
              if (first) setDialog({ kind: 'code', screenId: first.screen.id })
            },
          },
          { label: t('stitchkit.pages.create'), onSelect: () => setDialog({ kind: 'page-create' }) },
          { label: t('stitchkit.pages.rename'), onSelect: () => setDialog({ kind: 'page-rename' }) },
          {
            label: t('stitchkit.pages.delete'),
            danger: true,
            disabled: model.pages.length < 2,
            onSelect: () => setDialog({ kind: 'page-delete' }),
          },
        ]}
        onClose={() => setPageMenu(null)}
        label={t('stitchkit.pages.actions')}
      />
      <PointMenu
        point={menu ? { x: menu.x, y: menu.y } : null}
        items={menu ? buildMenu(menu) : []}
        onClose={() => setMenu(null)}
        label={t('stitchkit.canvas.menu')}
      />
      {dialogView()}
    </ProjectStack>
  )
}
