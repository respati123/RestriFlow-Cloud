import { cn } from 'cn'
import { ArrowLeft, LayoutGrid, Pencil, Plus, Redo2, Trash2, Undo2, X } from 'lucide-react'
import { type KeyboardEvent, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { CodeBlock } from '@/components/ui/code-block'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EntityCard, type EntityCardRow } from '@/components/ui/entity-card'
import { FieldDescription, FieldTitle } from '@/components/ui/field'
import { type CanvasNode, NodeCanvas } from '@/components/ui/node-canvas'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError } from '@/lib/api'
import { TableInspector } from '../components/table-inspector'
import { autoLayout } from '../dbdesign.arrange'
import { diffOperations, EMPTY_HISTORY, type History, recordHistory, redoHistory, undoHistory } from '../dbdesign.history'
import { junctionTableIds, routeRelations } from '../dbdesign.layout'
import { DIALECT_LABELS, type Diagram, newTable, type Operation, type Point, TABLE_WIDTH, type Table, tableHeight } from '../dbdesign.model'
import { useApplyDbdesignOperation, useDbdesignProject, useDbdesignSql } from '../dbdesign.queries'

type TableNode = CanvasNode & { table: Table }

// The inspector floats beside the selected table. It scrolls inside this height.
const INSPECTOR = { width: 320, height: 440 }

