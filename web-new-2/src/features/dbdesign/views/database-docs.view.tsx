import { type ReactNode, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty'
import { FieldDescription, FieldGroup, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { columnKeys, indexTarget, type Link, linksOf, missingDescriptions, searchTables } from '../dbdesign.docs'
import { activeDatabases, type Database, type Table as DbTable } from '../dbdesign.model'
import { useDbdesignProject, useWorkspaceDbdesign } from '../dbdesign.queries'

// The workspace DBDesign read as documentation. Agents write it through MCP; nothing here edits it.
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

  const error = summary.error ?? project.error
  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{t('dbdesign.workspace.loadFailed')}</AlertTitle>
        <AlertDescription>{error.message}</AlertDescription>
      </Alert>
    )
  }
  if (summary.data && !exists) return <Notice title={t('dbdesign.docs.noDbdesign')} hint={t('dbdesign.docs.noDbdesignHint')} />
  if (!project.data) return <Skeleton className="h-64 w-full" />

  const databases = activeDatabases(project.data.diagram_json)
  // A link to a table opens its database, whichever one was chosen before.
  const database =
    databases.find((item) => item.tables.some((table) => table.id === tableId)) ??
    databases.find((item) => item.id === databaseId) ??
    databases[0]
  if (!database) return <Notice title={t('dbdesign.docs.noTables')} hint={t('dbdesign.docs.noTablesHint')} />

  const matches = searchTables(database.tables, query)
  const selected = database.tables.find((table) => table.id === tableId) ?? matches[0]
  const missing = missingDescriptions(database.tables)

  return (
    <FieldGroup className="gap-4" data-testid="database-docs">
      <ProjectRow className="flex-wrap items-center gap-x-4 gap-y-2">
        {databases.length > 1 && (
          <Select
            value={database.id}
            onValueChange={(value) => {
              setDatabaseId(value)
              onSelectTable(undefined)
            }}
          >
            <SelectTrigger aria-label={t('dbdesign.docs.database')} className="w-full sm:w-56">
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
        {database.schemaUpdatedAt && (
          <FieldDescription className="text-xs/4">
            {t('dbdesign.docs.updated', {
              date: new Date(database.schemaUpdatedAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }),
            })}
          </FieldDescription>
        )}
        {(missing.tables > 0 || missing.columns > 0) && (
          <FieldDescription className="text-xs/4 text-warning">{t('dbdesign.docs.missing', missing)}</FieldDescription>
        )}
      </ProjectRow>

      {database.tables.length === 0 ? (
        <Notice title={t('dbdesign.docs.noTables')} hint={t('dbdesign.docs.noTablesHint')} />
      ) : (
        <FieldGroup className="grid items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <ProjectStack className="min-w-0 gap-2">
            <Input
              aria-label={t('dbdesign.docs.search')}
              placeholder={t('dbdesign.docs.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <ScrollArea className="[&>[data-slot=scroll-area-viewport]]:max-h-56 lg:[&>[data-slot=scroll-area-viewport]]:max-h-[calc(100vh-18rem)]">
              <ProjectStack className="gap-0.5" role="list" aria-label={t('dbdesign.docs.tables')}>
                {matches.map((table) => (
                  <Button
                    key={table.id}
                    type="button"
                    variant="ghost"
                    aria-current={table.id === selected?.id ? 'true' : undefined}
                    className="w-full justify-start font-mono text-xs font-normal aria-current:bg-selected aria-current:text-selected-foreground"
                    onClick={() => onSelectTable(table.id)}
                  >
                    <ProjectText className="min-w-0 truncate">{table.name}</ProjectText>
                  </Button>
                ))}
                {matches.length === 0 && <FieldDescription>{t('dbdesign.docs.noMatch')}</FieldDescription>}
              </ProjectStack>
            </ScrollArea>
          </ProjectStack>
          {selected && <TableDocs database={database} table={selected} onSelectTable={onSelectTable} />}
        </FieldGroup>
      )}
    </FieldGroup>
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

function Section({ title, empty, children }: { title: string; empty?: string | false; children?: ReactNode }) {
  return (
    <ProjectStack className="gap-2">
      <FieldTitle className="text-base/6 font-medium">{title}</FieldTitle>
      {empty ? <FieldDescription>{empty}</FieldDescription> : children}
    </ProjectStack>
  )
}

function TableDocs({ database, table, onSelectTable }: { database: Database; table: DbTable; onSelectTable: (id: string) => void }) {
  const { t } = useTranslation()
  const { references, referencedBy } = linksOf(database, table.id)
  const none = <ProjectText className="text-muted-foreground">{t('dbdesign.docs.noDescription')}</ProjectText>

  const linkRows = (links: Link[]) =>
    links.map((link) => (
      <ProjectRow key={link.id} className="flex-wrap items-center gap-x-2 font-mono text-xs">
        <ProjectText>{link.column}</ProjectText>
        <ProjectText aria-hidden="true" className="text-muted-foreground">
          ·
        </ProjectText>
        <Button type="button" variant="link" className="h-auto p-0 font-mono text-xs" onClick={() => onSelectTable(link.tableId)}>
          {link.table}.{link.tableColumn}
        </Button>
        <ProjectText className="text-muted-foreground">on delete {link.onDelete.toLowerCase()}</ProjectText>
      </ProjectRow>
    ))

  return (
    <ProjectStack className="min-w-0 gap-6">
      <ProjectStack className="gap-1">
        <FieldTitle className="font-mono text-lg/7 font-medium break-all">{table.name}</FieldTitle>
        <FieldDescription>{table.description?.trim() || none}</FieldDescription>
      </ProjectStack>

      <Section title={t('dbdesign.docs.columns')}>
        <Table>
          <TableHeader>
            <TableRow>
              {(['name', 'type', 'description', 'keys', 'nullable', 'default'] as const).map((head) => (
                <TableHead key={head} className={head === 'description' ? 'hidden sm:table-cell' : undefined}>
                  {t(`dbdesign.docs.${head}`)}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.columns.map((column) => {
              const description = column.description?.trim() || none
              return (
                <TableRow key={column.id} className="align-top">
                  <TableCell className="font-mono text-xs">
                    {column.name}
                    {/* A phone has no room for its own column, and this is the text people came for. */}
                    <ProjectText className="mt-1 block max-w-56 min-w-40 font-sans whitespace-normal text-muted-foreground sm:hidden">
                      {description}
                    </ProjectText>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{column.type}</TableCell>
                  <TableCell className="hidden min-w-64 whitespace-normal sm:table-cell">{description}</TableCell>
                  <TableCell className="text-xs">{columnKeys(column, table, database).join(', ') || '—'}</TableCell>
                  <TableCell>{column.nullable ? t('dbdesign.docs.yes') : t('dbdesign.docs.no')}</TableCell>
                  <TableCell className="font-mono text-xs">{column.defaultValue || '—'}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </Section>

      <Section title={t('dbdesign.docs.indexes')} empty={!table.indexes?.length && t('dbdesign.docs.noIndexes')}>
        {table.indexes?.map((index) => (
          <FieldDescription key={index.id} className="font-mono text-xs break-all">
            {index.name}
            {index.unique ? ' · unique' : ''}
            {index.method ? ` · ${index.method}` : ''} ({indexTarget(index, table)}){index.where ? ` where ${index.where}` : ''}
          </FieldDescription>
        ))}
      </Section>

      <Section title={t('dbdesign.docs.checks')} empty={!table.checks?.length && t('dbdesign.docs.noChecks')}>
        {table.checks?.map((check) => (
          <FieldDescription key={check.id} className="font-mono text-xs break-all">
            {check.name}: {check.expression}
          </FieldDescription>
        ))}
      </Section>

      <Section title={t('dbdesign.docs.references')} empty={!references.length && t('dbdesign.docs.noReferences')}>
        {linkRows(references)}
      </Section>
      <Section title={t('dbdesign.docs.referencedBy')} empty={!referencedBy.length && t('dbdesign.docs.noReferencedBy')}>
        {linkRows(referencedBy)}
      </Section>
    </ProjectStack>
  )
}
