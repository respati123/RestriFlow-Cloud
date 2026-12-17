import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  type Camera,
  type CanvasSelection,
  type DesignFrame,
  type DropZone,
  NO_SELECTION,
  selectedIds,
} from '@/components/ui/design-canvas'
import { toast } from '@/components/ui/toast'
import { catalogLayout, stripNodes } from '../model/catalog'
import { type ComponentMap, resolveTree } from '../model/component'
import { buildFrameCss, collectCandidates } from '../model/frame-css'
import { DEVICES, type DevicePreset, type NodeRow, type ScreenDoc } from '../model/node'
import { themeCss } from '../model/theme'
import { dropTarget } from '../model/tree'
import { StitchkitError } from '../stitchkit.api'
import { copyNodes, copyText, readClipboard } from '../stitchkit.clipboard'
import { type DocState, visibleComments } from '../stitchkit.doc'
import { useStitchkitApi } from '../stitchkit.queries'
import { type StreamStatus, useStitchkitDoc } from './use-stitchkit-doc'

const NEW_SCREEN_TREE = [
  {
    tag: 'div' as const,
    name: 'Root',
    class: 'min-h-screen bg-background font-sans text-foreground flex flex-col gap-4 p-6',
    children: [
      { tag: 'h1' as const, class: 'text-2xl font-medium', text: '' },
      { tag: 'p' as const, class: 'text-sm text-muted-foreground', text: '' },
    ],
  },
]

const NEW_COMPONENT_TREE = [
  {
    tag: 'div' as const,
    name: 'Root',
    class: 'flex flex-col gap-1 rounded-lg border border-border bg-card p-4 font-sans text-card-foreground',
    children: [
      { tag: 'h3' as const, name: 'Title', class: 'font-medium', text: '' },
      { tag: 'p' as const, name: 'Description', class: 'text-sm text-muted-foreground', text: '' },
    ],
  },
]

export interface Point {
  x: number
  y: number
}

export type LeftTab = 'layers' | 'history'
export type ColorMode = 'light' | 'dark'