// The editor for one diagram. The canvas fills the page, with the diagram name and table list floating in the top-left corner,
// the save state and actions in the top-right, and the inspector beside the selected table.
export function DbdesignEditor({ projectId, onBack }: { projectId: string; onBack: () => void }) {
  const { t } = useTranslation()
  const project = useDbdesignProject(projectId)
  const apply = useApplyDbdesignOperation(projectId)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Table | null>(null)
  const [sqlOpen, setSqlOpen] = useState(false)
  const sql = useDbdesignSql(projectId, sqlOpen)
  const [history, setHistory] = useState<History>(EMPTY_HISTORY)
  // Where tables are being dragged, or were just dropped, before the server confirms the move. Lines and cards follow these.
  const [dragged, setDragged] = useState<Record<string, Point>>({})
  // Bumped to frame the whole diagram again, such as after an automatic layout.
  const [fitKey, setFitKey] = useState(0)

  const diagram: Diagram | null = project.data?.diagram_json ?? null
  const shown = useMemo(() => (diagram ? withPositions(diagram, dragged) : null), [diagram, dragged])
  const selected = diagram?.tables.find((table) => table.id === selectedId) ?? null
  const routes = useMemo(() => (shown ? routeRelations(shown) : []), [shown])
  const junctions = useMemo(() => (diagram ? junctionTableIds(diagram) : new Set<string>()), [diagram])
  // Viewers read the diagram; every change is refused on the server, so the editor never offers one.
  const readOnly = project.data?.role === 'viewer'

  // Every change is saved as it is made, and the diagram before it goes on the undo stack. `onSettled` runs when the server has answered.
  function send(operation: Operation, onSettled?: () => void) {
    if (readOnly) return
    if (diagram) setHistory((current) => recordHistory(current, diagram))
    apply.mutate(operation, onSettled ? { onSettled } : undefined)
  }

  // Arranges the tables by their foreign keys, as one undoable change.
  async function autoArrange() {
    if (readOnly || !diagram || apply.isPending) return
    const positions = autoLayout(diagram)
    const moves = diagram.tables.flatMap((table) => {
      const position = positions.get(table.id)
      return position && (position.x !== table.position.x || position.y !== table.position.y) ? [{ id: table.id, position }] : []
    })
    if (moves.length === 0) return
    setHistory((current) => recordHistory(current, diagram))
    setDragged(Object.fromEntries(moves.map((move) => [move.id, move.position])))
    setFitKey((key) => key + 1)
    for (const move of moves) {
      try {
        await apply.mutateAsync(
          { type: 'table.move', id: move.id, position: move.position },
          { onSettled: () => setDragged((current) => without(current, move.id)) },
        )
      } catch {
        setDragged({})
        return
      }
    }
  }

  // Undo and redo send the operations that bring back the earlier diagram. They are not recorded, so they never undo themselves.
  async function step(direction: 'undo' | 'redo') {
    if (!diagram || apply.isPending) return
    const result = direction === 'undo' ? undoHistory(history, diagram) : redoHistory(history, diagram)
    if (!result) return
    setHistory(result.history)
    for (const operation of diffOperations(diagram, result.target)) {
      try {
        await apply.mutateAsync(operation)
      } catch {
        return
      }
    }
  }

  // Ctrl+Z and Ctrl+Shift+Z work anywhere in the editor, except inside a text field or an open list, which keep their own keys.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!(event.ctrlKey || event.metaKey)) return
    if ((event.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], [role="listbox"], [role="combobox"]'))
      return
    const key = event.key.toLowerCase()
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault()
      void step('undo')
    } else if ((key === 'z' && event.shiftKey) || key === 'y') {
      event.preventDefault()
      void step('redo')
    }
  }

  function addTable() {
    if (!diagram) return
    let index = diagram.tables.length + 1
    while (diagram.tables.some((table) => table.name === `table_${index}`)) index += 1
    const table = newTable(diagram.dialect, `table_${index}`, diagram.tables)
    send({ type: 'table.upsert', table })
    setSelectedId(table.id)
  }

  function confirmDelete() {
    if (!pendingDelete) return
    send({ type: 'table.remove', id: pendingDelete.id })
    if (selectedId === pendingDelete.id) setSelectedId(null)
    setPendingDelete(null)
  }

  const saveState = readOnly
    ? t('dbdesign.editor.readOnly')
    : apply.isPending
      ? t('dbdesign.editor.saving')
      : apply.error
        ? t('dbdesign.editor.saveFailed')
        : t('dbdesign.editor.saved')
  const conflict = apply.error instanceof ApiError && apply.error.status === 409

  return (
    // tabIndex lets a click inside the editor focus it, so its key handler gets the shortcuts.
    <ProjectStack className="h-[calc(100svh-3.5rem)] min-h-[32rem] gap-3 outline-none" tabIndex={-1} onKeyDown={onKeyDown}>
      {project.error && (
        <Alert variant="destructive">
          <AlertTitle>{t('dbdesign.editor.loadFailed')}</AlertTitle>
          <AlertDescription>{project.error.message}</AlertDescription>
        </Alert>
      )}
      {apply.error && (
        <Alert variant="destructive">
          <AlertTitle>{conflict ? t('dbdesign.editor.conflict') : t('dbdesign.editor.saveFailed')}</AlertTitle>
          <AlertDescription className="whitespace-pre-line">{apply.error.message}</AlertDescription>
        </Alert>
      )}
      {project.isPending && <Skeleton className="flex-1" />}

      {diagram && shown && (
        <NodeCanvas<TableNode>
          label={t('dbdesign.editor.canvas')}
          testId="dbdesign-canvas"
          className="min-h-0 flex-1"
          nodes={shown.tables.map((table) => ({
            id: table.id,
            x: table.position.x,
            y: table.position.y,
            width: TABLE_WIDTH,
            height: tableHeight(table),
            table,
          }))}
          edges={routes.map((route) => {
            const relation = shown.relations.find((item) => item.id === route.id)
            return {
              id: route.id,
              d: route.d,
              markers: route.markers,
              selected: relation?.sourceTableId === selectedId || relation?.targetTableId === selectedId,
            }
          })}
          selectedId={selectedId}
          onSelectNode={setSelectedId}
          onDragNode={(id, x, y) => {
            if (!readOnly) setDragged((current) => ({ ...current, [id]: { x, y } }))
          }}
          onMoveNode={(id, x, y) => {
            const table = diagram.tables.find((item) => item.id === id)
            if (!table || readOnly) return
            if (table.position.x === x && table.position.y === y) {
              setDragged((current) => without(current, id))
              return
            }
            // The drag position stays until the server has the move, so the table does not jump back in between.
            send({ type: 'table.move', id, position: { x, y } }, () => setDragged((current) => without(current, id)))
          }}
          fitKey={fitKey}
          topLeft={
            <ProjectStack className="w-56 gap-2">
              <ProjectRow className="items-center gap-1 rounded-lg border border-border bg-card/95 p-1 shadow-sm">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 shrink-0"
                  aria-label={t('dbdesign.editor.back')}
                  title={t('dbdesign.editor.back')}
                  onClick={onBack}
                >
                  <ArrowLeft aria-hidden="true" />
                </Button>
                <FieldTitle role="heading" aria-level={2} className="min-w-0 flex-1 truncate text-sm font-medium">
                  {project.data?.name ?? t('dbdesign.editor.loading')}
                </FieldTitle>
                {diagram && (
                  <Badge variant="outline" className="shrink-0">
                    {DIALECT_LABELS[diagram.dialect]}
                  </Badge>
                )}
              </ProjectRow>
              {diagram && (
                <ProjectStack className="gap-1 rounded-lg border border-border bg-card/95 p-1.5 shadow-sm">
                  <ProjectRow className="items-center justify-between px-2 pt-1">
                    <ProjectText className="text-xs text-muted-foreground">{t('dbdesign.editor.tables')}</ProjectText>
                    <ProjectText className="font-mono text-xs text-muted-foreground">{diagram.tables.length}</ProjectText>
                  </ProjectRow>
                  {diagram.tables.length === 0 && (
                    <FieldDescription className="px-2 pb-1 text-xs/4">{t('dbdesign.editor.noTables')}</FieldDescription>
                  )}
                  <ScrollArea className="max-h-[50vh]">
                    <ProjectStack className="gap-0.5 pr-2">
                      {diagram.tables.map((table) => (
                        <Button
                          key={table.id}
                          type="button"
                          variant={table.id === selectedId ? 'secondary' : 'ghost'}
                          size="sm"
                          aria-pressed={table.id === selectedId}
                          className="h-7 justify-start font-mono text-xs"
                          onClick={() => setSelectedId(table.id)}
                        >
                          {table.name}
                        </Button>
                      ))}
                    </ProjectStack>
                  </ScrollArea>
                </ProjectStack>
              )}
            </ProjectStack>
          }
          topRight={
            <ProjectRow className="items-center gap-1 rounded-lg border border-border bg-card/95 p-1 shadow-sm">
              <FieldDescription role="status" className="px-2 text-xs/4">
                {diagram ? saveState : null}
              </FieldDescription>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                disabled={!diagram || history.past.length === 0 || apply.isPending}
                aria-label={t('dbdesign.editor.undo')}
                title={t('dbdesign.editor.undo')}
                onClick={() => void step('undo')}
              >
                <Undo2 aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-8"
                disabled={!diagram || history.future.length === 0 || apply.isPending}
                aria-label={t('dbdesign.editor.redo')}
                title={t('dbdesign.editor.redo')}
                onClick={() => void step('redo')}
              >
                <Redo2 aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!diagram || apply.isPending || readOnly}
                onClick={() => void autoArrange()}
              >
                <LayoutGrid aria-hidden="true" />
                {t('dbdesign.editor.autoLayout')}
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={!diagram || readOnly} onClick={addTable}>
                <Plus aria-hidden="true" />
                {t('dbdesign.editor.addTable')}
              </Button>
              <Button type="button" variant="outline" size="sm" disabled={!diagram} onClick={() => setSqlOpen(true)}>
                {t('dbdesign.editor.sql')}
              </Button>
            </ProjectRow>
          }
          anchor={
            selected
              ? {
                  nodeId: selected.id,
                  width: INSPECTOR.width,
                  height: INSPECTOR.height,
                  content: (
                    <ProjectStack className="gap-4 p-4">
                      <ProjectRow className="items-center justify-between gap-2">
                        <FieldTitle className="truncate font-mono text-sm">{selected.name}</FieldTitle>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t('dbdesign.editor.closeInspector')}
                          onClick={() => setSelectedId(null)}
                        >
                          <X aria-hidden="true" />
                        </Button>
                      </ProjectRow>
                      <TableInspector
                        key={selected.id}
                        table={selected}
                        tables={diagram.tables}
                        dialect={diagram.dialect}
                        relations={diagram.relations}
                        pending={apply.isPending}
                        readOnly={readOnly}
                        onSave={(table) => send({ type: 'table.upsert', table })}
                        onDelete={() => {
                          send({ type: 'table.remove', id: selected.id })
                          setSelectedId(null)
                        }}
                        onAddRelation={(relation) => send({ type: 'relation.upsert', relation })}
                        onRemoveRelation={(id) => send({ type: 'relation.remove', id })}
                      />
                    </ProjectStack>
                  ),
                }
              : undefined
          }
          renderNode={(node, selectedNode) => (
            <EntityCard
              testId={`dbdesign-table-${node.table.name}`}
              title={node.table.name}
              detail={junctions.has(node.table.id) ? t('dbdesign.editor.junction') : node.table.softDelete ? 'soft delete' : undefined}
              rows={rowsOf(node.table, diagram)}
              selected={selectedNode}
              emptyLabel={t('dbdesign.editor.noColumns')}
              headerAction={
                <TableActions
                  name={node.table.name}
                  selected={selectedNode}
                  onEdit={() => setSelectedId(node.table.id)}
                  onDelete={() => setPendingDelete(node.table)}
                  readOnly={readOnly}
                />
              }
              className="h-full"
            />
          )}
        />
      )}

      <Dialog open={pendingDelete !== null} onOpenChange={(open) => !open && setPendingDelete(null)}>
        <DialogContent data-testid="dbdesign-delete-dialog" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('dbdesign.editor.deleteTitle', { name: pendingDelete?.name ?? '' })}</DialogTitle>
            <DialogDescription>{t('dbdesign.editor.deleteDescription')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingDelete(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="button" variant="destructive" data-testid="dbdesign-delete-confirm" onClick={confirmDelete}>
              {t('dbdesign.editor.deleteConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={sqlOpen} onOpenChange={setSqlOpen}>
        <DialogContent data-testid="dbdesign-sql-dialog" className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('dbdesign.editor.sqlTitle')}</DialogTitle>
            <DialogDescription>
              {t('dbdesign.editor.sqlDescription', { dialect: diagram ? DIALECT_LABELS[diagram.dialect] : '' })}
            </DialogDescription>
          </DialogHeader>
          {sql.isPending && <Skeleton className="h-48 w-full" />}
          {sql.error && (
            <Alert variant="destructive">
              <AlertDescription>{sql.error.message}</AlertDescription>
            </Alert>
          )}
          {sql.data !== undefined && (
            <CodeBlock
              code={sql.data}
              copyLabel={t('dbdesign.editor.copy')}
              copiedLabel={t('dbdesign.editor.copied')}
              testId="dbdesign-sql"
            />
          )}
        </DialogContent>
      </Dialog>
    </ProjectStack>
  )
}

// Edit and delete for a table card. They are hidden until the card is hovered, focused, or selected. Focus reveals them
// too, so the keyboard reaches both actions.
function TableActions({
  name,
  selected,
  readOnly,
  onEdit,
  onDelete,
}: {
  name: string
  selected: boolean
  readOnly: boolean
  onEdit: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation()
  return (
    <ProjectRow
      className={cn(
        'shrink-0 gap-0.5 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100',
        selected ? 'opacity-100' : 'opacity-0',
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-6"
        aria-label={t('dbdesign.editor.editTable', { name })}
        title={t('dbdesign.editor.editTable', { name })}
        onClick={onEdit}
      >
        <Pencil aria-hidden="true" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-6 hover:text-destructive"
        aria-label={t('dbdesign.editor.deleteTable', { name })}
        title={t('dbdesign.editor.deleteTable', { name })}
        disabled={readOnly}
        onClick={onDelete}
      >
        <Trash2 aria-hidden="true" />
      </Button>
    </ProjectRow>
  )
}

// The diagram as it is shown: tables that are being dragged or arranged sit where their drag is, not where the server has them.
function withPositions(diagram: Diagram, positions: Record<string, Point>): Diagram {
  if (Object.keys(positions).length === 0) return diagram
  return {
    ...diagram,
    tables: diagram.tables.map((table) => (positions[table.id] ? { ...table, position: positions[table.id] } : table)),
  }
}

function without(positions: Record<string, Point>, id: string): Record<string, Point> {
  return Object.fromEntries(Object.entries(positions).filter(([key]) => key !== id))
}

// The rows of a table card: each column with its type and the keys it carries.
function rowsOf(table: Table, diagram: Diagram): EntityCardRow[] {
  const referenced = new Set(diagram.relations.map((relation) => relation.sourceColumnId))
  return table.columns.map((column) => {
    const badges: string[] = []
    if (column.primaryKey) badges.push('PK')
    if (column.unique) badges.push('UQ')
    if (referenced.has(column.id)) badges.push('FK')
    if (!column.nullable) badges.push('NN')
    return { id: column.id, name: column.name, detail: column.type, badges }
  })
}
