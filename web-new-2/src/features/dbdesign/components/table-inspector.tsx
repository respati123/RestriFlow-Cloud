import { cn } from 'cn'
import { ChevronDown, Plus, Trash2, X } from 'lucide-react'
import { type KeyboardEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { indexesFor, indexTarget } from '../dbdesign.docs'
import {
  COLUMN_TYPES,
  type Column,
  type Dialect,
  newColumn,
  ON_DELETE_OPTIONS,
  type OnDelete,
  type Relation,
  type Table,
  tableNameProblem,
} from '../dbdesign.model'

// Edits one table, and saves as you go: a text field saves when you leave it (or press Enter), and a choice saves at once.
// A name that is not valid stays in the field until it is fixed. Each column is a collapsible row, so a long table stays short.
export function TableInspector({
  table,
  tables,
  dialect,
  relations,
  pending,
  readOnly = false,
  onSave,
  onDelete,
  onAddRelation,
  onRemoveRelation,
}: {
  table: Table
  tables: Table[]
  dialect: Dialect
  relations: Relation[]
  pending: boolean
  readOnly?: boolean
  onSave: (table: Table) => void
  onDelete: () => void
  onAddRelation: (relation: Relation) => void
  onRemoveRelation: (id: string) => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(table.name)
  const [softDelete, setSoftDelete] = useState(table.softDelete)
  const [columns, setColumns] = useState<Column[]>(table.columns)
  const [synced, setSynced] = useState(table)
  const [openColumns, setOpenColumns] = useState<Set<string>>(() => new Set())
  const [confirming, setConfirming] = useState(false)
  const nameProblem = tableNameProblem(name, tables, table.name)

  // The table can change from outside this form, for example by an undo or another editor. Then the form shows the new table.
  if (JSON.stringify(synced) !== JSON.stringify(table)) {
    setSynced(table)
    setName(table.name)
    setSoftDelete(table.softDelete)
    setColumns(table.columns)
  }

  // Saves the table with the given changes. An invalid name, or no change at all, saves nothing.
  function save(changes: { name?: string; softDelete?: boolean; columns?: Column[] }) {
    if (readOnly) return
    const next = {
      name: (changes.name ?? name).trim(),
      softDelete: changes.softDelete ?? softDelete,
      columns: changes.columns ?? columns,
    }
    if (tableNameProblem(next.name, tables, table.name)) return
    if (next.name === table.name && next.softDelete === table.softDelete && JSON.stringify(next.columns) === JSON.stringify(table.columns))
      return
    const indexes = indexesFor(table, next.columns)
    onSave({ ...table, ...next, ...(indexes && { indexes }) })
  }

  // Changes a column in the form only; the field saves it on blur.
  function draftColumn(id: string, patch: Partial<Column>) {
    setColumns((current) => current.map((column) => (column.id === id ? { ...column, ...patch } : column)))
  }

  // Changes a column and saves it straight away, for choices such as a type or a checkbox.
  function changeColumn(id: string, patch: Partial<Column>) {
    const next = columns.map((column) => (column.id === id ? { ...column, ...patch } : column))
    setColumns(next)
    save({ columns: next })
  }

  function setOpen(id: string, open: boolean) {
    setOpenColumns((current) => {
      const next = new Set(current)
      if (open) next.add(id)
      else next.delete(id)
      return next
    })
  }

  function addColumn() {
    const column = newColumn(dialect)
    const next = [...columns, column]
    setColumns(next)
    setOpen(column.id, true)
    save({ columns: next })
  }

  function removeColumn(id: string) {
    const next = columns.filter((column) => column.id !== id)
    setColumns(next)
    save({ columns: next })
  }

  // Enter in a text field leaves it, which saves it.
  function leaveOnEnter(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') event.currentTarget.blur()
  }

  return (
    <FieldGroup className="gap-5">
      <Field>
        <FieldLabel htmlFor="dbdesign-table-name">{t('dbdesign.inspector.name')}</FieldLabel>
        <Input
          id="dbdesign-table-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={() => save({ name })}
          onKeyDown={leaveOnEnter}
          aria-invalid={nameProblem ? true : undefined}
          disabled={readOnly}
        />
        {nameProblem && (
          <FieldDescription className="text-destructive">{t(`dbdesign.inspector.nameProblem.${nameProblem}`)}</FieldDescription>
        )}
      </Field>

      <ProjectRow className="items-center gap-2">
        <Checkbox
          id="dbdesign-soft-delete"
          checked={softDelete}
          disabled={readOnly}
          onCheckedChange={(value) => {
            const next = value === true
            setSoftDelete(next)
            save({ softDelete: next })
          }}
        />
        <FieldLabel htmlFor="dbdesign-soft-delete" className="text-sm font-normal">
          {t('dbdesign.inspector.softDelete')}
        </FieldLabel>
      </ProjectRow>

      <FieldDescription className="text-xs/4">{t('dbdesign.inspector.autoSave')}</FieldDescription>

      <TableNotes table={table} />

      <FieldGroup className="gap-2">
        <ProjectRow className="items-center justify-between">
          <FieldTitle className="text-sm font-medium">{t('dbdesign.inspector.columns')}</FieldTitle>
          <Button type="button" variant="ghost" size="sm" onClick={addColumn} disabled={readOnly}>
            <Plus aria-hidden="true" />
            {t('dbdesign.inspector.addColumn')}
          </Button>
        </ProjectRow>
        <ProjectStack className="gap-2">
          {columns.map((column) => {
            const open = openColumns.has(column.id)
            const references = relations.filter((relation) => relation.sourceColumnId === column.id && relation.sourceTableId === table.id)
            const reference = references[0] ? targetOf(references[0], tables) : null
            return (
              <Collapsible key={column.id} open={open} onOpenChange={(value) => setOpen(column.id, value)}>
                <FieldGroup className="rounded-md border border-border">
                  <CollapsibleTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      className="h-auto w-full justify-start gap-2 rounded-b-none px-3 py-2 font-normal"
                    >
                      <ChevronDown
                        aria-hidden="true"
                        className={cn('size-4 shrink-0 transition-transform duration-150', open && 'rotate-180')}
                      />
                      <ProjectText className="min-w-0 truncate font-mono text-xs">{column.name}</ProjectText>
                      <ProjectText className="min-w-0 truncate font-mono text-xs text-muted-foreground">{column.type}</ProjectText>
                      <ProjectText className="ml-auto flex shrink-0 gap-1">
                        {column.primaryKey && <Badge variant="outline">PK</Badge>}
                        {references.length > 0 && <Badge variant="outline">FK</Badge>}
                        {column.unique && <Badge variant="outline">UQ</Badge>}
                        {!column.nullable && <Badge variant="outline">NN</Badge>}
                      </ProjectText>
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <FieldGroup className="gap-3 border-t border-border p-3">
                      <Field className="gap-1.5">
                        <FieldLabel htmlFor={`column-name-${column.id}`} className="text-xs font-normal">
                          {t('dbdesign.inspector.columnName')}
                        </FieldLabel>
                        <Input
                          id={`column-name-${column.id}`}
                          value={column.name}
                          disabled={readOnly}
                          onChange={(event) => draftColumn(column.id, { name: event.target.value })}
                          onBlur={() => save({ columns })}
                          onKeyDown={leaveOnEnter}
                          className="h-8 font-mono text-xs"
                        />
                      </Field>

                      {column.description && <FieldDescription className="text-xs/4">{column.description}</FieldDescription>}

                      <Field className="gap-1.5">
                        <FieldLabel className="text-xs font-normal">{t('dbdesign.inspector.type')}</FieldLabel>
                        <Select value={column.type} onValueChange={(value) => changeColumn(column.id, { type: value })} disabled={readOnly}>
                          <SelectTrigger aria-label={t('dbdesign.inspector.type')} className="h-8 w-full font-mono text-xs">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {/* A type an agent took from a migration is not in the list, and must still show. */}
                            {[...new Set([...COLUMN_TYPES[dialect], column.type])].map((type) => (
                              <SelectItem key={type} value={type} className="font-mono text-xs">
                                {type}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </Field>

                      <ProjectRow className="flex-wrap items-center gap-x-4 gap-y-2">
                        <FieldLabel className="text-xs font-normal">
                          <Checkbox
                            checked={column.primaryKey}
                            disabled={readOnly}
                            onCheckedChange={(value) =>
                              changeColumn(column.id, { primaryKey: value === true, nullable: value === true ? false : column.nullable })
                            }
                          />
                          {t('dbdesign.inspector.primaryKey')}
                        </FieldLabel>
                        <FieldLabel className="text-xs font-normal">
                          <Checkbox
                            checked={!column.nullable}
                            disabled={readOnly}
                            onCheckedChange={(value) => changeColumn(column.id, { nullable: value !== true })}
                          />
                          {t('dbdesign.inspector.required')}
                        </FieldLabel>
                        <FieldLabel className="text-xs font-normal">
                          <Checkbox
                            checked={column.unique}
                            disabled={readOnly}
                            onCheckedChange={(value) => changeColumn(column.id, { unique: value === true })}
                          />
                          {t('dbdesign.inspector.unique')}
                        </FieldLabel>
                      </ProjectRow>

                      <Field className="gap-1.5">
                        <FieldLabel className="text-xs font-normal">{t('dbdesign.inspector.foreignKey')}</FieldLabel>
                        <FieldDescription className="font-mono text-xs">
                          {reference ? t('dbdesign.inspector.foreignKeyTo', { target: reference }) : t('dbdesign.inspector.foreignKeyNone')}
                        </FieldDescription>
                      </Field>

                      <ProjectRow className="items-end gap-2">
                        <Field className="min-w-0 flex-1 gap-1.5">
                          <FieldLabel htmlFor={`column-default-${column.id}`} className="text-xs font-normal">
                            {t('dbdesign.inspector.default')}
                          </FieldLabel>
                          <Input
                            id={`column-default-${column.id}`}
                            placeholder={t('dbdesign.inspector.default')}
                            value={column.defaultValue}
                            disabled={readOnly}
                            onChange={(event) => draftColumn(column.id, { defaultValue: event.target.value })}
                            onBlur={() => save({ columns })}
                            onKeyDown={leaveOnEnter}
                            className="h-8 font-mono text-xs"
                          />
                        </Field>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 shrink-0"
                          aria-label={t('dbdesign.inspector.removeColumn', { name: column.name })}
                          disabled={readOnly}
                          onClick={() => removeColumn(column.id)}
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </ProjectRow>
                    </FieldGroup>
                  </CollapsibleContent>
                </FieldGroup>
              </Collapsible>
            )
          })}
        </ProjectStack>
      </FieldGroup>

      <ProjectRow className="items-center justify-between gap-2">
        {confirming ? (
          <Button type="button" variant="destructive" onClick={onDelete} disabled={pending || readOnly}>
            <Trash2 aria-hidden="true" />
            {t('dbdesign.inspector.confirmDelete')}
          </Button>
        ) : (
          <Button type="button" variant="ghost" onClick={() => setConfirming(true)} disabled={readOnly}>
            <Trash2 aria-hidden="true" />
            {t('dbdesign.inspector.delete')}
          </Button>
        )}
      </ProjectRow>

      <RelationList
        table={table}
        tables={tables}
        relations={relations}
        readOnly={readOnly}
        onAdd={onAddRelation}
        onRemove={onRemoveRelation}
      />
    </FieldGroup>
  )
}

// What the table is for, with its indexes and checks. Agents write these through MCP, so they are read-only here.
function TableNotes({ table }: { table: Table }) {
  const { t } = useTranslation()
  const lists = [
    {
      title: t('dbdesign.inspector.indexes'),
      rows: (table.indexes ?? []).map((index) => ({
        id: index.id,
        text: `${index.name}${index.unique ? ' · unique' : ''} (${indexTarget(index, table)})${index.where ? ` where ${index.where}` : ''}`,
      })),
    },
    {
      title: t('dbdesign.inspector.checks'),
      rows: (table.checks ?? []).map((check) => ({ id: check.id, text: `${check.name}: ${check.expression}` })),
    },
  ].filter((list) => list.rows.length > 0)
  if (!table.description && !lists.length) return null

  return (
    <FieldGroup className="gap-3">
      {table.description && <FieldDescription>{table.description}</FieldDescription>}
      {lists.map((list) => (
        <ProjectStack key={list.title} className="gap-1">
          <FieldTitle className="text-sm font-medium">{list.title}</FieldTitle>
          {list.rows.map((row) => (
            <FieldDescription key={row.id} className="font-mono text-xs break-all">
              {row.text}
            </FieldDescription>
          ))}
        </ProjectStack>
      ))}
    </FieldGroup>
  )
}

// The "table.column" that a foreign key points to, or null when the relation's target is gone.
function targetOf(relation: Relation, tables: Table[]): string | null {
  const target = tables.find((table) => table.id === relation.targetTableId)
  const column = target?.columns.find((item) => item.id === relation.targetColumnId)
  return target && column ? `${target.name}.${column.name}` : null
}

// The relations that touch this table, and a form to add one from a column of this table to a key of another table.
function RelationList({
  table,
  tables,
  relations,
  onAdd,
  onRemove,
  readOnly,
}: {
  table: Table
  tables: Table[]
  relations: Relation[]
  onAdd: (relation: Relation) => void
  readOnly: boolean
  onRemove: (id: string) => void
}) {
  const { t } = useTranslation()
  const [sourceColumnId, setSourceColumnId] = useState('')
  const [targetTableId, setTargetTableId] = useState('')
  const [targetColumnId, setTargetColumnId] = useState('')
  const [onDelete, setOnDelete] = useState<OnDelete>('NO ACTION')
  const targetTable = tables.find((item) => item.id === targetTableId)
  const touching = relations.filter((relation) => relation.sourceTableId === table.id || relation.targetTableId === table.id)
  const labelOf = (relation: Relation) => {
    const source = tables.find((item) => item.id === relation.sourceTableId)
    const target = tables.find((item) => item.id === relation.targetTableId)
    const sourceColumn = source?.columns.find((column) => column.id === relation.sourceColumnId)
    const targetColumn = target?.columns.find((column) => column.id === relation.targetColumnId)
    return `${source?.name ?? '?'}.${sourceColumn?.name ?? '?'} → ${target?.name ?? '?'}.${targetColumn?.name ?? '?'}`
  }

  return (
    <FieldGroup className="gap-3">
      <FieldTitle className="text-sm font-medium">{t('dbdesign.relations.title')}</FieldTitle>
      {touching.length === 0 && <FieldDescription>{t('dbdesign.relations.empty')}</FieldDescription>}
      <ProjectStack className="gap-1">
        {touching.map((relation) => (
          <ProjectRow key={relation.id} className="items-center justify-between gap-2 rounded-md border border-border px-3 py-2">
            <FieldDescription className="min-w-0 truncate font-mono text-xs">{labelOf(relation)}</FieldDescription>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8 shrink-0"
              aria-label={t('dbdesign.relations.remove')}
              disabled={readOnly}
              onClick={() => onRemove(relation.id)}
            >
              <X aria-hidden="true" />
            </Button>
          </ProjectRow>
        ))}
      </ProjectStack>

      <FieldGroup className="gap-2 rounded-md border border-border p-3">
        <Select value={sourceColumnId} onValueChange={setSourceColumnId} disabled={readOnly}>
          <SelectTrigger aria-label={t('dbdesign.relations.sourceColumn')} className="h-8 w-full font-mono text-xs">
            <SelectValue placeholder={t('dbdesign.relations.sourceColumn')} />
          </SelectTrigger>
          <SelectContent>
            {table.columns.map((column) => (
              <SelectItem key={column.id} value={column.id} className="font-mono text-xs">
                {column.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={targetTableId}
          disabled={readOnly}
          onValueChange={(value) => {
            setTargetTableId(value)
            setTargetColumnId('')
          }}
        >
          <SelectTrigger aria-label={t('dbdesign.relations.targetTable')} className="h-8 w-full font-mono text-xs">
            <SelectValue placeholder={t('dbdesign.relations.targetTable')} />
          </SelectTrigger>
          <SelectContent>
            {tables.map((item) => (
              <SelectItem key={item.id} value={item.id} className="font-mono text-xs">
                {item.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={targetColumnId} onValueChange={setTargetColumnId} disabled={readOnly || !targetTable}>
          <SelectTrigger aria-label={t('dbdesign.relations.targetColumn')} className="h-8 w-full font-mono text-xs">
            <SelectValue placeholder={t('dbdesign.relations.targetColumn')} />
          </SelectTrigger>
          <SelectContent>
            {(targetTable?.columns ?? []).map((column) => (
              <SelectItem key={column.id} value={column.id} className="font-mono text-xs">
                {column.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={onDelete} onValueChange={(value) => setOnDelete(value as OnDelete)} disabled={readOnly}>
          <SelectTrigger aria-label={t('dbdesign.relations.onDelete')} className="h-8 w-full text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ON_DELETE_OPTIONS.map((option) => (
              <SelectItem key={option} value={option} className="text-xs">
                {option}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          disabled={readOnly || !sourceColumnId || !targetTable || !targetColumnId}
          onClick={() => {
            onAdd({
              id: crypto.randomUUID(),
              sourceTableId: table.id,
              sourceColumnId,
              targetTableId,
              targetColumnId,
              onDelete,
            })
            setSourceColumnId('')
            setTargetTableId('')
            setTargetColumnId('')
          }}
        >
          <Plus aria-hidden="true" />
          {t('dbdesign.relations.submit')}
        </Button>
      </FieldGroup>
    </FieldGroup>
  )
}
