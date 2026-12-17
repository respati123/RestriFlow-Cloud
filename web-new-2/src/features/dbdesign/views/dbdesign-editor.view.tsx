import { cn } from 'cn'
import { GitBranch, LayoutGrid, Pencil, Plus, Redo2, Trash2, Undo2, X } from 'lucide-react'
import { type KeyboardEvent, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { CodeBlock } from '@/components/ui/code-block'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { EntityCard, type EntityCardRow } from '@/components/ui/entity-card'
import { FieldDescription, FieldTitle } from '@/components/ui/field'
import { type CanvasNode, NodeCanvas } from '@/components/ui/node-canvas'
import { ProjectRow, ProjectStack } from '@/components/ui/project-layout'
import { Skeleton } from '@/components/ui/skeleton'
import { ApiError } from '@/lib/api'
import { DatabaseDialog } from '../components/database-dialog'
import { DbdesignPill } from '../components/dbdesign-pill'
import { RelatedTablesPanel } from '../components/related-tables-panel'
import { TableInspector } from '../components/table-inspector'
import { linksOf } from '../dbdesign.docs'
import { diffOperations, EMPTY_HISTORY, type History, recordHistory, redoHistory, undoHistory } from '../dbdesign.history'
import { DRAG_SEARCH_STEPS, junctionTableIds, routeRelations } from '../dbdesign.layout'
import {
  activeDatabases,
  type Database,
  DIALECT_LABELS,
  type Diagram,
  databaseNameProblem,
  type LayoutRoute,
  newId,
  newTable,
  type Operation,
  type Point,
  TABLE_WIDTH,
  type Table,
  tableHeight,
} from '../dbdesign.model'
import {
  useApplyDbdesignOperation,
  useArrangeDbdesign,
  useDbdesignProject,
  useDbdesignSql,
  useTrashWorkspaceDbdesign,
} from '../dbdesign.queries'

type TableNode = CanvasNode & { table: Table }

// The inspector floats beside the selected table. It scrolls inside this height.
const INSPECTOR = { width: 320, height: 440 }

const RELATED = { width: 464, height: 240 }

type DatabaseDialogState = { mode: 'add' } | { mode: 'edit'; database: Database } | null

// The editor for the workspace DBDesign. The canvas shows one database at a time and fills the page, with the DBDesign name,
// its databases, and the table list floating in the top-left corner, the save state and actions in the top-right, and the
// inspector beside the selected table.
export function DbdesignEditor({ workspaceId, canManage }: { workspaceId: string; canManage: boolean }) {
  const { t } = useTranslation()
  const project = useDbdesignProject(workspaceId, true)
  const apply = useApplyDbdesignOperation(workspaceId)
  // Routes are reused from one render to the next: a drag routes only the lines it touches, with a capped search, and the drop routes the rest in full.
  const routeCache = useRef<LayoutRoute[]>([])
  // The server's lines go straight into the route cache, so the new layout is drawn without searching for them again.
  const arrange = useArrangeDbdesign(workspaceId, (routes) => {
    routeCache.current = routes
  })
  const writing = apply.isPending || arrange.isPending
  // The save state follows whichever write was sent last.
  const lastWrite = arrange.submittedAt > apply.submittedAt ? arrange : apply
  const trash = useTrashWorkspaceDbdesign(workspaceId)
  const [databaseId, setDatabaseId] = useState<string | null>(null)
  const [databaseDialog, setDatabaseDialog] = useState<DatabaseDialogState>(null)
  const [pendingDatabaseDelete, setPendingDatabaseDelete] = useState<Database | null>(null)
  const [trashOpen, setTrashOpen] = useState(false)
  const [tablesOpen, setTablesOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  // The table whose inspector popover is open. Selecting a table does not open it; only its edit button does.
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Table | null>(null)
  const [sqlOpen, setSqlOpen] = useState(false)
  const [history, setHistory] = useState<History>(EMPTY_HISTORY)
  // Where tables are being dragged, or were just dropped, before the server confirms the move. Lines and cards follow these.
  const [dragged, setDragged] = useState<Record<string, Point>>({})
  // Bumped to frame the whole diagram again, such as after an automatic layout.
  const [fitKey, setFitKey] = useState(0)
  // Bumped to move the view to a table: picked from the search or from the related tables panel.
  const [reveal, setReveal] = useState<{ id: string; seq: number } | null>(null)
  // Lines are drawn for the selected table only, unless every relation is switched on.
  const [showAllRelations, setShowAllRelations] = useState(false)

  const allDatabases = project.data?.diagram_json.databases ?? []
  const databases = project.data ? activeDatabases(project.data.diagram_json) : []
  const trashedDatabases = allDatabases.filter((database) => database.deletedAt)
  // The chosen database, or the first one when nothing is chosen yet or the chosen one went to the trash.
  const diagram: Database | null = databases.find((database) => database.id === databaseId) ?? databases[0] ?? null
  const sql = useDbdesignSql(workspaceId, diagram?.id ?? null, sqlOpen)
  const shown = useMemo(() => (diagram ? withPositions(diagram, dragged) : null), [diagram, dragged])
  const selected = diagram?.tables.find((table) => table.id === selectedId) ?? null
  const selectedRelations = useMemo(
    () =>
      shown && selectedId
        ? shown.relations.filter((relation) => relation.sourceTableId === selectedId || relation.targetTableId === selectedId)
        : [],
    [shown, selectedId],
  )
  // The selected table and the tables it is related to stay bright; the rest of the diagram is faded.
  const focusIds = useMemo(
    () =>
      selectedId
        ? new Set([selectedId, ...selectedRelations.flatMap((relation) => [relation.sourceTableId, relation.targetTableId])])
        : null,
    [selectedId, selectedRelations],
  )
  const routes = useMemo(() => {
    if (!shown) return []
    const visible = showAllRelations ? undefined : new Set(selectedRelations.map((relation) => relation.id))
    const next = routeRelations(shown, routeCache.current, Object.keys(dragged).length > 0 ? DRAG_SEARCH_STEPS : undefined, visible)
    // Lines that are hidden keep their last route; it is checked again before it is reused.
    routeCache.current = visible ? [...next, ...routeCache.current.filter((route) => !visible.has(route.id))] : next
    return next
  }, [shown, dragged, showAllRelations, selectedRelations])
  const junctions = useMemo(() => (diagram ? junctionTableIds(diagram) : new Set<string>()), [diagram])
  // Viewers read the diagram; every change is refused on the server, so the editor never offers one.
  const readOnly = project.data?.role === 'viewer'

  // Every change is saved as it is made, and the diagram before it goes on the undo stack. `onSettled` runs when the server has answered.
  function send(operation: Operation, onSettled?: () => void) {
    if (readOnly) return
    if (diagram) setHistory((current) => recordHistory(current, diagram))
    // A new table goes to the database on screen, so the server never has to guess.
    const placed = operation.type === 'table.upsert' && diagram ? { ...operation, databaseId: diagram.id } : operation
    apply.mutate(placed, onSettled ? { onSettled } : undefined)
  }

  // History and drags belong to one database, so they start over when another database is shown.
  function showDatabase(id: string | null) {
    setDatabaseId(id)
    setSelectedId(null)
    setHistory(EMPTY_HISTORY)
    setDragged({})
  }

  function focusTable(id: string) {
    setSelectedId(id)
    setEditingId(null)
    setReveal((current) => ({ id, seq: (current?.seq ?? 0) + 1 }))
  }

  function saveDatabase(name: string, dialect: Database['dialect']) {
    if (!databaseDialog || readOnly) return
    const database =
      databaseDialog.mode === 'edit'
        ? { id: databaseDialog.database.id, name, dialect, position: databaseDialog.database.position }
        : { id: newId(), name, dialect, position: Math.max(-1, ...allDatabases.map((item) => item.position)) + 1 }
    apply.mutate(
      { type: 'database.upsert', database },
      {
        onSuccess: () => {
          setDatabaseDialog(null)
          if (databaseDialog.mode === 'add') showDatabase(database.id)
        },
      },
    )
  }

  function confirmDatabaseDelete() {
    if (!pendingDatabaseDelete || readOnly) return
    apply.mutate({ type: 'database.remove', id: pendingDatabaseDelete.id })
    if (diagram?.id === pendingDatabaseDelete.id) showDatabase(null)
    setPendingDatabaseDelete(null)
  }

  // The server arranges the tables by their foreign keys and saves them as one change, which undo can take back.
  function autoArrange() {
    if (readOnly || !diagram || writing) return
    const before = diagram
    arrange.mutate(before.id, {
      onSuccess: () => {
        setHistory((current) => recordHistory(current, before))
        setFitKey((key) => key + 1)
      },
    })
  }

  // Undo and redo send the operations that bring back the earlier diagram. They are not recorded, so they never undo themselves.
  async function step(direction: 'undo' | 'redo') {
    if (!diagram || writing) return
    const result = direction === 'undo' ? undoHistory(history, diagram) : redoHistory(history, diagram)
    if (!result) return
    setHistory(result.history)
    for (const operation of diffOperations(diagram, result.target, diagram.id)) {
      try {
        await apply.mutateAsync(operation)
      } catch {
        return
      }
    }
  }

  // Ctrl+Z and Ctrl+Shift+Z work anywhere in the editor, and "/" opens the table search, except inside a text field or an
  // open list, which keep their own keys.
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('input, textarea, select, [contenteditable="true"], [role="listbox"], [role="combobox"]'))
      return
    if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault()
      setTablesOpen(true)
      return
    }
    if (!(event.ctrlKey || event.metaKey)) return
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
    setEditingId(table.id)
  }

  function confirmDelete() {
    if (!pendingDelete) return
    send({ type: 'table.remove', id: pendingDelete.id })
    if (selectedId === pendingDelete.id) setSelectedId(null)
    setPendingDelete(null)
  }

  const saveState = readOnly
    ? t('dbdesign.editor.readOnly')
    : writing
      ? t('dbdesign.editor.saving')
      : lastWrite.error
        ? t('dbdesign.editor.saveFailed')
        : t('dbdesign.editor.saved')
  const conflict = lastWrite.error instanceof ApiError && lastWrite.error.status === 409

  return (
    // tabIndex lets a click inside the editor focus it, so its key handler gets the shortcuts.
    <ProjectStack className="h-[calc(100svh-6.25rem)] min-h-[32rem] gap-3 outline-none" tabIndex={-1} onKeyDown={onKeyDown}>
      {project.error && (
        <Alert variant="destructive">
          <AlertTitle>{t('dbdesign.editor.loadFailed')}</AlertTitle>
          <AlertDescription>{project.error.message}</AlertDescription>
        </Alert>
      )}
      {lastWrite.error && (
        <Alert variant="destructive">
          <AlertTitle>{conflict ? t('dbdesign.editor.conflict') : t('dbdesign.editor.saveFailed')}</AlertTitle>
          <AlertDescription className="whitespace-pre-line">{lastWrite.error.message}</AlertDescription>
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
          focusIds={focusIds}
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
          reveal={reveal}
          topLeft={
            project.data && (
              <DbdesignPill
                name={project.data.name}
                databases={databases}
                trashed={trashedDatabases}
                current={diagram}
                selectedTableId={selectedId}
                pending={writing}
                tablesOpen={tablesOpen}
                onTablesOpenChange={setTablesOpen}
                onSelectDatabase={showDatabase}
                onSelectTable={(id) => {
                  setTablesOpen(false)
                  focusTable(id)
                }}
                onAdd={() => setDatabaseDialog({ mode: 'add' })}
                onEdit={(database) => setDatabaseDialog({ mode: 'edit', database })}
                onDelete={setPendingDatabaseDelete}
                onRestore={(id) => apply.mutate({ type: 'database.restore', id })}
                readOnly={readOnly}
              />
            )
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
                disabled={!diagram || history.past.length === 0 || writing}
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
                disabled={!diagram || history.future.length === 0 || writing}
                aria-label={t('dbdesign.editor.redo')}
                title={t('dbdesign.editor.redo')}
                onClick={() => void step('redo')}
              >
                <Redo2 aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant={showAllRelations ? 'secondary' : 'outline'}
                size="sm"
                aria-pressed={showAllRelations}
                disabled={!diagram}
                onClick={() => setShowAllRelations((on) => !on)}
              >
                <GitBranch aria-hidden="true" />
                {t('dbdesign.editor.showAllRelations')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!diagram || writing || readOnly}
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
              {canManage && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8 hover:text-destructive"
                  aria-label={t('dbdesign.workspace.trash')}
                  title={t('dbdesign.workspace.trash')}
                  onClick={() => setTrashOpen(true)}
                >
                  <Trash2 aria-hidden="true" />
                </Button>
              )}
            </ProjectRow>
          }
          anchor={
            selected && editingId === selected.id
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
                          onClick={() => setEditingId(null)}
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
                        pending={writing}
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
              : selected
                ? {
                    nodeId: selected.id,
                    width: RELATED.width,
                    height: RELATED.height,
                    content: <RelatedTablesPanel name={selected.name} {...linksOf(diagram, selected.id)} onOpen={focusTable} />,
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
                  onEdit={() => {
                    setSelectedId(node.table.id)
                    setEditingId(node.table.id)
                  }}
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

      <DatabaseDialog
        open={databaseDialog !== null}
        onOpenChange={(open) => !open && setDatabaseDialog(null)}
        title={databaseDialog?.mode === 'edit' ? t('dbdesign.databases.editTitle') : t('dbdesign.databases.addTitle')}
        description={t('dbdesign.databases.description')}
        submitLabel={databaseDialog?.mode === 'edit' ? t('dbdesign.databases.save') : t('dbdesign.databases.add')}
        nameLabel={t('dbdesign.databases.name')}
        initial={
          databaseDialog?.mode === 'edit'
            ? { name: databaseDialog.database.name, dialect: databaseDialog.database.dialect }
            : { name: '', dialect: diagram?.dialect ?? 'postgresql' }
        }
        dialectLocked={databaseDialog?.mode === 'edit' && databaseDialog.database.tables.length > 0}
        nameProblem={(name) => {
          const problem = databaseNameProblem(name, allDatabases, databaseDialog?.mode === 'edit' ? databaseDialog.database.id : undefined)
          return problem ? t(`dbdesign.databases.problem.${problem}`) : null
        }}
        pending={writing}
        error={databaseDialog ? apply.error : null}
        onSubmit={saveDatabase}
      />

      <Dialog open={pendingDatabaseDelete !== null} onOpenChange={(open) => !open && setPendingDatabaseDelete(null)}>
        <DialogContent data-testid="dbdesign-database-delete-dialog" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('dbdesign.databases.deleteTitle', { name: pendingDatabaseDelete?.name ?? '' })}</DialogTitle>
            <DialogDescription>{t('dbdesign.databases.deleteDescription')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPendingDatabaseDelete(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="button" variant="destructive" onClick={confirmDatabaseDelete}>
              {t('dbdesign.databases.deleteConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={trashOpen} onOpenChange={setTrashOpen}>
        <DialogContent data-testid="dbdesign-trash-dialog" className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('dbdesign.workspace.trashTitle', { name: project.data?.name ?? '' })}</DialogTitle>
            <DialogDescription>{t('dbdesign.workspace.trashDescription')}</DialogDescription>
          </DialogHeader>
          {trash.error && (
            <Alert variant="destructive">
              <AlertDescription>{trash.error.message}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setTrashOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="button" variant="destructive" disabled={trash.isPending} onClick={() => trash.mutate(false)}>
              {t('dbdesign.workspace.trashConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={sqlOpen} onOpenChange={setSqlOpen}>
        <DialogContent data-testid="dbdesign-sql-dialog" className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t('dbdesign.editor.sqlTitle')}</DialogTitle>
            <DialogDescription>
              {t('dbdesign.editor.sqlDescription', { name: diagram?.name ?? '', dialect: diagram ? DIALECT_LABELS[diagram.dialect] : '' })}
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
