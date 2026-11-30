import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  GitBranch,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { FlowCanvas, type FlowCanvasNode } from '@/components/ui/flow-canvas'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ProjectPane, ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Separator } from '@/components/ui/separator'
import { SequenceCanvas, type SequenceCanvasStep } from '@/components/ui/sequence-canvas'
import { Textarea } from '@/components/ui/textarea'
import { ApiError } from '@/lib/api'
import type { ProjectsViewModel } from '../hooks/use-projects.viewmodel'
import {
  type ApiNode,
  PRODUCT_FLOW_NODE_KINDS,
  type ProductFlowDiagramKind,
  type ProductFlowEdge,
  type ProductFlowNode,
  type ProductFlowNodeKind,
  SEQUENCE_ARROW_STYLES,
  SEQUENCE_STEP_KINDS,
  type SequenceActor,
  type SequenceArrowStyle,
  type SequenceStep,
  type SequenceStepKind,
} from '../models/portal.model'
import {
  autoLayoutFlow,
  type FlowLayoutDirection,
  flattenCollectionRequests,
  flowToMermaid,
  sequenceToMermaid,
} from '../utils/product-flow.utils'
import { ChartSkeleton, EmptyView, ErrorView } from './state.view'

const NONE_VALUE = '__none__'

function nextNodeId(nodes: ProductFlowNode[]): string {
  const used = new Set(nodes.map((n) => n.id))
  let idx = nodes.length + 1
  while (used.has(`node_${idx}`)) idx += 1
  return `node_${idx}`
}

function nextEdgeId(edges: ProductFlowEdge[]): string {
  const used = new Set(edges.map((e) => e.id))
  let idx = edges.length + 1
  while (used.has(`edge_${idx}`)) idx += 1
  return `edge_${idx}`
}

function nextActorId(actors: SequenceActor[]): string {
  const used = new Set(actors.map((a) => a.id))
  let idx = actors.length + 1
  while (used.has(`actor_${idx}`)) idx += 1
  return `actor_${idx}`
}

function nextSeqStepId(steps: SequenceStep[]): string {
  const used = new Set(steps.map((s) => s.id))
  let idx = steps.length + 1
  while (used.has(`step_${idx}`)) idx += 1
  return `step_${idx}`
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}

export function ProjectFlowsView({ vm, apiTree }: { vm: ProjectsViewModel; apiTree?: ApiNode[] }) {
  const serverFlow = vm.selectedProductFlow.data ?? null
  return (
    <ProjectFlowsContent
      key={serverFlow ? `${serverFlow.id}:${serverFlow.version}` : 'empty'}
      vm={vm}
      apiTree={apiTree}
      serverFlow={serverFlow}
    />
  )
}