const COLOR_MODE_KEY = 'stitchkit.colorMode'
const readColorChoice = (): ColorMode | null => {
  try {
    const value = localStorage.getItem(COLOR_MODE_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

// Insert point for a paste or a new element: inside the selected container, or right after the selected element.
const CONTAINERS = new Set([
  'div',
  'section',
  'header',
  'footer',
  'nav',
  'main',
  'aside',
  'article',
  'form',
  'ul',
  'ol',
  'li',
  'figure',
  'table',
  'thead',
  'tbody',
  'tr',
])
export function insertTarget(doc: ScreenDoc, nodeId: string | null): { parentId: string | null; index?: number } {
  const node = nodeId ? doc.nodes.find((n) => n.id === nodeId) : undefined
  if (node && !node.componentId && CONTAINERS.has(node.tag)) return { parentId: node.id }
  if (node) return { parentId: node.parentId, index: node.position + 1 }
  const roots = doc.nodes.filter((n) => !n.parentId)
  const only = roots.length === 1 ? roots[0] : undefined
  if (only && !only.componentId && CONTAINERS.has(only.tag)) return { parentId: only.id }
  return { parentId: null }
}

export interface EditorOptions {
  workspaceId: string
  projectId: string
  initialScreenId: string | null
  canWrite: boolean
  onSelectScreen: (screenId: string | null) => void
}

// The editor's state and actions: the live document, what is selected, the canvas frames, and every change that is
// sent to the server. A change is never applied locally; the canvas draws again when the server pushes the result.
export function useStitchkitEditor({ workspaceId, projectId, initialScreenId, canWrite, onSelectScreen }: EditorOptions) {
  const { t } = useTranslation()
  const api = useStitchkitApi(workspaceId)
  const readOnly = !canWrite

  const [selection, setSelection] = useState<CanvasSelection>({ screenId: initialScreenId, nodeId: null })
  const [hover, setHover] = useState<CanvasSelection>(NO_SELECTION)
  const [camera, setCamera] = useState<Camera>({ x: 80, y: 80, zoom: 0.6 })
  const [contentHeights, setContentHeights] = useState<Record<string, number>>({})
  const [renderNonce, setRenderNonce] = useState(0)
  const [leftTab, setLeftTab] = useState<LeftTab>('layers')
  const [showFlows, setShowFlows] = useState(true)
  const [colorChoice, setColorChoice] = useState<ColorMode | null>(readColorChoice)
  const [activePageId, setActivePageId] = useState<string | null>(null)
  const [fitRequest, setFitRequest] = useState<{ id: number; frameIds: string[] | null } | null>({
    id: 1,
    frameIds: initialScreenId ? [initialScreenId] : null,
  })
  const fitCounter = useRef(1)
  const selectionRef = useRef(selection)
  selectionRef.current = selection

  const { state, status, aiActivity, upsertComment, sendSelection } = useStitchkitDoc(workspaceId, projectId, api, () => {
    const current = selectionRef.current
    void api.setSelection(projectId, current.screenId, selectedIds(current)).catch(() => undefined)
  })
  const [pendingChanges, setPendingChanges] = useState(0)

  const project = state.project
  const screens = useMemo(() => state.order.flatMap((id) => state.screens[id] ?? []), [state.order, state.screens])
  // Instances of each component across every screen of the project (the catalog shows where a component is used).
  const usageCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const doc of screens) {
      if (doc.screen.kind !== 'screen') continue
      for (const n of doc.nodes) if (n.componentId) counts.set(n.componentId, (counts.get(n.componentId) ?? 0) + 1)
    }
    return counts
  }, [screens])
  const pages = state.pages
  const initialPageId = initialScreenId ? (state.screens[initialScreenId]?.screen.pageId ?? null) : null
  const pageId = (activePageId && pages.some((p) => p.id === activePageId) ? activePageId : null) ?? initialPageId ?? pages[0]?.id ?? null
  const pageScreens = useMemo(() => screens.filter((d) => d.screen.pageId === pageId), [screens, pageId])
  const screenDocs = useMemo(() => pageScreens.filter((d) => d.screen.kind === 'screen'), [pageScreens])
  const componentScreens = useMemo(() => pageScreens.filter((d) => d.screen.kind === 'component'), [pageScreens])
  const selectedDoc = selection.screenId ? state.screens[selection.screenId] : undefined
  const colorMode: ColorMode = colorChoice ?? project?.tokens.defaultMode ?? 'light'
  const theme = useMemo(() => themeCss(project?.tokens ?? {}), [project?.tokens])

  const components = useMemo<ComponentMap>(
    () =>
      Object.fromEntries(
        screens
          .filter((d) => d.screen.kind === 'component')
          .map((d) => [d.screen.id, { name: d.screen.name, nodes: d.nodes, props: d.screen.propDefs ?? {} }]),
      ),
    [screens],
  )
  const componentsKey = useMemo(
    () =>
      screens
        .filter((d) => d.screen.kind === 'component')
        .map((d) => `${d.screen.id}:${d.screen.version}`)
        .join('|'),
    [screens],
  )

  // Every screen of a page sits in a row, and the page's component catalog sits below them.
  const screensBottom = screenDocs.reduce(
    (bottom, d) => Math.max(bottom, d.screen.y + Math.max(d.screen.height, contentHeights[d.screen.id] ?? 0)),
    0,
  )
  const catalog = useMemo(
    () => (componentScreens.length ? catalogLayout(componentScreens, contentHeights, screensBottom + 240) : null),
    [componentScreens, contentHeights, screensBottom],
  )

  const frames = useMemo<DesignFrame[]>(() => {
    const make = (doc: ScreenDoc, extra: Partial<DesignFrame> & { id?: string } = {}): DesignFrame => {
      const usesComponents = doc.screen.kind === 'component' || doc.nodes.some((n) => n.componentId)
      return {
        id: doc.screen.id,
        name: doc.screen.name,
        kind: doc.screen.kind,
        x: doc.screen.x,
        y: doc.screen.y,
        width: doc.screen.width,
        height: doc.screen.height,
        editable: canWrite,
        detail: doc.screen.kind === 'screen' ? `${doc.screen.width}×${doc.screen.height}` : undefined,
        renderKey: `${doc.screen.version}:${theme}:${colorMode}:${usesComponents ? componentsKey : ''}:${canWrite}`,
        render: () => ({
          tree: resolveTree(doc.nodes, components),
          component: doc.screen.kind === 'component',
          theme,
          colorMode,
          deviceHeight: doc.screen.height,
        }),
        ...extra,
      }
    }
    const out = screenDocs.map((d) => make(d))
    if (catalog) {
      const byId = new Map(componentScreens.map((d) => [d.screen.id, d]))
      for (const f of catalog.frames) {
        const master = byId.get(f.strip?.masterId ?? f.id)
        if (!master) continue
        if (f.strip) {
          const { masterId, variants, cellWidth, gap, cells } = f.strip
          const virtual: ScreenDoc = {
            screen: { ...master.screen, id: f.id, x: f.x, y: f.y, width: f.width },
            nodes: stripNodes(masterId, variants, cellWidth, gap, master.screen.height, cells),
          }
          out.push(
            make(virtual, {
              editable: false,
              preview: { masterId, variants, cellWidth, gap },
              renderKey: `${master.screen.version}:${theme}:${colorMode}:${componentsKey}`,
            }),
          )
        } else {
          const usage = usageCounts.get(master.screen.id) ?? 0
          out.push(
            make(
              { ...master, screen: { ...master.screen, x: f.x, y: f.y } },
              {
                labelWidth: f.labelWidth,
                detail: usage > 0 ? t('stitchkit.canvas.usedIn', { count: usage }) : t('stitchkit.canvas.unused'),
              },
            ),
          )
        }
      }
    }
    return out
  }, [screenDocs, catalog, componentScreens, canWrite, theme, colorMode, componentsKey, components, usageCounts, t])

  const sections = useMemo(
    () =>
      (catalog?.sections ?? []).map((s) => ({
        key: s.key,
        x: s.x,
        y: s.y,
        title: t(s.key === 'base' ? 'stitchkit.canvas.base' : 'stitchkit.canvas.patterns'),
        detail: s.count === undefined ? undefined : String(s.count),
      })),
    [catalog, t],
  )

  // The Tailwind CSS of every frame is compiled once, here. The previous result stays while a new class set compiles.
  const candidates = useMemo(() => collectCandidates([...screens.map((d) => d.nodes)]), [screens])
  const candidateKey = candidates.join(' ')
  const css = useQuery({
    queryKey: ['stitchkit', 'frame-css', theme, candidateKey],
    queryFn: () => buildFrameCss(theme, candidates),
    placeholderData: keepPreviousData,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 60_000,
  })

  const commentPins = useCommentPins(state)

  // The comment composer on the canvas, and the bubble that shows the comment just sent.
  // `at` is the spot the user clicked, in canvas units; null puts the box at the top of the canvas.
  const [composer, setComposer] = useState<{ screenId: string; nodeId: string | null; at: Point | null } | null>(null)
  const [bubbleId, setBubbleId] = useState<string | null>(null)
  const [bubbleAt, setBubbleAt] = useState<Point | null>(null)
  const openComposer = (target: CanvasSelection, at: Point | null = null) => {
    if (!target.screenId) return toast.error(t('stitchkit.toast.pickTarget'))
    setComposer({ screenId: target.screenId, nodeId: target.nodeId, at })
  }
  const closeComposer = () => setComposer(null)
  const addComment = async (body: string) => {
    if (!composer || !project) return
    // The spot is only for the screen: the server stores the comment on its node, not on the canvas point.
    const { at, ...target } = composer
    setComposer(null)
    await run(
      api.addComment(project.id, { ...target, body }).then((comment) => {
        upsertComment(comment)
        setBubbleId(comment.id)
        setBubbleAt(at)
      }),
    )
  }
  // The agent works through MCP: Stitchkit writes the instruction and copies it.
  const copyBrief = async (brief: string) => {
    const lines = [
      project ? t('stitchkit.agent.line.project', { name: project.name, id: project.id }) : '',
      selectedDoc
        ? t('stitchkit.agent.line.screen', { name: selectedDoc.screen.name, id: selectedDoc.screen.id })
        : t('stitchkit.agent.line.noScreen'),
      project ? t('stitchkit.agent.line.design', { id: project.id }) : '',
      t('stitchkit.agent.line.references'),
      brief.trim() ? t('stitchkit.agent.line.brief', { brief: brief.trim() }) : '',
      t('stitchkit.agent.line.rev'),
    ].filter(Boolean)
    if (await copyText(lines.join('\n'))) toast.success(t('stitchkit.agent.copied'))
    else toast.error(t('stitchkit.agent.copyFailed'))
  }

  // A redesign request for one note: the brief carries the note id, so the agent can find it over MCP.
  const [redesignOf, setRedesignOf] = useState<string | null>(null)
  const openRedesign = (commentId: string) => setRedesignOf(commentId)
  const closeRedesign = () => setRedesignOf(null)
  const submitRedesign = (request: string) => {
    const comment = commentPins.comments.find((c) => c.id === redesignOf)
    setRedesignOf(null)
    if (!comment) return
    void copyBrief(t('stitchkit.redesign.brief', { id: comment.id, note: comment.body, request }))
  }
  const resolveComment = (id: string) =>
    run(
      api.resolveComment(id, '').then((comment) => {
        upsertComment(comment)
        setBubbleId(null)
      }),
    )

  // ----- selection, camera, and pages -----

  const select = useCallback(
    (next: CanvasSelection) => {
      selectionRef.current = next
      setSelection(next)
      if (next.screenId !== selection.screenId) onSelectScreen(next.screenId)
      sendSelection(next)
      const target = next.screenId ? state.screens[next.screenId]?.screen.pageId : undefined
      if (target && target !== pageId) setActivePageId(target)
    },
    [sendSelection, onSelectScreen, selection.screenId, state.screens, pageId],
  )

  const requestFit = useCallback((frameIds: string[] | null) => {
    fitCounter.current += 1
    setFitRequest({ id: fitCounter.current, frameIds })
  }, [])

  const openPage = useCallback(
    (id: string) => {
      setActivePageId(id)
      setSelection(NO_SELECTION)
      requestFit(null)
    },
    [requestFit],
  )

  const setContentHeight = useCallback((id: string, height: number) => {
    if (height <= 0) return
    setContentHeights((c) => (c[id] === height ? c : { ...c, [id]: height }))
  }, [])

  // ----- changes sent to the server -----

  const run = useCallback(
    async (change: Promise<unknown>): Promise<boolean> => {
      setPendingChanges((n) => n + 1)
      try {
        await change
        return true
      } catch (error) {
        toast.error(
          error instanceof StitchkitError && error.conflict
            ? t('stitchkit.errors.conflict')
            : error instanceof Error
              ? error.message
              : String(error),
        )
        setRenderNonce((n) => n + 1)
        return false
      } finally {
        setPendingChanges((n) => n - 1)
      }
    },
    [t],
  )

  const docOf = (id: string | null) => (id ? state.screens[id] : undefined)
  const pick = (doc: ScreenDoc | undefined, ids: string[]): NodeRow[] =>
    doc ? ids.flatMap((id) => doc.nodes.find((n) => n.id === id) ?? []) : []

  const addScreen = async (device: DevicePreset) => {
    const named = NEW_SCREEN_TREE.map((root) => ({
      ...root,
      children: [
        { ...(root.children[0] as object), tag: 'h1' as const, class: 'text-2xl font-medium', text: t('stitchkit.newScreen.title') },
        { ...(root.children[1] as object), tag: 'p' as const, class: 'text-sm text-muted-foreground', text: t('stitchkit.newScreen.hint') },
      ],
    }))
    const doc = await api.createScreen(projectId, {
      pageId: pageId ?? undefined,
      name: t('stitchkit.newScreen.name', { n: screenDocs.length + 1 }),
      device,
      tree: named,
    })
    select({ screenId: doc.screen.id, nodeId: null })
  }

  const addComponent = async () => {
    const tree = NEW_COMPONENT_TREE.map((root) => ({
      ...root,
      children: [
        { tag: 'h3' as const, name: t('stitchkit.newComponent.titleName'), class: 'font-medium', text: t('stitchkit.newComponent.title') },
        {
          tag: 'p' as const,
          name: t('stitchkit.newComponent.descriptionName'),
          class: 'text-sm text-muted-foreground',
          text: t('stitchkit.newComponent.description'),
        },
      ],
    }))
    const doc = await api.createComponent(projectId, {
      pageId: pageId ?? undefined,
      name: t('stitchkit.newComponent.name', { n: componentScreens.length + 1 }),
      tree,
    })
    select({ screenId: doc.screen.id, nodeId: null })
  }

  const undoRedo = (redo: boolean) => {
    if (!selectedDoc) return
    if (redo ? selectedDoc.screen.canRedo : selectedDoc.screen.canUndo)
      void run(redo ? api.redo(selectedDoc.screen.id) : api.undo(selectedDoc.screen.id))
  }

  const copy = () => {
    const doc = docOf(selection.screenId)
    const ids = selectedIds(selection)
    if (!doc || !ids.length) return 0
    const count = copyNodes(projectId, doc.nodes, ids)
    toast.success(t('stitchkit.toast.copied', { count }))
    return count
  }

  const paste = () => {
    const doc = docOf(selection.screenId)
    const clip = readClipboard(projectId, doc?.screen.id)
    if (!clip) return toast.error(t('stitchkit.toast.clipboardEmpty'))
    if (!doc) return toast.error(t('stitchkit.toast.pickTarget'))
    const target = insertTarget(doc, selection.nodeId)
    void run(
      api
        .insertNodes(doc.screen.id, { parentId: target.parentId, index: target.index, nodes: clip })
        .then((r) => select({ screenId: doc.screen.id, nodeId: r.ids[0] ?? null, more: r.ids.slice(1) })),
    )
  }

  const removeSelected = (cut: boolean) => {
    const doc = docOf(selection.screenId)
    const ids = selectedIds(selection)
    const picked = pick(doc, ids)
    if (!doc || !picked.length) return
    if (cut) copyNodes(projectId, doc.nodes, ids)
    const single = picked.length === 1 ? picked[0] : undefined
    select({ screenId: doc.screen.id, nodeId: !cut && single ? single.parentId : null })
    void run(single ? api.deleteNode(single.id, single) : api.deleteNodes(ids, doc.screen.version))
  }

  const duplicateSelected = () => {
    const doc = docOf(selection.screenId)
    const ids = selectedIds(selection)
    if (!doc || !ids.length) return
    void run(api.duplicateNodes(ids).then((r) => select({ screenId: doc.screen.id, nodeId: r.ids[0] ?? null, more: r.ids.slice(1) })))
  }

  const groupSelected = () => {
    const doc = docOf(selection.screenId)
    const ids = selectedIds(selection)
    if (!doc || ids.length < 2) return
    void run(api.groupNodes(ids, doc.screen.version).then((r) => select({ screenId: doc.screen.id, nodeId: r.groupId })))
  }

  const editText = (screenId: string, nodeId: string, text: string, expectedRev?: number) => {
    const node = state.screens[screenId]?.nodes.find((n) => n.id === nodeId)
    if (node && canWrite) void run(api.updateNode(nodeId, { text: text === '' ? null : text }, { rev: expectedRev ?? node.rev }))
  }

  const moveNode = (screenId: string, nodeId: string, targetId: string, zone: DropZone, expectedRev?: number) => {
    const doc = state.screens[screenId]
    const node = doc?.nodes.find((n) => n.id === nodeId)
    const dest = doc && canWrite ? dropTarget(doc.nodes, nodeId, targetId, zone) : null
    if (dest && node) void run(api.moveNode(nodeId, dest.parentId, dest.index, { rev: expectedRev ?? node.rev }))
    else setRenderNonce((n) => n + 1)
  }

  const resizeNode = (screenId: string, nodeId: string, size: { width?: number; height?: number }, expectedRev?: number) => {
    const node = state.screens[screenId]?.nodes.find((n) => n.id === nodeId)
    if (!node || !canWrite) return
    const ops = [
      ...(size.width === undefined ? [] : [{ group: 'width', value: `w-[${Math.round(size.width)}px]` }]),
      ...(size.height === undefined ? [] : [{ group: 'height', value: `h-[${Math.round(size.height)}px]` }]),
    ]
    if (ops.length) void run(api.styleNodes([{ id: node.id, rev: expectedRev ?? node.rev }], ops))
  }

  const moveScreen = (screenId: string, to: { x: number; y: number }) => api.updateScreen(screenId, to)

  const toggleColorMode = () => {
    const next: ColorMode = colorMode === 'dark' ? 'light' : 'dark'
    setColorChoice(next)
    try {
      localStorage.setItem(COLOR_MODE_KEY, next)
    } catch {
      // The choice still holds for this session when storage is blocked.
    }
  }

  const status_: StreamStatus | 'saving' = pendingChanges > 0 ? 'saving' : status
  return {
    api,
    t,
    readOnly,
    state,
    project,
    status: status_,
    screens,
    pages,
    pageId,
    pageScreens,
    screenDocs,
    componentScreens,
    components,
    selection,
    selectedDoc,
    hover,
    setHover,
    camera,
    setCamera,
    contentHeights,
    setContentHeight,
    frames,
    sections,
    css: css.data ?? null,
    catalogBounds: catalog ? [{ x: catalog.bounds.x, y: catalog.bounds.y, w: catalog.bounds.w, h: catalog.bounds.h }] : [],
    commentPins,
    upsertComment,
    composer,
    openComposer,
    closeComposer,
    addComment,
    bubbleId,
    bubbleAt,
    setBubbleId,
    resolveComment,
    copyBrief,
    redesignOf,
    openRedesign,
    closeRedesign,
    submitRedesign,
    aiActivity,
    renderNonce,
    fitRequest,
    leftTab,
    setLeftTab,
    showFlows,
    setShowFlows,
    colorMode,
    toggleColorMode,
    select,
    openPage,
    requestFit,
    run,
    pick,
    docOf,
    addScreen,
    addComponent,
    undoRedo,
    copy,
    paste,
    removeSelected,
    duplicateSelected,
    groupSelected,
    editText,
    moveNode,
    resizeNode,
    moveScreen,
    sizes: DEVICES,
  }
}

export type StitchkitEditorModel = ReturnType<typeof useStitchkitEditor>

// One pin per node that still has an open comment, per screen. Comments come with the document, so nothing is read again.
function useCommentPins(state: DocState) {
  return useMemo(() => {
    const comments = visibleComments(state)
    const counts = new Map<string, Map<string, number>>()
    for (const c of comments) {
      if (c.status !== 'open' || !c.nodeId) continue
      const byNode = counts.get(c.screenId) ?? new Map<string, number>()
      byNode.set(c.nodeId, (byNode.get(c.nodeId) ?? 0) + 1)
      counts.set(c.screenId, byNode)
    }
    const pins: Record<string, { id: string; count: number }[]> = {}
    for (const [screenId, byNode] of counts) pins[screenId] = [...byNode].map(([id, count]) => ({ id, count }))
    return { pins, comments }
  }, [state])
}
