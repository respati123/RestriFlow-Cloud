import { cn } from 'cn'
import { ChevronRight, History } from 'lucide-react'
import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { DataCellText, type DataColumn, DataTable } from '@/components/ui/data-table'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { FieldDescription, FieldGroup, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { HistorySheet, type HistoryTarget } from '../components/history-sheet'
import { columnKeys, indexTarget, type Link, linksOf, missingDescriptions, searchTables } from '../dbdesign.docs'
import { activeDatabases, type Column, type Database, type Table as DbTable } from '../dbdesign.model'
import { useDbdesignProject, useWorkspaceDbdesign } from '../dbdesign.queries'

const LINKS_SHOWN = 10
const FACT_LINKS_SHOWN = 6

// Descriptions come from agents: keep their line breaks, and let a long URL or identifier wrap.
const PROSE = 'whitespace-pre-line wrap-anywhere'

const hasGaps = (table: DbTable) => {
  const missing = missingDescriptions([table])
  return missing.tables + missing.columns > 0
}

// Scrolls the list, and only the list, to the open table. Used as a ref, so it runs when a table becomes the open one.
function revealInList(item: HTMLElement | null) {
  const viewport = item?.closest('[data-slot=scroll-area-viewport]')
  if (!item || !viewport) return
  const row = item.getBoundingClientRect()
  const box = viewport.getBoundingClientRect()
  if (row.top < box.top || row.bottom > box.bottom) viewport.scrollTop += row.top - box.top - (box.height - row.height) / 2
}

// The workspace DBDesign read as documentation. Agents write it through MCP; here an editor can only put a value back from its history.
export function DatabaseDocsView({
  workspaceId,
  tableId,
  onSelectTable,
}: {
  workspaceId: string
  tableId?: string
  onSelectTable: (tableId: string | undefined) => void
}) {
  const { t, i18n } = useTranslation()
  const summary = useWorkspaceDbdesign(workspaceId)
  const exists = Boolean(summary.data?.dbdesign && !summary.data.dbdesign.trashed)
  const project = useDbdesignProject(workspaceId, exists)
  const [databaseId, setDatabaseId] = useState('')
  const [query, setQuery] = useState('')
  const [onlyGaps, setOnlyGaps] = useState(false)

  const failed = [summary, project].find((item) => item.error && !item.data)
  if (failed?.error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{t('dbdesign.workspace.loadFailed')}</AlertTitle>
        <AlertDescription>
          {failed.error.message}
          <Button type="button" variant="outline" onClick={() => void failed.refetch()}>
            {t('common.tryAgain')}
          </Button>
        </AlertDescription>
      </Alert>
    )
  }
  if (summary.data && !exists) return <Notice title={t('dbdesign.docs.noDbdesign')} hint={t('dbdesign.docs.noDbdesignHint')} />

  const databases = project.data ? activeDatabases(project.data.diagram_json) : []
  // A link to a table opens its database, whichever one was chosen before.
  const database =
    databases.find((item) => item.tables.some((table) => table.id === tableId)) ??
    databases.find((item) => item.id === databaseId) ??
    databases[0]
  if (project.data && !database) return <Notice title={t('dbdesign.docs.noTables')} hint={t('dbdesign.docs.noTablesHint')} />

  const matches = database ? searchTables(database.tables, query).filter((table) => !onlyGaps || hasGaps(table)) : []
  // A link to a table that is gone says so. Opening another table instead would pass its documentation off as the linked one.
  const selected = tableId ? database?.tables.find((table) => table.id === tableId) : matches[0]

  return (
    <FieldGroup className="gap-4" data-testid="database-docs">
      <ProjectRow className="min-h-9 flex-wrap items-center gap-x-4 gap-y-2">
        {!database && <Skeleton className="h-4 w-56" />}
        {database && databases.length > 1 && (
          <Select
            value={database.id}
            onValueChange={(value) => {
              setDatabaseId(value)
              onSelectTable(undefined)
            }}
          >
            <SelectTrigger aria-label={t('dbdesign.docs.database')} className="w-full min-w-56 sm:w-auto">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {databases.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {database?.schemaUpdatedAt && (
          <FieldDescription className="mt-0! text-xs/4">
            {t('dbdesign.docs.updated', {
              date: new Date(database.schemaUpdatedAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }),
            })}
          </FieldDescription>
        )}
        {database && <Missing tables={database.tables} />}
      </ProjectRow>

      {database?.tables.length === 0 ? (
        <Notice title={t('dbdesign.docs.noTables')} hint={t('dbdesign.docs.noTablesHint')} />
      ) : (
        <ProjectStack className="grid min-w-0 grid-cols-[minmax(0,1fr)] overflow-hidden rounded-lg border lg:h-[calc(100vh-21rem)] lg:min-h-[28rem] lg:grid-cols-[18rem_minmax(0,1fr)]">
          <ProjectStack className="min-h-0 gap-0 border-b lg:border-r lg:border-b-0">
            <ProjectStack className="p-3 pb-1">
              <Input
                aria-label={t('dbdesign.docs.search')}
                placeholder={t('dbdesign.docs.search')}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </ProjectStack>
            {database ? (
              // Radix lays the viewport content out as a table, which grows with the longest name. A block keeps it in the column.
              <ScrollArea className="min-h-0 flex-1" viewportClassName="max-h-52 lg:max-h-none [&>div]:block!">
                <ProjectStack className="gap-0.5 px-3 py-2" role="list" aria-label={t('dbdesign.docs.tables')}>
                  {matches.map((table) => (
                    <Button
                      key={table.id}
                      ref={table.id === selected?.id ? revealInList : undefined}
                      type="button"
                      variant="ghost"
                      aria-current={table.id === selected?.id ? 'true' : undefined}
                      className="h-auto min-h-8 w-full justify-start px-2 py-1.5 text-left font-normal whitespace-normal aria-current:bg-selected aria-current:text-selected-foreground"
                      onClick={() => onSelectTable(table.id)}
                    >
                      <ProjectText className="line-clamp-2 min-w-0 font-mono text-xs/4 wrap-anywhere" title={table.name}>
                        {table.name}
                      </ProjectText>
                    </Button>
                  ))}
                  {matches.length === 0 && <FieldDescription>{t('dbdesign.docs.noMatch')}</FieldDescription>}
                </ProjectStack>
              </ScrollArea>
            ) : (
              <ProjectStack className="p-3">
                <RowsSkeleton rows={6} />
              </ProjectStack>
            )}
            <ProjectRow className="h-10 shrink-0 items-center gap-2 border-t px-5">
              <Checkbox id="database-docs-gaps" checked={onlyGaps} onCheckedChange={(checked) => setOnlyGaps(checked === true)} />
              <Label htmlFor="database-docs-gaps" className="cursor-pointer text-xs/4 font-normal text-muted-foreground">
                {t('dbdesign.docs.onlyIncomplete')}
              </Label>
            </ProjectRow>
          </ProjectStack>
          {!database && (
            <ProjectStack className="gap-6 p-5">
              <Skeleton className="h-7 w-64 max-w-full" />
              <RowsSkeleton rows={8} />
            </ProjectStack>
          )}
          {database && selected && (
            <TableDocs
              key={selected.id}
              database={database}
              table={selected}
              workspaceId={workspaceId}
              version={project.data?.version}
              canEdit={project.data?.role === 'owner' || project.data?.role === 'editor'}
              query={query}
              onlyGaps={onlyGaps}
              onSelectTable={onSelectTable}
            />
          )}
          {database && tableId && !selected && (
            <Notice title={t('dbdesign.docs.tableNotFound')} hint={t('dbdesign.docs.tableNotFoundHint')} />
          )}
        </ProjectStack>
      )}
    </FieldGroup>
  )
}

function RowsSkeleton({ rows }: { rows: number }) {
  const { t } = useTranslation()
  return (
    <ProjectStack className="gap-2" role="status" aria-label={t('common.loading')}>
      {Array.from({ length: rows }, (_, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: placeholder rows are static and never reorder
        <Skeleton key={index} className="h-9 w-full" />
      ))}
    </ProjectStack>
  )
}

function Notice({ title, hint }: { title: string; hint: string }) {
  return (
    <Empty data-testid="database-docs-empty">
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>{hint}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  )
}

function Missing({ tables }: { tables: DbTable[] }) {
  const { t } = useTranslation()
  const missing = missingDescriptions(tables)
  const items = [
    missing.tables > 0 && t('dbdesign.docs.missingTables', { count: missing.tables }),
    missing.columns > 0 && t('dbdesign.docs.missingColumns', { count: missing.columns }),
  ].filter(Boolean)
  if (items.length === 0) return null
  return (
    <FieldDescription className="mt-0! text-xs/4 text-warning">{t('dbdesign.docs.missing', { items: items.join(', ') })}</FieldDescription>
  )
}

function Description({ text, className }: { text?: string; className?: string }) {
  const { t } = useTranslation()
  const description = text?.trim()
  return description ? (
    <ProjectText className={cn('block', PROSE, className)}>{description}</ProjectText>
  ) : (
    <ProjectText className={cn('block text-muted-foreground', className)}>{t('dbdesign.docs.noDescription')}</ProjectText>
  )
}

const LONG_DESCRIPTION = 160

// One table: its description, then Columns, Relations and Indexes and checks as tabs. A column opens in its own row.
function TableDocs({
  database,
  table,
  workspaceId,
  version,
  canEdit,
  query,
  onlyGaps,
  onSelectTable,
}: {
  database: Database
  table: DbTable
  workspaceId: string
  version: number | undefined
  canEdit: boolean
  query: string
  onlyGaps: boolean
  onSelectTable: (id: string) => void
}) {
  const { t, i18n } = useTranslation()
  const { references, referencedBy } = linksOf(database, table.id)
  const rules = [
    ...(table.indexes ?? []).map((index) => ({
      id: index.id,
      kind: t('dbdesign.docs.indexes'),
      name: index.name,
      detail: `${index.unique ? 'unique ' : ''}${index.method ? `${index.method} ` : ''}(${indexTarget(index, table)})${index.where ? ` where ${index.where}` : ''}`,
    })),
    ...(table.checks ?? []).map((check) => ({ id: check.id, kind: t('dbdesign.docs.checks'), name: check.name, detail: check.expression })),
  ]
  const needle = query.trim().toLowerCase()
  // A search that matched a column opens that column.
  const [openId, setOpenId] = useState<string | undefined>(
    () => (needle ? table.columns.find((column) => column.name.toLowerCase().includes(needle)) : undefined)?.id,
  )
  const [expanded, setExpanded] = useState(false)
  const [historyOf, setHistoryOf] = useState<HistoryTarget | null>(null)
  // A drag to copy a description ends in a click; it should not close the row under it.
  const toggle = (id: string) => {
    if (window.getSelection()?.toString()) return
    setOpenId((current) => (current === id ? undefined : id))
  }
  const shown = table.columns.filter((column) => !onlyGaps || !column.description?.trim())

  const columns: Array<DataColumn<Column>> = [
    {
      key: 'name',
      header: t('dbdesign.docs.columns'),
      className: 'sm:w-[30%] [&:is(td)]:align-top',
      cell: (column) => {
        const open = column.id === openId
        const keys = columnKeys(column, table, database).join(' · ')
        return (
          <ProjectStack className="gap-1">
            <ProjectRow className="min-w-0 items-start gap-x-2">
              <Button
                type="button"
                variant="ghost"
                aria-expanded={open}
                title={column.name}
                className="h-auto min-w-0 shrink items-start justify-start gap-1.5 p-0 text-left font-mono font-medium whitespace-normal hover:bg-transparent"
                onClick={() => toggle(column.id)}
              >
                <ChevronRight
                  aria-hidden="true"
                  className={cn(
                    'mt-0.5 shrink-0 text-muted-foreground transition-transform duration-150 ease-out motion-reduce:transition-none',
                    open && 'rotate-90',
                  )}
                />
                <ProjectText className={cn('min-w-0', open ? 'wrap-anywhere' : 'truncate')}>{column.name}</ProjectText>
              </Button>
              {keys && <ProjectText className="shrink-0 pt-0.5 text-xs/4 text-muted-foreground">{keys}</ProjectText>}
            </ProjectRow>
            {/* A phone has no room for the other columns, so the type and the text people came for sit under the name. */}
            <ProjectStack className="gap-1 pl-5.5 sm:hidden">
              <ProjectText className={cn('font-mono text-xs/4 text-muted-foreground', open ? 'wrap-anywhere' : 'truncate')}>
                {column.type}
              </ProjectText>
              <ColumnBody
                column={column}
                table={table}
                database={database}
                open={open}
                onSelectTable={onSelectTable}
                onToggle={() => toggle(column.id)}
              />
            </ProjectStack>
          </ProjectStack>
        )
      },
    },
    {
      key: 'type',
      header: t('dbdesign.docs.type'),
      className: 'hidden [&:is(td)]:align-top sm:table-cell sm:w-[20%]',
      cell: (column) => (
        <ProjectStack className="cursor-pointer" onClick={() => toggle(column.id)}>
          <ProjectText className={cn('block font-mono text-xs/4', column.id === openId ? 'wrap-anywhere' : 'truncate')} title={column.type}>
            {column.type}
          </ProjectText>
        </ProjectStack>
      ),
    },
    {
      key: 'description',
      header: t('dbdesign.docs.description'),
      className: 'hidden [&:is(td)]:align-top sm:table-cell',
      cell: (column) => (
        <ColumnBody
          column={column}
          table={table}
          database={database}
          open={column.id === openId}
          onSelectTable={onSelectTable}
          onToggle={() => toggle(column.id)}
        />
      ),
    },
    {
      key: 'history',
      header: <ProjectText className="sr-only">{t('dbdesign.history.title')}</ProjectText>,
      className: 'w-10 [&:is(td)]:align-top',
      cell: (column) => (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground"
          aria-label={t('dbdesign.history.openColumn', { name: column.name })}
          title={t('dbdesign.history.openColumn', { name: column.name })}
          onClick={() => setHistoryOf({ columnId: column.id })}
        >
          <History aria-hidden="true" />
        </Button>
      ),
    },
  ]

  const absent = (items: string[]) =>
    t('dbdesign.docs.none.line', { items: new Intl.ListFormat(i18n.language, { type: 'disjunction' }).format(items) })
  const count = (value: number) => <ProjectText className="font-normal text-muted-foreground tabular-nums">{value}</ProjectText>
  const relations = [
    { title: t('dbdesign.docs.references'), links: references, none: t('dbdesign.docs.none.references') },
    { title: t('dbdesign.docs.referencedBy'), links: referencedBy, none: t('dbdesign.docs.none.referencedBy') },
  ]

  return (
    <Tabs defaultValue="columns" className="min-h-0 min-w-0 gap-0">
      <ProjectStack className="gap-1 px-5 pt-4">
        <ProjectRow className="items-start justify-between gap-3">
          <FieldTitle role="heading" aria-level={2} className="font-mono text-lg/7 font-medium wrap-anywhere">
            {table.name}
          </FieldTitle>
          <Button type="button" variant="outline" size="sm" className="shrink-0" onClick={() => setHistoryOf({})}>
            {t('dbdesign.history.openTable')}
          </Button>
        </ProjectRow>
        {/* A long description scrolls in its own box, so the columns below keep their room. */}
        <ScrollArea className="max-w-prose" viewportClassName="max-h-48 [&>div]:block!">
          <Description text={table.description} className={cn('text-sm/6 text-muted-foreground', !expanded && 'line-clamp-3')} />
        </ScrollArea>
        {(table.description?.length ?? 0) > LONG_DESCRIPTION && (
          <Button type="button" variant="link" className="h-auto self-start p-0 text-xs/4" onClick={() => setExpanded(!expanded)}>
            {expanded ? t('dbdesign.docs.readLess') : t('dbdesign.docs.readMore')}
          </Button>
        )}
      </ProjectStack>
      <TabsList variant="line" className="mt-2 w-full gap-6 overflow-visible border-b px-5 py-0">
        <TabsTrigger value="columns" className="flex-none px-0">
          {t('dbdesign.docs.columns')} {count(table.columns.length)}
        </TabsTrigger>
        <TabsTrigger value="relations" className="flex-none px-0">
          {t('dbdesign.docs.relations')} {count(references.length + referencedBy.length)}
        </TabsTrigger>
        <TabsTrigger value="rules" className="flex-none px-0">
          {t('dbdesign.docs.rules')} {count(rules.length)}
        </TabsTrigger>
      </TabsList>

      <TabsContent value="columns" className="min-h-0">
        <ScrollArea className="h-full" viewportClassName="[&>div]:block!">
          {shown.length > 0 ? (
            <ProjectStack className="px-3">
              <DataTable className="table-fixed" columns={columns} rows={shown} getRowKey={(column) => column.id} />
            </ProjectStack>
          ) : (
            <FieldDescription className="p-5">
              {table.columns.length ? t('dbdesign.docs.allDescribed') : t('dbdesign.docs.noColumns')}
            </FieldDescription>
          )}
        </ScrollArea>
      </TabsContent>

      <TabsContent value="relations" className="min-h-0">
        <ScrollArea className="h-full" viewportClassName="[&>div]:block!">
          <ProjectStack className="gap-6 px-3 py-4">
            {relations.map(({ title, links, none }) => (
              <ProjectStack key={title} className="gap-2">
                <FieldTitle role="heading" aria-level={3} className="px-2 text-sm/5 font-medium">
                  {title} {count(links.length)}
                </FieldTitle>
                {links.length > 0 ? (
                  <RelationTable links={links} onSelectTable={onSelectTable} />
                ) : (
                  <FieldDescription className="px-2">{absent([none])}</FieldDescription>
                )}
              </ProjectStack>
            ))}
          </ProjectStack>
        </ScrollArea>
      </TabsContent>

      <TabsContent value="rules" className="min-h-0">
        <ScrollArea className="h-full" viewportClassName="[&>div]:block!">
          {rules.length > 0 ? (
            <ProjectStack className="px-3">
              <DataTable
                className="table-fixed"
                columns={[
                  {
                    key: 'kind',
                    header: t('dbdesign.docs.kind'),
                    className: 'hidden [&:is(td)]:align-top sm:table-cell sm:w-[12%]',
                    cell: (rule) => <ProjectText className="text-sm/5">{rule.kind}</ProjectText>,
                  },
                  {
                    key: 'name',
                    header: t('dbdesign.docs.name'),
                    className: 'sm:w-[30%] [&:is(td)]:align-top',
                    cell: (rule) => (
                      <DataCellText
                        mono
                        title={rule.name}
                        detail={
                          // A phone has no room for the other columns, so the kind and the definition sit under the name.
                          <ProjectStack className="gap-1 sm:hidden">
                            <ProjectText>{rule.kind}</ProjectText>
                            <ProjectText className="font-mono wrap-anywhere">{rule.detail}</ProjectText>
                          </ProjectStack>
                        }
                      />
                    ),
                  },
                  {
                    key: 'detail',
                    header: t('dbdesign.docs.definition'),
                    className: 'hidden [&:is(td)]:align-top sm:table-cell',
                    cell: (rule) => (
                      <ProjectText className="font-mono text-xs/4 wrap-anywhere text-muted-foreground">{rule.detail}</ProjectText>
                    ),
                  },
                ]}
                rows={rules}
                getRowKey={(rule) => rule.id}
              />
            </ProjectStack>
          ) : (
            <FieldDescription className="p-5">{absent([t('dbdesign.docs.none.indexes'), t('dbdesign.docs.none.checks')])}</FieldDescription>
          )}
        </ScrollArea>
      </TabsContent>
      <HistorySheet
        workspaceId={workspaceId}
        databaseId={database.id}
        table={table}
        target={historyOf}
        version={version}
        canEdit={canEdit}
        onClose={() => setHistoryOf(null)}
      />
    </Tabs>
  )
}

// What a column row shows beside its name: the description, and when the row is open, everything else known about the column.
function ColumnBody({
  column,
  table,
  database,
  open,
  onSelectTable,
  onToggle,
}: {
  column: Column
  table: DbTable
  database: Database
  open: boolean
  onSelectTable: (id: string) => void
  onToggle: () => void
}) {
  return (
    <ProjectStack className="gap-2">
      <ProjectStack className="cursor-pointer" onClick={onToggle}>
        <Description text={column.description} className={cn(!open && 'line-clamp-2 sm:line-clamp-1')} />
      </ProjectStack>
      {open && <ColumnFacts column={column} table={table} database={database} onSelectTable={onSelectTable} />}
    </ProjectStack>
  )
}

function ColumnFacts({
  column,
  table,
  database,
  onSelectTable,
}: {
  column: Column
  table: DbTable
  database: Database
  onSelectTable: (id: string) => void
}) {
  const { t } = useTranslation()
  const { references, referencedBy } = linksOf(database, table.id)
  const targets = references.filter((link) => link.column === column.name)
  const users = referencedBy.filter((link) => link.column === column.name)
  const indexes = table.indexes?.filter((index) => index.columnIds.includes(column.id)) ?? []
  const word = new RegExp(`(^|\\W)${column.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\W|$)`)
  const checks = table.checks?.filter((check) => word.test(check.expression)) ?? []
  return (
    <ProjectStack className="max-w-2xl gap-0">
      <Fact label={t('dbdesign.docs.nullable')}>{column.nullable ? t('dbdesign.docs.yes') : t('dbdesign.docs.no')}</Fact>
      {column.defaultValue && (
        <Fact label={t('dbdesign.docs.default')}>
          <ProjectText className="font-mono">{column.defaultValue}</ProjectText>
        </Fact>
      )}
      {targets.length > 0 && (
        <Fact label={t('dbdesign.docs.references')}>
          <FactLinks links={targets} onSelectTable={onSelectTable} withDelete />
        </Fact>
      )}
      {users.length > 0 && (
        <Fact label={t('dbdesign.docs.referencedBy')}>
          <FactLinks links={users} onSelectTable={onSelectTable} />
        </Fact>
      )}
      {indexes.length > 0 && (
        <Fact label={t('dbdesign.docs.indexes')}>
          {indexes.map((index) => (
            <ProjectText key={index.id} className="font-mono">
              {index.name}
            </ProjectText>
          ))}
        </Fact>
      )}
      {checks.length > 0 && (
        <Fact label={t('dbdesign.docs.checks')}>
          {checks.map((check) => (
            <ProjectText key={check.id} className="font-mono">
              {check.expression}
            </ProjectText>
          ))}
        </Fact>
      )}
    </ProjectStack>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ProjectStack className="grid grid-cols-[5rem_minmax(0,1fr)] gap-x-4 sm:grid-cols-[6.5rem_minmax(0,1fr)] border-t py-2.5 text-xs/4 first:border-t-0">
      <ProjectText className="text-muted-foreground">{label}</ProjectText>
      <ProjectStack className="min-w-0 items-start gap-1.5 wrap-anywhere">{children}</ProjectStack>
    </ProjectStack>
  )
}

function LinkButton({ link, onSelectTable }: { link: Link; onSelectTable: (id: string) => void }) {
  return (
    <Button
      type="button"
      variant="link"
      className="h-auto min-w-0 shrink justify-start p-0 text-left font-mono text-xs/4 whitespace-normal text-selected-foreground wrap-anywhere"
      onClick={() => onSelectTable(link.tableId)}
    >
      {link.table}.{link.tableColumn}
    </Button>
  )
}

function FactLinks({ links, onSelectTable, withDelete }: { links: Link[]; onSelectTable: (id: string) => void; withDelete?: boolean }) {
  const { t } = useTranslation()
  const [all, setAll] = useState(false)
  return (
    <>
      {links.slice(0, all ? undefined : FACT_LINKS_SHOWN).map((link) => (
        <ProjectStack key={link.id} className="items-start gap-0.5">
          <LinkButton link={link} onSelectTable={onSelectTable} />
          {withDelete && <ProjectText className="font-mono text-muted-foreground">on delete {link.onDelete.toLowerCase()}</ProjectText>}
        </ProjectStack>
      ))}
      {!all && links.length > FACT_LINKS_SHOWN && (
        <Button type="button" variant="link" className="h-auto p-0 text-xs/4 text-muted-foreground" onClick={() => setAll(true)}>
          {t('dbdesign.docs.showAll', { count: links.length })}
        </Button>
      )}
    </>
  )
}

// Foreign keys of one direction. `column` is this table's column, the link names the table and column on the other side.
function RelationTable({ links, onSelectTable }: { links: Link[]; onSelectTable: (id: string) => void }) {
  const { t } = useTranslation()
  const [all, setAll] = useState(false)
  const columns: Array<DataColumn<Link>> = [
    {
      key: 'column',
      header: t('dbdesign.docs.thisColumn'),
      className: 'hidden [&:is(td)]:align-top sm:table-cell sm:w-1/4',
      cell: (link) => <ProjectText className="font-mono text-xs/4 wrap-anywhere text-muted-foreground">{link.column}</ProjectText>,
    },
    {
      key: 'target',
      header: t('dbdesign.docs.relatedTable'),
      className: 'sm:w-1/2 [&:is(td)]:align-top',
      cell: (link) => (
        <ProjectStack className="gap-1">
          <LinkButton link={link} onSelectTable={onSelectTable} />
          {/* A phone has no room for the other columns, so they sit under the link. */}
          <ProjectText className="font-mono text-xs/4 wrap-anywhere text-muted-foreground sm:hidden">
            {link.column} · on delete {link.onDelete.toLowerCase()}
          </ProjectText>
        </ProjectStack>
      ),
    },
    {
      key: 'onDelete',
      header: t('dbdesign.docs.onDelete'),
      className: 'hidden [&:is(td)]:align-top sm:table-cell sm:w-1/4',
      cell: (link) => <ProjectText className="font-mono text-xs/4 text-muted-foreground">{link.onDelete.toLowerCase()}</ProjectText>,
    },
  ]
  return (
    <>
      <DataTable className="table-fixed" columns={columns} rows={all ? links : links.slice(0, LINKS_SHOWN)} getRowKey={(link) => link.id} />
      {!all && links.length > LINKS_SHOWN && (
        <Button type="button" variant="outline" size="sm" className="mx-2 self-start" onClick={() => setAll(true)}>
          {t('dbdesign.docs.showAll', { count: links.length })}
        </Button>
      )}
    </>
  )
}