function ProjectFlowsContent({
  vm,
  apiTree,
  serverFlow,
}: {
  vm: ProjectsViewModel
  apiTree?: ApiNode[]
  serverFlow: ProjectsViewModel['selectedProductFlow']['data'] | null
}) {
  const { t } = useTranslation()
  const [createOpen, setCreateOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [newDescription, setNewDescription] = useState('')
  const [newDiagramKind, setNewDiagramKind] = useState<ProductFlowDiagramKind>('flowchart')
  const [editDetailsOpen, setEditDetailsOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false)
  const [layoutDirection, setLayoutDirection] = useState<FlowLayoutDirection>('TB')
  const [layoutTick, setLayoutTick] = useState(0)

  const [draftName, setDraftName] = useState(() => serverFlow?.name ?? '')
  const [draftDescription, setDraftDescription] = useState(() => serverFlow?.description ?? '')
  const draftDiagramKind: ProductFlowDiagramKind = serverFlow?.diagramKind ?? 'flowchart'
  const [draftNodes, setDraftNodes] = useState<ProductFlowNode[]>(() => serverFlow?.nodes ?? [])
  const [draftEdges, setDraftEdges] = useState<ProductFlowEdge[]>(() => serverFlow?.edges ?? [])
  const [draftActors, setDraftActors] = useState<SequenceActor[]>(() => serverFlow?.sequence?.actors ?? [])
  const [draftSeqSteps, setDraftSeqSteps] = useState<SequenceStep[]>(() => serverFlow?.sequence?.steps ?? [])
  const draftVersion = serverFlow?.version ?? 1
  const [dirty, setDirty] = useState(false)

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null)
  const [nodePopoverOpen, setNodePopoverOpen] = useState(false)
  const [connectingFromId, setConnectingFromId] = useState<string | null>(null)

  const [selectedActorId, setSelectedActorId] = useState<string | null>(null)
  const [selectedSeqStepId, setSelectedSeqStepId] = useState<string | null>(null)
  const [actorPopoverOpen, setActorPopoverOpen] = useState(false)
  const [seqStepPopoverOpen, setSeqStepPopoverOpen] = useState(false)

  const [copiedMermaid, setCopiedMermaid] = useState(false)

  const requestOptions = useMemo(() => flattenCollectionRequests(apiTree), [apiTree])
  const requestById = useMemo(() => new Map(requestOptions.map((req) => [req.id, req])), [requestOptions])
  const allIssuesList = vm.allWorkIssues
  const issueById = useMemo(() => new Map(allIssuesList.map((issue) => [issue.id, issue])), [allIssuesList])
  const epicById = useMemo(() => new Map(vm.epicList.map((epic) => [epic.id, epic])), [vm.epicList])
  const flowSummaryById = useMemo(() => new Map(vm.productFlowList.map((item) => [item.id, item])), [vm.productFlowList])
  const otherFlows = useMemo(() => vm.productFlowList.filter((item) => item.id !== serverFlow?.id), [vm.productFlowList, serverFlow?.id])

  const canEditFlow = vm.isApprover

  const canvasNodes: FlowCanvasNode[] = useMemo(
    () =>
      draftNodes.map((node) => {
        const epic = node.epicId ? epicById.get(node.epicId) : null
        const issue = node.issueId ? issueById.get(node.issueId) : null
        const req = node.requestId ? requestById.get(node.requestId) : null
        const targetFlow = node.targetFlowId ? flowSummaryById.get(node.targetFlowId) : null
        const missingEpic = !!node.epicId && !epic && node.links?.epic?.missing === true
        const missingIssue = !!node.issueId && !issue && node.links?.issue?.missing === true
        const missingReq = !!node.requestId && !req && node.links?.request?.missing === true
        const missingFlow = !!node.targetFlowId && !targetFlow && node.links?.targetFlow?.missing === true
        const hasMissingLink = missingEpic || missingIssue || missingReq || missingFlow

        const badge =
          issue?.ticketCode ??
          issue?.key ??
          node.links?.issue?.ticketCode ??
          node.links?.issue?.key ??
          epic?.featureCode ??
          epic?.key ??
          node.links?.epic?.featureCode ??
          node.links?.epic?.key ??
          null

        const meta = hasMissingLink
          ? t('projects.flow.missingLink')
          : targetFlow
            ? `→ ${targetFlow.name}`
            : node.links?.targetFlow && !node.links.targetFlow.missing
              ? `→ ${node.links.targetFlow.name ?? ''}`
              : req
                ? `${req.method} ${req.name}`
                : node.links?.request && !node.links.request.missing
                  ? `${node.links.request.method ?? ''} ${node.links.request.path ?? node.links.request.name ?? ''}`.trim()
                  : node.description || null

        return {
          id: node.id,
          kind: node.kind,
          label: node.label,
          description: node.description,
          x: node.x,
          y: node.y,
          badge,
          meta,
          hasMissingLink,
          dimmed: vm.flowHighlightEpicId !== 'all' && node.epicId !== vm.flowHighlightEpicId,
        }
      }),
    [draftNodes, epicById, issueById, requestById, flowSummaryById, t, vm.flowHighlightEpicId],
  )

  const canvasSeqSteps: SequenceCanvasStep[] = useMemo(
    () =>
      draftSeqSteps.map((step) => {
        const epic = step.epicId ? epicById.get(step.epicId) : null
        const issue = step.issueId ? issueById.get(step.issueId) : null
        const req = step.requestId ? requestById.get(step.requestId) : null
        const targetFlow = step.targetFlowId ? flowSummaryById.get(step.targetFlowId) : null
        const missingEpic = !!step.epicId && !epic && step.links?.epic?.missing === true
        const missingIssue = !!step.issueId && !issue && step.links?.issue?.missing === true
        const missingReq = !!step.requestId && !req && step.links?.request?.missing === true
        const missingFlow = !!step.targetFlowId && !targetFlow && step.links?.targetFlow?.missing === true
        const hasMissingLink = missingEpic || missingIssue || missingReq || missingFlow

        const badge = hasMissingLink
          ? t('projects.flow.missingLink')
          : req
            ? `${req.method} ${req.url || req.name}`
            : issue
              ? `${issue.ticketCode ?? issue.key}`
              : epic
                ? `${epic.featureCode ?? epic.key}`
                : null

        return {
          id: step.id,
          kind: step.kind,
          label: step.label,
          fromActorId: step.fromActorId,
          toActorId: step.toActorId,
          style: step.style,
          badge,
          targetFlowName: targetFlow?.name ?? step.links?.targetFlow?.name ?? null,
          hasMissingLink,
          dimmed: vm.flowHighlightEpicId !== 'all' && step.epicId !== vm.flowHighlightEpicId,
        }
      }),
    [draftSeqSteps, epicById, issueById, requestById, flowSummaryById, t, vm.flowHighlightEpicId],
  )

  const selectedNode = selectedNodeId ? (draftNodes.find((n) => n.id === selectedNodeId) ?? null) : null
  const selectedEdge = selectedEdgeId ? (draftEdges.find((e) => e.id === selectedEdgeId) ?? null) : null
  const selectedActor = selectedActorId ? (draftActors.find((a) => a.id === selectedActorId) ?? null) : null
  const selectedSeqStep = selectedSeqStepId ? (draftSeqSteps.find((s) => s.id === selectedSeqStepId) ?? null) : null

  const mermaidText = useMemo(
    () =>
      draftDiagramKind === 'sequence'
        ? sequenceToMermaid({ actors: draftActors, steps: draftSeqSteps })
        : flowToMermaid(draftNodes, draftEdges, layoutDirection),
    [draftDiagramKind, draftActors, draftSeqSteps, draftNodes, draftEdges, layoutDirection],
  )

  const versionConflict = vm.updateProductFlow.error instanceof ApiError && vm.updateProductFlow.error.status === 409

  const handleAddNode = (kind: ProductFlowNodeKind, anchor?: { sourceId: string; dir: 'below' | 'right' }) => {
    const id = nextNodeId(draftNodes)
    let x = (draftNodes.length % 3) * 240
    let y = Math.floor(draftNodes.length / 3) * 128

    if (anchor) {
      const source = draftNodes.find((item) => item.id === anchor.sourceId)
      if (source) {
        x = anchor.dir === 'right' ? source.x + 256 : source.x
        y = anchor.dir === 'below' ? source.y + 128 : source.y
      }
    }

    const next: ProductFlowNode = {
      id,
      kind,
      label: t(`projects.flow.nodeKind.${kind}`),
      description: '',
      x,
      y,
      epicId: null,
      issueId: null,
      requestId: null,
      targetFlowId: null,
    }
    setDraftNodes((prev) => [...prev, next])
    if (anchor) {
      const edgeId = nextEdgeId(draftEdges)
      setDraftEdges((prev) => [...prev, { id: edgeId, from: anchor.sourceId, to: id, label: '' }])
    }
    setSelectedNodeId(id)
    setSelectedEdgeId(null)
    setNodePopoverOpen(true)
    setDirty(true)
  }

  const updateNodeById = (nodeId: string, patch: Partial<ProductFlowNode>) => {
    setDraftNodes((prev) => prev.map((node) => (node.id === nodeId ? { ...node, ...patch } : node)))
    setDirty(true)
  }

  const deleteNodeById = (nodeId: string) => {
    setDraftNodes((prev) => prev.filter((node) => node.id !== nodeId))
    setDraftEdges((prev) => prev.filter((edge) => edge.from !== nodeId && edge.to !== nodeId))
    setSelectedNodeId(null)
    setNodePopoverOpen(false)
    setConnectingFromId(null)
    setDirty(true)
  }

  const handleConnect = (fromId: string, toId: string) => {
    if (fromId === toId) {
      setConnectingFromId(null)
      return
    }
    const exists = draftEdges.some((edge) => edge.from === fromId && edge.to === toId)
    if (!exists) {
      const id = nextEdgeId(draftEdges)
      setDraftEdges((prev) => [...prev, { id, from: fromId, to: toId, label: '' }])
      setSelectedEdgeId(id)
      setSelectedNodeId(null)
      setNodePopoverOpen(false)
      setDirty(true)
    }
    setConnectingFromId(null)
  }

  // Sequence diagram mutations
  const handleAddActor = () => {
    const id = nextActorId(draftActors)
    const next: SequenceActor = { id, name: `${t('projects.flow.sequence.actorDefault')} ${draftActors.length + 1}` }
    setDraftActors((prev) => [...prev, next])
    setSelectedActorId(id)
    setSelectedSeqStepId(null)
    setActorPopoverOpen(true)
    setDirty(true)
  }

  const updateActorById = (actorId: string, name: string) => {
    setDraftActors((prev) => prev.map((actor) => (actor.id === actorId ? { ...actor, name } : actor)))
    setDirty(true)
  }

  const moveActor = (actorId: string, delta: -1 | 1) => {
    setDraftActors((prev) => {
      const idx = prev.findIndex((a) => a.id === actorId)
      const target = idx + delta
      if (idx < 0 || target < 0 || target >= prev.length) return prev
      const copy = [...prev]
      const [item] = copy.splice(idx, 1)
      copy.splice(target, 0, item)
      return copy
    })
    setDirty(true)
  }

  const deleteActorById = (actorId: string) => {
    if (draftActors.length <= 1) return
    setDraftActors((prev) => prev.filter((a) => a.id !== actorId))
    setDraftSeqSteps((prev) => prev.filter((s) => s.fromActorId !== actorId && s.toActorId !== actorId))
    setSelectedActorId(null)
    setActorPopoverOpen(false)
    setDirty(true)
  }

  const handleAddSeqStep = (opts: { kind: SequenceStepKind; style: SequenceArrowStyle; selfLoop?: boolean; insertAfterId?: string }) => {
    if (draftActors.length === 0) return
    const first = draftActors[0].id
    const second = draftActors[1]?.id ?? first
    const id = nextSeqStepId(draftSeqSteps)
    const label =
      opts.kind === 'note'
        ? t('projects.flow.sequence.defaultNote')
        : opts.selfLoop
          ? t('projects.flow.sequence.defaultSelf')
          : opts.style === 'dashed'
            ? t('projects.flow.sequence.defaultResponse')
            : t('projects.flow.sequence.defaultMessage')
    const next: SequenceStep = {
      id,
      kind: opts.kind,
      label,
      fromActorId: first,
      toActorId: opts.selfLoop ? first : second,
      style: opts.style,
      epicId: null,
      issueId: null,
      requestId: null,
      targetFlowId: null,
    }
    setDraftSeqSteps((prev) => {
      if (!opts.insertAfterId) return [...prev, next]
      const idx = prev.findIndex((s) => s.id === opts.insertAfterId)
      if (idx < 0) return [...prev, next]
      const copy = [...prev]
      copy.splice(idx + 1, 0, next)
      return copy
    })
    setSelectedSeqStepId(id)
    setSelectedActorId(null)
    setSeqStepPopoverOpen(true)
    setDirty(true)
  }

  const updateSeqStepById = (stepId: string, patch: Partial<SequenceStep>) => {
    setDraftSeqSteps((prev) => prev.map((step) => (step.id === stepId ? { ...step, ...patch } : step)))
    setDirty(true)
  }

  const moveSeqStep = (stepId: string, delta: -1 | 1) => {
    setDraftSeqSteps((prev) => {
      const idx = prev.findIndex((s) => s.id === stepId)
      const target = idx + delta
      if (idx < 0 || target < 0 || target >= prev.length) return prev
      const copy = [...prev]
      const [item] = copy.splice(idx, 1)
      copy.splice(target, 0, item)
      return copy
    })
    setDirty(true)
  }

  const deleteSeqStepById = (stepId: string) => {
    setDraftSeqSteps((prev) => prev.filter((step) => step.id !== stepId))
    setSelectedSeqStepId(null)
    setSeqStepPopoverOpen(false)
    setDirty(true)
  }

  const handleSave = () => {
    if (!serverFlow) return
    vm.updateProductFlow.mutate({
      flowId: serverFlow.id,
      input: {
        version: draftVersion,
        name: draftName.trim() || serverFlow.name,
        description: draftDescription,
        diagramKind: draftDiagramKind,
        nodes: draftDiagramKind === 'flowchart' ? draftNodes.map(({ links: _links, ...rest }) => rest) : [],
        edges: draftDiagramKind === 'flowchart' ? draftEdges : [],
        sequence:
          draftDiagramKind === 'sequence'
            ? {
                actors: draftActors,
                steps: draftSeqSteps.map(({ links: _links, ...rest }) => rest),
              }
            : null,
      },
    })
  }

  const handleAutoLayout = (direction: FlowLayoutDirection) => {
    setLayoutDirection(direction)
    setDraftNodes((prev) => autoLayoutFlow(prev, draftEdges, direction))
    setLayoutTick((n) => n + 1)
    setLayoutMenuOpen(false)
    setDirty(true)
  }

  const handleCopyMermaid = async () => {
    try {
      await navigator.clipboard.writeText(mermaidText)
      setCopiedMermaid(true)
      window.setTimeout(() => setCopiedMermaid(false), 1800)
    } catch {
      // Clipboard unavailable in restricted context.
    }
  }

  const handleCreateFlow = (withTemplate: boolean) => {
    const trimmed = newName.trim()
    if (!trimmed) return
    const firstEpicId = vm.epicList[0]?.id ?? null

    if (newDiagramKind === 'sequence') {
      const sequence = withTemplate
        ? {
            actors: [
              { id: 'actor_1', name: t('projects.flow.sequence.starterUser') },
              { id: 'actor_2', name: t('projects.flow.sequence.starterWeb') },
              { id: 'actor_3', name: t('projects.flow.sequence.starterApi') },
            ],
            steps: [
              {
                id: 'step_1',
                kind: 'note' as const,
                label: t('projects.flow.sequence.starterNote'),
                fromActorId: 'actor_1',
                toActorId: 'actor_3',
                style: 'solid' as const,
                epicId: firstEpicId,
                issueId: null,
                requestId: null,
                targetFlowId: null,
              },
              {
                id: 'step_2',
                kind: 'message' as const,
                label: t('projects.flow.templateScreen'),
                fromActorId: 'actor_1',
                toActorId: 'actor_2',
                style: 'solid' as const,
                epicId: firstEpicId,
                issueId: null,
                requestId: null,
                targetFlowId: null,
              },
              {
                id: 'step_3',
                kind: 'message' as const,
                label: t('projects.flow.templateApi'),
                fromActorId: 'actor_2',
                toActorId: 'actor_3',
                style: 'solid' as const,
                epicId: firstEpicId,
                issueId: null,
                requestId: null,
                targetFlowId: null,
              },
              {
                id: 'step_4',
                kind: 'message' as const,
                label: '200 OK',
                fromActorId: 'actor_3',
                toActorId: 'actor_2',
                style: 'dashed' as const,
                epicId: firstEpicId,
                issueId: null,
                requestId: null,
                targetFlowId: null,
              },
            ],
          }
        : {
            actors: [
              { id: 'actor_1', name: t('projects.flow.sequence.starterUser') },
              { id: 'actor_2', name: t('projects.flow.sequence.starterApi') },
            ],
            steps: [],
          }

      vm.createProductFlow.mutate(
        { name: trimmed, description: newDescription.trim(), diagramKind: 'sequence', nodes: [], edges: [], sequence },
        {
          onSuccess: () => {
            setCreateOpen(false)
            setNewName('')
            setNewDescription('')
          },
        },
      )
      return
    }

    const starterNodes = withTemplate
      ? [
          {
            id: 'start_1',
            kind: 'start' as const,
            label: t('projects.flow.templateStart'),
            description: '',
            x: 0,
            y: 0,
            epicId: firstEpicId,
            issueId: null,
            requestId: null,
            targetFlowId: null,
          },
          {
            id: 'screen_1',
            kind: 'screen' as const,
            label: t('projects.flow.templateScreen'),
            description: '',
            x: -16,
            y: 128,
            epicId: firstEpicId,
            issueId: null,
            requestId: null,
            targetFlowId: null,
          },
          {
            id: 'api_1',
            kind: 'api' as const,
            label: t('projects.flow.templateApi'),
            description: '',
            x: -16,
            y: 256,
            epicId: firstEpicId,
            issueId: null,
            requestId: null,
            targetFlowId: null,
          },
          {
            id: 'end_1',
            kind: 'end' as const,
            label: t('projects.flow.templateEnd'),
            description: '',
            x: 0,
            y: 384,
            epicId: firstEpicId,
            issueId: null,
            requestId: null,
            targetFlowId: null,
          },
        ]
      : []
    const starterEdges = withTemplate
      ? [
          { id: 'edge_1', from: 'start_1', to: 'screen_1', label: '' },
          { id: 'edge_2', from: 'screen_1', to: 'api_1', label: t('projects.flow.templateSubmit') },
          { id: 'edge_3', from: 'api_1', to: 'end_1', label: '200 OK' },
        ]
      : []

    vm.createProductFlow.mutate(
      { name: trimmed, description: newDescription.trim(), diagramKind: 'flowchart', nodes: starterNodes, edges: starterEdges },
      {
        onSuccess: () => {
          setCreateOpen(false)
          setNewName('')
          setNewDescription('')
        },
      },
    )
  }

  if (vm.productFlows.isPending) return <ChartSkeleton />
  if (vm.productFlows.error) {
    return <ErrorView error={vm.productFlows.error} retry={() => void vm.productFlows.refetch()} />
  }

  return (
    <>
      {vm.productFlowList.length === 0 ? (
        <Card className="rounded-lg p-6 shadow-none" data-testid="product-flow-empty">
          <FieldGroup className="items-center gap-4">
            <EmptyView title={t('projects.flow.emptyTitle')} description={t('projects.flow.emptyDescription')} />
            {canEditFlow && (
              <Button
                className="cursor-pointer"
                onClick={() => {
                  vm.createProductFlow.reset()
                  setNewDiagramKind('flowchart')
                  setCreateOpen(true)
                }}
                data-testid="product-flow-create-empty"
              >
                {t('projects.flow.newFlow')}
              </Button>
            )}
          </FieldGroup>
        </Card>
      ) : (
        <ProjectStack className="gap-3" data-testid="product-flow-view">
          <ProjectRow className="flex-wrap justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2">
            <ProjectRow className="min-w-0 flex-wrap gap-2">
              {vm.flowBreadcrumbs.map((crumb, idx) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: fixed list of steps in order
                <ProjectRow key={`${crumb.id}-${idx}`} className="gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 cursor-pointer gap-1 px-2 text-xs text-muted-foreground"
                    onClick={() => vm.popFlowBreadcrumb(idx)}
                  >
                    <ArrowLeft className="size-3" />
                    <ProjectText className="max-w-32 truncate text-xs">{crumb.name}</ProjectText>
                  </Button>
                  <ProjectText className="text-xs text-muted-foreground">/</ProjectText>
                </ProjectRow>
              ))}

              <Select value={vm.selectedFlowId} onValueChange={vm.selectProductFlow}>
                <SelectTrigger className="h-8 w-64 max-w-full bg-card text-sm font-medium" data-testid="product-flow-switcher">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {vm.productFlowList.map((flow) => (
                    <SelectItem key={flow.id} value={flow.id}>
                      <ProjectRow className="gap-2">
                        <ProjectText className="truncate text-xs font-medium">{flow.name}</ProjectText>
                        <Badge variant="outline" className="px-1.5 py-0 text-xs font-normal text-muted-foreground">
                          {t(`projects.flow.diagramKindShort.${flow.diagramKind}`)}
                        </Badge>
                      </ProjectRow>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {canEditFlow && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 cursor-pointer gap-1 px-2.5 text-xs"
                  onClick={() => {
                    vm.createProductFlow.reset()
                    setNewDiagramKind('flowchart')
                    setCreateOpen(true)
                  }}
                  data-testid="product-flow-new-button"
                >
                  <Plus className="size-3.5" />
                  <ProjectText className="text-xs">{t('projects.flow.newFlow')}</ProjectText>
                </Button>
              )}

              {dirty && (
                <Badge variant="secondary" className="text-xs font-normal">
                  {t('projects.flow.unsaved')}
                </Badge>
              )}
            </ProjectRow>

            <ProjectRow className="shrink-0 flex-wrap gap-2">
              {vm.epicList.length > 0 && (
                <Select value={vm.flowHighlightEpicId} onValueChange={vm.setFlowHighlightEpicId}>
                  <SelectTrigger className="h-8 w-44 text-xs" data-testid="product-flow-epic-highlight">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t('projects.flow.allEpicsFullApp')}</SelectItem>
                    {vm.epicList.map((epic) => (
                      <SelectItem key={epic.id} value={epic.id}>
                        {`${epic.featureCode ?? epic.key} · ${epic.title}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              {canEditFlow && draftDiagramKind === 'flowchart' && (
                <Popover open={layoutMenuOpen} onOpenChange={setLayoutMenuOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 cursor-pointer gap-1.5 text-xs"
                      data-testid="product-flow-auto-layout"
                    >
                      <LayoutGrid className="size-3.5" />
                      <ProjectText className="text-xs">{t('projects.flow.autoLayout')}</ProjectText>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-60 p-1">
                    <ProjectStack className="gap-0.5">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full cursor-pointer justify-start gap-2 text-xs font-normal"
                        onClick={() => handleAutoLayout('TB')}
                        data-testid="product-flow-layout-tb"
                      >
                        <ArrowDown className="size-3.5 text-muted-foreground" />
                        <ProjectText className="text-xs">{t('projects.flow.layoutVertical')}</ProjectText>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full cursor-pointer justify-start gap-2 text-xs font-normal"
                        onClick={() => handleAutoLayout('LR')}
                        data-testid="product-flow-layout-lr"
                      >
                        <ArrowRight className="size-3.5 text-muted-foreground" />
                        <ProjectText className="text-xs">{t('projects.flow.layoutHorizontal')}</ProjectText>
                      </Button>
                    </ProjectStack>
                  </PopoverContent>
                </Popover>
              )}

              {canEditFlow && (
                <Button
                  size="sm"
                  className="h-8 cursor-pointer text-xs"
                  disabled={!dirty || vm.updateProductFlow.isPending}
                  onClick={handleSave}
                  data-testid="product-flow-save"
                >
                  {vm.updateProductFlow.isPending ? t('common.saving') : t('projects.saveChanges')}
                </Button>
              )}

              <Popover open={moreOpen} onOpenChange={setMoreOpen}>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    className="size-8 cursor-pointer"
                    aria-label={t('projects.actionsLabel')}
                    data-testid="product-flow-more-menu"
                  >
                    <MoreHorizontal className="size-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="end" className="w-52 p-1">
                  <ProjectStack className="gap-0.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full cursor-pointer justify-start gap-2 text-xs font-normal"
                      onClick={() => {
                        void handleCopyMermaid()
                        setMoreOpen(false)
                      }}
                      data-testid="product-flow-copy-mermaid"
                    >
                      {copiedMermaid ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5 text-muted-foreground" />}
                      <ProjectText className="text-xs">{copiedMermaid ? t('common.copied') : t('projects.flow.copyMermaid')}</ProjectText>
                    </Button>
                    {canEditFlow && (
                      <>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full cursor-pointer justify-start gap-2 text-xs font-normal"
                          onClick={() => {
                            setMoreOpen(false)
                            setEditDetailsOpen(true)
                          }}
                          data-testid="product-flow-edit-details"
                        >
                          <Pencil className="size-3.5 text-muted-foreground" />
                          <ProjectText className="text-xs">{t('projects.flow.editDetails')}</ProjectText>
                        </Button>
                        <Separator className="my-1" />
                        <Button
                          variant="ghost"
                          size="sm"
                          className="w-full cursor-pointer justify-start gap-2 text-xs font-normal text-destructive"
                          onClick={() => {
                            setMoreOpen(false)
                            setDeleteOpen(true)
                          }}
                          data-testid="product-flow-delete"
                        >
                          <Trash2 className="size-3.5" />
                          <ProjectText className="text-xs text-destructive">{t('common.remove')}</ProjectText>
                        </Button>
                      </>
                    )}
                  </ProjectStack>
                </PopoverContent>
              </Popover>
            </ProjectRow>
          </ProjectRow>

          {versionConflict && (
            <Alert variant="destructive" data-testid="product-flow-version-conflict">
              <AlertTitle>{t('projects.flow.conflictTitle')}</AlertTitle>
              <AlertDescription>{t('projects.flow.conflictDescription')}</AlertDescription>
              <Button
                size="sm"
                variant="outline"
                className="mt-2 cursor-pointer"
                onClick={() => {
                  vm.updateProductFlow.reset()
                  void vm.selectedProductFlow.refetch()
                }}
              >
                {t('projects.flow.reloadLatest')}
              </Button>
            </Alert>
          )}

          {vm.updateProductFlow.error && !versionConflict && <FieldError>{vm.updateProductFlow.error.message}</FieldError>}

          {connectingFromId && (
            <Alert data-testid="product-flow-connecting-banner">
              <AlertTitle>{t('projects.flow.connectingTitle')}</AlertTitle>
              <AlertDescription>{t('projects.flow.connectingDescription')}</AlertDescription>
              <Button size="sm" variant="outline" className="mt-2 cursor-pointer" onClick={() => setConnectingFromId(null)}>
                {t('common.cancel')}
              </Button>
            </Alert>
          )}

          {vm.selectedProductFlow.isPending ? (
            <ChartSkeleton />
          ) : vm.selectedProductFlow.error ? (
            <ErrorView error={vm.selectedProductFlow.error} retry={() => void vm.selectedProductFlow.refetch()} />
          ) : serverFlow ? (
            draftDiagramKind === 'sequence' ? (
              <SequenceCanvas
                flowKey={serverFlow.id}
                actors={draftActors}
                steps={canvasSeqSteps}
                selectedActorId={selectedActorId}
                selectedStepId={selectedSeqStepId}
                emptyLabel={t('projects.flow.emptyCanvas')}
                onSelectActor={(id) => {
                  setSelectedActorId(id)
                  setSelectedSeqStepId(null)
                  setSeqStepPopoverOpen(false)
                  setActorPopoverOpen(Boolean(id))
                }}
                onSelectStep={(id) => {
                  setSelectedSeqStepId(id)
                  setSelectedActorId(null)
                  setActorPopoverOpen(false)
                  setSeqStepPopoverOpen(Boolean(id))
                }}
                renderActorOverlay={(actor, rect) => {
                  if (!selectedActor || selectedActor.id !== actor.id) return null
                  const barLeft = clamp(rect.left + rect.width / 2 - 120, 12, Math.max(12, rect.canvasWidth - 252))
                  const barTop = clamp(rect.top - 42, 10, Math.max(10, rect.canvasHeight - 60))
                  return (
                    <ProjectPane
                      style={{ left: barLeft, top: barTop }}
                      className="absolute z-30 flex items-center gap-1 rounded-md border border-border bg-card p-1 shadow-md"
                      onPointerDown={(event) => event.stopPropagation()}
                      data-testid="seq-actor-floating-bar"
                    >
                      <Popover open={actorPopoverOpen} onOpenChange={setActorPopoverOpen}>
                        <PopoverTrigger asChild>
                          <Button variant="ghost" size="sm" className="h-7 cursor-pointer gap-1 px-2 text-xs">
                            <Pencil className="size-3" />
                            <ProjectText className="text-xs">{t('projects.editAction')}</ProjectText>
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent
                          align="start"
                          side="bottom"
                          sideOffset={6}
                          collisionPadding={16}
                          onOpenAutoFocus={(event) => event.preventDefault()}
                          className="w-60 p-3"
                        >
                          <Field>
                            <FieldLabel className="text-xs">{t('projects.flow.sequence.actorNameLabel')}</FieldLabel>
                            <Input
                              value={selectedActor.name}
                              disabled={!canEditFlow}
                              onChange={(event) => updateActorById(selectedActor.id, event.target.value)}
                              className="h-8 text-xs"
                              data-testid="seq-actor-name-input"
                            />
                          </Field>
                        </PopoverContent>
                      </Popover>

                      {canEditFlow && (
                        <>
                          <Button variant="ghost" size="icon-sm" className="size-7 cursor-pointer" onClick={() => moveActor(actor.id, -1)}>
                            <ArrowLeft className="size-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon-sm" className="size-7 cursor-pointer" onClick={() => moveActor(actor.id, 1)}>
                            <ArrowRight className="size-3.5" />
                          </Button>
                          {draftActors.length > 1 && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              className="size-7 cursor-pointer text-destructive"
                              onClick={() => deleteActorById(actor.id)}
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </>
                      )}
                    </ProjectPane>
                  )
                }}
                renderStepOverlay={(step, rect) => {
                  if (!selectedSeqStep || selectedSeqStep.id !== step.id) return null
                  const barLeft = clamp(rect.left + rect.width / 2 - 140, 12, Math.max(12, rect.canvasWidth - 300))
                  const barTop = clamp(rect.top - 40, 10, Math.max(10, rect.canvasHeight - 60))
                  const hasJump = Boolean(selectedSeqStep.targetFlowId || selectedSeqStep.epicId || selectedSeqStep.issueId)
                  return (
                    <ProjectPane
                      style={{ left: barLeft, top: barTop }}
                      className="absolute z-30 flex items-center gap-1 rounded-md border border-border bg-card p-1 shadow-md"
                      onPointerDown={(event) => event.stopPropagation()}
                      data-testid="seq-step-floating-bar"
                    >
                      <Popover open={seqStepPopoverOpen} onOpenChange={setSeqStepPopoverOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 cursor-pointer gap-1 px-2 text-xs"
                            data-testid="seq-step-edit-button"
                          >
                            <Pencil className="size-3" />
                            <ProjectText className="text-xs">{t('projects.editAction')}</ProjectText>
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent
                          align="start"
                          side="bottom"
                          sideOffset={6}
                          collisionPadding={16}
                          onOpenAutoFocus={(event) => event.preventDefault()}
                          className="w-80 p-3.5"
                        >
                          <ProjectStack className="gap-2.5">
                            <ProjectRow className="grid grid-cols-2 gap-2">
                              <Field>
                                <FieldLabel className="text-xs">{t('projects.issueType')}</FieldLabel>
                                <Select
                                  value={selectedSeqStep.kind}
                                  disabled={!canEditFlow}
                                  onValueChange={(v) => updateSeqStepById(selectedSeqStep.id, { kind: v as SequenceStepKind })}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {SEQUENCE_STEP_KINDS.map((kind) => (
                                      <SelectItem key={kind} value={kind}>
                                        {t(`projects.flow.sequence.kind.${kind}`)}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </Field>
                              {selectedSeqStep.kind === 'message' && (
                                <Field>
                                  <FieldLabel className="text-xs">{t('projects.flow.sequence.styleLabel')}</FieldLabel>
                                  <Select
                                    value={selectedSeqStep.style}
                                    disabled={!canEditFlow}
                                    onValueChange={(v) => updateSeqStepById(selectedSeqStep.id, { style: v as SequenceArrowStyle })}
                                  >
                                    <SelectTrigger className="h-8 text-xs">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {SEQUENCE_ARROW_STYLES.map((st) => (
                                        <SelectItem key={st} value={st}>
                                          {t(`projects.flow.sequence.style.${st}`)}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </Field>
                              )}
                            </ProjectRow>

                            <Field>
                              <FieldLabel className="text-xs">{t('projects.flow.nodeLabelField')}</FieldLabel>
                              <Input
                                value={selectedSeqStep.label}
                                disabled={!canEditFlow}
                                onChange={(event) => updateSeqStepById(selectedSeqStep.id, { label: event.target.value })}
                                className="h-8 text-xs"
                                data-testid="seq-step-label-input"
                              />
                            </Field>

                            <ProjectRow className="grid grid-cols-2 gap-2">
                              <Field>
                                <FieldLabel className="text-xs">{t('projects.flow.sequence.fromActor')}</FieldLabel>
                                <Select
                                  value={selectedSeqStep.fromActorId}
                                  disabled={!canEditFlow}
                                  onValueChange={(v) => updateSeqStepById(selectedSeqStep.id, { fromActorId: v })}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {draftActors.map((actor) => (
                                      <SelectItem key={actor.id} value={actor.id}>
                                        {actor.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </Field>
                              <Field>
                                <FieldLabel className="text-xs">{t('projects.flow.sequence.toActor')}</FieldLabel>
                                <Select
                                  value={selectedSeqStep.toActorId}
                                  disabled={!canEditFlow}
                                  onValueChange={(v) => updateSeqStepById(selectedSeqStep.id, { toActorId: v })}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {draftActors.map((actor) => (
                                      <SelectItem key={actor.id} value={actor.id}>
                                        {actor.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </Field>
                            </ProjectRow>

                            <Separator />

                            <Field>
                              <FieldLabel className="text-xs">{t('projects.flow.targetFlowLabel')}</FieldLabel>
                              <Select
                                value={selectedSeqStep.targetFlowId ?? NONE_VALUE}
                                disabled={!canEditFlow}
                                onValueChange={(v) => updateSeqStepById(selectedSeqStep.id, { targetFlowId: v === NONE_VALUE ? null : v })}
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={NONE_VALUE}>{t('projects.flow.noneLinked')}</SelectItem>
                                  {otherFlows.map((item) => (
                                    <SelectItem key={item.id} value={item.id}>
                                      {item.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </Field>

                            <ProjectRow className="grid grid-cols-2 gap-2">
                              <Field>
                                <FieldLabel className="text-xs">{t('projects.epicLabel')}</FieldLabel>
                                <Select
                                  value={selectedSeqStep.epicId ?? NONE_VALUE}
                                  disabled={!canEditFlow}
                                  onValueChange={(v) => updateSeqStepById(selectedSeqStep.id, { epicId: v === NONE_VALUE ? null : v })}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value={NONE_VALUE}>{t('projects.noEpic')}</SelectItem>
                                    {vm.epicList.map((epic) => (
                                      <SelectItem key={epic.id} value={epic.id}>{`${epic.featureCode ?? epic.key}`}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </Field>
                              <Field>
                                <FieldLabel className="text-xs">{t('projects.flow.linkedIssueLabel')}</FieldLabel>
                                <Select
                                  value={selectedSeqStep.issueId ?? NONE_VALUE}
                                  disabled={!canEditFlow}
                                  onValueChange={(v) => updateSeqStepById(selectedSeqStep.id, { issueId: v === NONE_VALUE ? null : v })}
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value={NONE_VALUE}>{t('projects.flow.noneLinked')}</SelectItem>
                                    {allIssuesList.map((issue) => (
                                      <SelectItem key={issue.id} value={issue.id}>{`${issue.ticketCode ?? issue.key}`}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </Field>
                            </ProjectRow>

                            <Field>
                              <FieldLabel className="text-xs">{t('projects.flow.linkedApiLabel')}</FieldLabel>
                              <Select
                                value={selectedSeqStep.requestId ?? NONE_VALUE}
                                disabled={!canEditFlow}
                                onValueChange={(v) => updateSeqStepById(selectedSeqStep.id, { requestId: v === NONE_VALUE ? null : v })}
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={NONE_VALUE}>{t('projects.flow.noneLinked')}</SelectItem>
                                  {requestOptions.map((req) => (
                                    <SelectItem key={req.id} value={req.id}>{`${req.method} · ${req.name}`}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </Field>
                          </ProjectStack>
                        </PopoverContent>
                      </Popover>

                      {hasJump && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 cursor-pointer gap-1 px-2 text-xs text-primary"
                          onClick={() => {
                            if (selectedSeqStep.targetFlowId && flowSummaryById.has(selectedSeqStep.targetFlowId)) {
                              vm.jumpToProductFlow(selectedSeqStep.targetFlowId)
                            } else if (selectedSeqStep.issueId && issueById.has(selectedSeqStep.issueId)) {
                              vm.setSelectedIssueId(selectedSeqStep.issueId)
                            } else if (selectedSeqStep.epicId && epicById.has(selectedSeqStep.epicId)) {
                              vm.openEpicWorkspace(selectedSeqStep.epicId)
                            }
                          }}
                        >
                          <ExternalLink className="size-3" />
                          <ProjectText className="text-xs">
                            {selectedSeqStep.targetFlowId ? t('projects.flow.openTargetFlow') : t('projects.flow.openEpicAction')}
                          </ProjectText>
                        </Button>
                      )}

                      {canEditFlow && (
                        <>
                          <Button variant="ghost" size="icon-sm" className="size-7 cursor-pointer" onClick={() => moveSeqStep(step.id, -1)}>
                            <ArrowUp className="size-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon-sm" className="size-7 cursor-pointer" onClick={() => moveSeqStep(step.id, 1)}>
                            <ArrowDown className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7 cursor-pointer"
                            title={t('projects.flow.addBelow')}
                            onClick={() => handleAddSeqStep({ kind: 'message', style: 'solid', insertAfterId: step.id })}
                          >
                            <Plus className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7 cursor-pointer text-destructive"
                            onClick={() => deleteSeqStepById(step.id)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </>
                      )}
                    </ProjectPane>
                  )
                }}
                bottomDock={
                  canEditFlow ? (
                    <ProjectRow className="flex-wrap gap-1 rounded-lg border border-border bg-card p-1 shadow-md">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                        onClick={handleAddActor}
                        data-testid="seq-add-actor"
                      >
                        <Plus className="size-3" />
                        <ProjectText className="text-xs">{t('projects.flow.sequence.addActor')}</ProjectText>
                      </Button>
                      <Separator orientation="vertical" className="h-4" />
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                        disabled={draftActors.length === 0}
                        onClick={() => handleAddSeqStep({ kind: 'note', style: 'solid' })}
                        data-testid="seq-add-note"
                      >
                        <Plus className="size-3" />
                        <ProjectText className="text-xs">{t('projects.flow.sequence.addNote')}</ProjectText>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                        disabled={draftActors.length === 0}
                        onClick={() => handleAddSeqStep({ kind: 'message', style: 'solid' })}
                        data-testid="seq-add-message"
                      >
                        <Plus className="size-3" />
                        <ProjectText className="text-xs">{t('projects.flow.sequence.addMessage')}</ProjectText>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                        disabled={draftActors.length === 0}
                        onClick={() => handleAddSeqStep({ kind: 'message', style: 'dashed' })}
                        data-testid="seq-add-response"
                      >
                        <Plus className="size-3" />
                        <ProjectText className="text-xs">{t('projects.flow.sequence.addResponse')}</ProjectText>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 cursor-pointer gap-1 px-2.5 text-xs"
                        disabled={draftActors.length === 0}
                        onClick={() => handleAddSeqStep({ kind: 'message', style: 'solid', selfLoop: true })}
                        data-testid="seq-add-self"
                      >
                        <Plus className="size-3" />
                        <ProjectText className="text-xs">{t('projects.flow.sequence.addSelf')}</ProjectText>
                      </Button>
                    </ProjectRow>
                  ) : null
                }
              />
            ) : (
              <FlowCanvas
                flowKey={`${serverFlow.id}:${layoutTick}`}
                nodes={canvasNodes}
                edges={draftEdges}
                selectedNodeId={selectedNodeId}
                selectedEdgeId={selectedEdgeId}
                connectingFromId={connectingFromId}
                editable={canEditFlow}
                emptyLabel={t('projects.flow.emptyCanvas')}
                onSelectNode={(id) => {
                  setSelectedNodeId(id)
                  setNodePopoverOpen(Boolean(id))
                  if (id) setSelectedEdgeId(null)
                }}
                onSelectEdge={(id) => {
                  setSelectedEdgeId(id)
                  setNodePopoverOpen(false)
                  if (id) setSelectedNodeId(null)
                }}
                onMoveNode={(id, x, y) => {
                  setDraftNodes((prev) => prev.map((node) => (node.id === id ? { ...node, x, y } : node)))
                  setDirty(true)
                }}
                onConnectNode={handleConnect}
                renderNodeOverlay={(node, rect) => {
                  if (!selectedNode || selectedNode.id !== node.id) return null
                  const barLeft = clamp(rect.left + rect.width / 2 - 140, 12, Math.max(12, rect.canvasWidth - 320))
                  const barTop = clamp(rect.top - 44, 10, Math.max(10, rect.canvasHeight - 64))
                  const hasJump = Boolean(selectedNode.targetFlowId || selectedNode.epicId || selectedNode.issueId)

                  return (
                    <ProjectPane
                      style={{ left: barLeft, top: barTop }}
                      className="absolute z-30 flex flex-wrap items-center gap-1 rounded-md border border-border bg-card p-1 shadow-md"
                      onPointerDown={(event) => event.stopPropagation()}
                      data-testid="flow-node-floating-bar"
                    >
                      <Popover open={nodePopoverOpen} onOpenChange={setNodePopoverOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 cursor-pointer gap-1 px-2 text-xs"
                            data-testid="flow-node-edit-button"
                          >
                            <Pencil className="size-3" />
                            <ProjectText className="text-xs">{t('projects.editAction')}</ProjectText>
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent
                          align="start"
                          side="bottom"
                          sideOffset={6}
                          collisionPadding={16}
                          onOpenAutoFocus={(event) => event.preventDefault()}
                          className="w-80 p-3.5"
                          data-testid="product-flow-inspector"
                        >
                          <ProjectStack className="gap-2.5">
                            <ProjectRow className="grid grid-cols-2 gap-2">
                              <Field>
                                <FieldLabel className="text-xs">{t('projects.flow.nodeKindLabel')}</FieldLabel>
                                <Select
                                  value={selectedNode.kind}
                                  disabled={!canEditFlow}
                                  onValueChange={(value) => updateNodeById(selectedNode.id, { kind: value as ProductFlowNodeKind })}
                                >
                                  <SelectTrigger className="h-8 text-xs" data-testid="flow-node-kind-select">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {PRODUCT_FLOW_NODE_KINDS.map((kind) => (
                                      <SelectItem key={kind} value={kind}>
                                        {t(`projects.flow.nodeKind.${kind}`)}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </Field>
                              <Field>
                                <FieldLabel className="text-xs">{t('projects.flow.nodeLabelField')}</FieldLabel>
                                <Input
                                  value={selectedNode.label}
                                  disabled={!canEditFlow}
                                  onChange={(event) => updateNodeById(selectedNode.id, { label: event.target.value })}
                                  className="h-8 text-xs"
                                  data-testid="flow-node-label-input"
                                />
                              </Field>
                            </ProjectRow>

                            <Field>
                              <FieldLabel className="text-xs">{t('projects.descriptionLabel')}</FieldLabel>
                              <Textarea
                                rows={2}
                                value={selectedNode.description}
                                disabled={!canEditFlow}
                                onChange={(event) => updateNodeById(selectedNode.id, { description: event.target.value })}
                                className="text-xs"
                              />
                            </Field>

                            {selectedNode.kind === 'subflow' && (
                              <Field>
                                <FieldLabel className="text-xs">{t('projects.flow.targetFlowLabel')}</FieldLabel>
                                <Select
                                  value={selectedNode.targetFlowId ?? NONE_VALUE}
                                  disabled={!canEditFlow}
                                  onValueChange={(value) =>
                                    updateNodeById(selectedNode.id, { targetFlowId: value === NONE_VALUE ? null : value })
                                  }
                                >
                                  <SelectTrigger className="h-8 text-xs" data-testid="flow-node-target-flow-select">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value={NONE_VALUE}>{t('projects.flow.noneLinked')}</SelectItem>
                                    {otherFlows.map((item) => (
                                      <SelectItem key={item.id} value={item.id}>
                                        {item.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </Field>
                            )}

                            <Separator />

                            <ProjectRow className="grid grid-cols-2 gap-2">
                              <Field>
                                <FieldLabel className="text-xs">{t('projects.epicLabel')}</FieldLabel>
                                <Select
                                  value={selectedNode.epicId ?? NONE_VALUE}
                                  disabled={!canEditFlow}
                                  onValueChange={(value) =>
                                    updateNodeById(selectedNode.id, { epicId: value === NONE_VALUE ? null : value })
                                  }
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value={NONE_VALUE}>{t('projects.noEpic')}</SelectItem>
                                    {vm.epicList.map((epic) => (
                                      <SelectItem key={epic.id} value={epic.id}>{`${epic.featureCode ?? epic.key}`}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </Field>
                              <Field>
                                <FieldLabel className="text-xs">{t('projects.flow.linkedIssueLabel')}</FieldLabel>
                                <Select
                                  value={selectedNode.issueId ?? NONE_VALUE}
                                  disabled={!canEditFlow}
                                  onValueChange={(value) =>
                                    updateNodeById(selectedNode.id, { issueId: value === NONE_VALUE ? null : value })
                                  }
                                >
                                  <SelectTrigger className="h-8 text-xs">
                                    <SelectValue />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value={NONE_VALUE}>{t('projects.flow.noneLinked')}</SelectItem>
                                    {allIssuesList.map((issue) => (
                                      <SelectItem key={issue.id} value={issue.id}>{`${issue.ticketCode ?? issue.key}`}</SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </Field>
                            </ProjectRow>

                            <Field>
                              <FieldLabel className="text-xs">{t('projects.flow.linkedApiLabel')}</FieldLabel>
                              <Select
                                value={selectedNode.requestId ?? NONE_VALUE}
                                disabled={!canEditFlow}
                                onValueChange={(value) =>
                                  updateNodeById(selectedNode.id, { requestId: value === NONE_VALUE ? null : value })
                                }
                              >
                                <SelectTrigger className="h-8 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value={NONE_VALUE}>{t('projects.flow.noneLinked')}</SelectItem>
                                  {requestOptions.map((req) => (
                                    <SelectItem key={req.id} value={req.id}>{`${req.method} · ${req.name}`}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </Field>
                          </ProjectStack>
                        </PopoverContent>
                      </Popover>

                      {hasJump && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 cursor-pointer gap-1 px-2 text-xs text-primary"
                          onClick={() => {
                            if (selectedNode.targetFlowId && flowSummaryById.has(selectedNode.targetFlowId)) {
                              vm.jumpToProductFlow(selectedNode.targetFlowId)
                            } else if (selectedNode.issueId && issueById.has(selectedNode.issueId)) {
                              vm.setSelectedIssueId(selectedNode.issueId)
                            } else if (selectedNode.epicId && epicById.has(selectedNode.epicId)) {
                              vm.openEpicWorkspace(selectedNode.epicId)
                            }
                          }}
                          data-testid="flow-node-open-jump"
                        >
                          <ExternalLink className="size-3" />
                          <ProjectText className="text-xs">
                            {selectedNode.targetFlowId ? t('projects.flow.openTargetFlow') : t('projects.flow.openEpicAction')}
                          </ProjectText>
                        </Button>
                      )}

                      {canEditFlow && (
                        <>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7 cursor-pointer"
                            title={t('projects.flow.connectAction')}
                            onClick={() => setConnectingFromId(selectedNode.id)}
                            data-testid="flow-node-connect-button"
                          >
                            <ArrowRightLeft className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7 cursor-pointer"
                            title={t('projects.flow.addBelow')}
                            onClick={() => handleAddNode('screen', { sourceId: selectedNode.id, dir: 'below' })}
                            data-testid="flow-node-add-below"
                          >
                            <ArrowDown className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7 cursor-pointer"
                            title={t('projects.flow.addRight')}
                            onClick={() => handleAddNode('screen', { sourceId: selectedNode.id, dir: 'right' })}
                            data-testid="flow-node-add-right"
                          >
                            <ArrowRight className="size-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            className="size-7 cursor-pointer text-destructive"
                            onClick={() => deleteNodeById(selectedNode.id)}
                            data-testid="flow-node-delete-button"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </>
                      )}
                    </ProjectPane>
                  )
                }}
                renderEdgeOverlay={(edge, point) => {
                  if (!selectedEdge || selectedEdge.id !== edge.id) return null
                  const left = clamp(point.x - 120, 12, Math.max(12, point.canvasWidth - 260))
                  const top = clamp(point.y - 24, 12, Math.max(12, point.canvasHeight - 60))
                  return (
                    <ProjectPane
                      style={{ left, top }}
                      className="absolute z-30 flex items-center gap-1.5 rounded-md border border-border bg-card p-1.5 shadow-md"
                      onPointerDown={(event) => event.stopPropagation()}
                      data-testid="flow-edge-floating-bar"
                    >
                      <Input
                        autoFocus
                        value={selectedEdge.label}
                        disabled={!canEditFlow}
                        placeholder={t('projects.flow.edgeLabelPlaceholder')}
                        onChange={(event) => {
                          const value = event.target.value
                          setDraftEdges((prev) => prev.map((item) => (item.id === selectedEdge.id ? { ...item, label: value } : item)))
                          setDirty(true)
                        }}
                        className="h-7 w-44 text-xs"
                        data-testid="flow-edge-label-input"
                      />
                      {canEditFlow && (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          className="size-7 cursor-pointer text-destructive"
                          onClick={() => {
                            setDraftEdges((prev) => prev.filter((item) => item.id !== selectedEdge.id))
                            setSelectedEdgeId(null)
                            setDirty(true)
                          }}
                          data-testid="flow-edge-delete-button"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      )}
                    </ProjectPane>
                  )
                }}
                bottomDock={
                  canEditFlow ? (
                    <ProjectRow className="flex-wrap gap-1 rounded-lg border border-border bg-card p-1 shadow-md">
                      {PRODUCT_FLOW_NODE_KINDS.map((kind) => (
                        <Button
                          key={kind}
                          variant="ghost"
                          size="sm"
                          className="h-7 cursor-pointer gap-1 px-2 text-xs"
                          onClick={() => handleAddNode(kind)}
                          data-testid={`product-flow-add-${kind}`}
                        >
                          <Plus className="size-3 text-muted-foreground" />
                          <ProjectText className="text-xs">{t(`projects.flow.nodeKind.${kind}`)}</ProjectText>
                        </Button>
                      ))}
                    </ProjectRow>
                  ) : null
                }
              />
            )
          ) : null}
        </ProjectStack>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent data-testid="product-flow-create-dialog">
          <DialogHeader>
            <DialogTitle>{t('projects.flow.createTitle')}</DialogTitle>
            <DialogDescription>{t('projects.flow.createDescription')}</DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-3">
            <Field>
              <FieldLabel>{t('projects.flow.diagramKindLabel')}</FieldLabel>
              <ProjectRow className="grid grid-cols-2 items-stretch gap-2">
                {(['flowchart', 'sequence'] as const).map((kind) => {
                  const active = newDiagramKind === kind
                  return (
                    <Card
                      key={kind}
                      role="button"
                      tabIndex={0}
                      className={`min-w-0 cursor-pointer gap-1 rounded-md p-3 shadow-none transition-colors ${
                        active ? 'border-primary bg-selected text-selected-foreground' : 'border-border bg-background hover:bg-accent/50'
                      }`}
                      onClick={() => setNewDiagramKind(kind)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          setNewDiagramKind(kind)
                        }
                      }}
                      data-testid={`product-flow-kind-${kind}`}
                    >
                      <ProjectRow className="gap-1.5">
                        <GitBranch className="size-3.5 shrink-0" />
                        <ProjectText className="text-xs font-medium">{t(`projects.flow.diagramKind.${kind}`)}</ProjectText>
                      </ProjectRow>
                      <ProjectText className="text-xs leading-snug text-muted-foreground">
                        {t(`projects.flow.diagramKindHint.${kind}`)}
                      </ProjectText>
                    </Card>
                  )
                })}
              </ProjectRow>
            </Field>
            <Field>
              <FieldLabel>{t('projects.flow.nameLabel')}</FieldLabel>
              <Input
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder={t('projects.flow.namePlaceholder')}
                data-testid="product-flow-create-name"
              />
            </Field>
            <Field>
              <FieldLabel>{t('projects.descriptionLabel')}</FieldLabel>
              <Textarea
                rows={2}
                value={newDescription}
                onChange={(event) => setNewDescription(event.target.value)}
                placeholder={t('projects.descriptionPlaceholder')}
              />
            </Field>
            {vm.createProductFlow.error && <FieldError>{vm.createProductFlow.error.message}</FieldError>}
          </FieldGroup>
          <DialogFooter className="flex-wrap gap-2">
            <Button variant="outline" className="cursor-pointer" onClick={() => setCreateOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="outline"
              className="cursor-pointer"
              disabled={!newName.trim() || vm.createProductFlow.isPending}
              onClick={() => handleCreateFlow(false)}
              data-testid="product-flow-create-blank"
            >
              {t('projects.flow.createBlank')}
            </Button>
            <Button
              className="cursor-pointer"
              disabled={!newName.trim() || vm.createProductFlow.isPending}
              onClick={() => handleCreateFlow(true)}
              data-testid="product-flow-create-starter"
            >
              {vm.createProductFlow.isPending ? t('common.saving') : t('projects.flow.createWithStarter')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editDetailsOpen} onOpenChange={setEditDetailsOpen}>
        <DialogContent data-testid="product-flow-details-dialog">
          <DialogHeader>
            <DialogTitle>{t('projects.flow.detailsTitle')}</DialogTitle>
            <DialogDescription>{t('projects.flow.editDetailsHint')}</DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-3">
            <Field>
              <FieldLabel>{t('projects.flow.nameLabel')}</FieldLabel>
              <Input
                value={draftName}
                onChange={(event) => {
                  setDraftName(event.target.value)
                  setDirty(true)
                }}
                data-testid="flow-name-input"
              />
            </Field>
            <Field>
              <FieldLabel>{t('projects.descriptionLabel')}</FieldLabel>
              <Textarea
                rows={3}
                value={draftDescription}
                onChange={(event) => {
                  setDraftDescription(event.target.value)
                  setDirty(true)
                }}
              />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <Button className="cursor-pointer" onClick={() => setEditDetailsOpen(false)}>
              {t('common.done')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent data-testid="product-flow-delete-dialog">
          <DialogHeader>
            <DialogTitle>{t('projects.flow.deleteTitle')}</DialogTitle>
            <DialogDescription>{t('projects.flow.deleteDescription')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" className="cursor-pointer" onClick={() => setDeleteOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="destructive"
              className="cursor-pointer"
              disabled={!serverFlow || vm.deleteProductFlow.isPending}
              onClick={() => {
                if (!serverFlow) return
                vm.deleteProductFlow.mutate(serverFlow.id, { onSuccess: () => setDeleteOpen(false) })
              }}
              data-testid="product-flow-confirm-delete"
            >
              {vm.deleteProductFlow.isPending ? t('common.saving') : t('common.remove')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
