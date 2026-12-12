import { ChevronDown, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldDescription, FieldTitle } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ProjectRow, ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { type Database, DIALECT_LABELS } from '../dbdesign.model'

// The chevron turns to show its menu is open. 150ms keeps it below notice on a control used many times a day.
function Chevron() {
  return (
    <ChevronDown
      aria-hidden="true"
      className="size-3.5 text-muted-foreground transition-transform duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] group-data-[state=open]:rotate-180"
    />
  )
}

// The workspace DBDesign on the canvas: one pill with the database on screen and its table count. Both open on demand, so the
// diagram stays clear. The database menu grows from its trigger; the table list opens without motion, because it is opened
// many times a day and with the "/" key.
export function DbdesignPill({
  name,
  databases,
  trashed,
  current,
  selectedTableId,
  pending,
  readOnly,
  tablesOpen,
  onTablesOpenChange,
  onSelectDatabase,
  onSelectTable,
  onAdd,
  onEdit,
  onDelete,
  onRestore,
}: {
  name: string
  databases: Database[]
  trashed: Database[]
  current: Database
  selectedTableId: string | null
  pending: boolean
  readOnly: boolean
  tablesOpen: boolean
  onTablesOpenChange: (open: boolean) => void
  onSelectDatabase: (id: string) => void
  onSelectTable: (id: string) => void
  onAdd: () => void
  onEdit: (database: Database) => void
  onDelete: (database: Database) => void
  onRestore: (id: string) => void
}) {
  const { t } = useTranslation()
  const [databaseOpen, setDatabaseOpen] = useState(false)
  const [query, setQuery] = useState('')
  const needle = query.trim().toLowerCase()
  const tables = [...current.tables]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter((table) => table.name.toLowerCase().includes(needle))
  const lastOne = databases.length === 1

  return (
    <ProjectStack className="items-start gap-1.5">
      <FieldTitle role="heading" aria-level={2} className="sr-only">
        {name}
      </FieldTitle>
      <ProjectRow
        role="group"
        aria-label={name}
        className="items-stretch gap-0.5 rounded-lg border border-border bg-card/95 p-1 shadow-sm"
        data-testid="dbdesign-pill"
      >
        <Popover open={databaseOpen} onOpenChange={setDatabaseOpen}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="group h-8 gap-2 px-2.5 text-xs data-[state=open]:bg-accent"
              title={t('dbdesign.databases.pick')}
              data-testid="dbdesign-database-trigger"
            >
              <ProjectText className="max-w-40 truncate font-mono">{current.name}</ProjectText>
              <ProjectText className="text-muted-foreground">{DIALECT_LABELS[current.dialect]}</ProjectText>
              <Chevron />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-64 origin-(--radix-popover-content-transform-origin) p-1 ease-[cubic-bezier(0.23,1,0.32,1)] data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
            data-testid="dbdesign-database-menu"
          >
            <ProjectStack role="listbox" aria-label={t('dbdesign.databases.title')} className="gap-0.5">
              {databases.map((database) => (
                <Button
                  key={database.id}
                  type="button"
                  role="option"
                  aria-selected={database.id === current.id}
                  variant={database.id === current.id ? 'secondary' : 'ghost'}
                  size="sm"
                  className="h-8 justify-between gap-3 px-2 text-xs"
                  onClick={() => {
                    onSelectDatabase(database.id)
                    setDatabaseOpen(false)
                  }}
                >
                  <ProjectText className="min-w-0 truncate font-mono">{database.name}</ProjectText>
                  <ProjectText className="shrink-0 text-muted-foreground">
                    {DIALECT_LABELS[database.dialect]} · {database.tables.length}
                  </ProjectText>
                </Button>
              ))}
            </ProjectStack>
            <Separator className="my-1" />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-full justify-between px-2 text-xs"
              disabled={pending || readOnly}
              onClick={() => {
                setDatabaseOpen(false)
                onAdd()
              }}
            >
              {t('dbdesign.databases.addTitle')}
              <Plus aria-hidden="true" />
            </Button>
            {trashed.length > 0 && (
              <>
                <Separator className="my-1" />
                <ProjectText className="block px-2 py-1 text-xs text-muted-foreground">{t('dbdesign.databases.trash')}</ProjectText>
                {trashed.map((database) => (
                  <Button
                    key={database.id}
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-8 w-full justify-between gap-3 px-2 text-xs"
                    disabled={pending || readOnly}
                    aria-label={t('dbdesign.databases.restore', { name: database.name })}
                    onClick={() => onRestore(database.id)}
                  >
                    <ProjectText className="min-w-0 truncate font-mono text-muted-foreground">{database.name}</ProjectText>
                    <ProjectText className="shrink-0 text-muted-foreground">{t('dbdesign.databases.restoreShort')}</ProjectText>
                  </Button>
                ))}
              </>
            )}
          </PopoverContent>
        </Popover>

        <Separator orientation="vertical" className="my-1.5 data-[orientation=vertical]:h-auto" />

        <Popover open={tablesOpen} onOpenChange={onTablesOpenChange}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="group h-8 gap-2 px-2.5 text-xs data-[state=open]:bg-accent"
              data-testid="dbdesign-tables-trigger"
            >
              {t('dbdesign.editor.tableCount', { count: current.tables.length })}
              <Chevron />
            </Button>
          </PopoverTrigger>
          <PopoverContent
            align="start"
            className="w-96 p-1.5 data-[state=closed]:animate-none data-[state=open]:animate-none"
            data-testid="dbdesign-tables-menu"
          >
            <ProjectStack className="gap-1.5">
              <ProjectRow className="relative items-center">
                <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
                <Input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder={t('dbdesign.editor.searchTables')}
                  aria-label={t('dbdesign.editor.searchTables')}
                  className="h-8 pl-8 text-sm"
                  data-testid="dbdesign-table-search"
                />
              </ProjectRow>
              {tables.length === 0 && (
                <FieldDescription className="px-2 py-1 text-xs/4">
                  {needle ? t('dbdesign.editor.noMatch') : t('dbdesign.editor.noTables')}
                </FieldDescription>
              )}
              {/* The height limit sits on the viewport, which is the part that scrolls; on the root it would only clip. */}
              <ScrollArea viewportClassName="max-h-[60vh]">
                <ProjectStack role="listbox" aria-label={t('dbdesign.editor.tablesIn', { name: current.name })} className="gap-0.5 pr-2">
                  {tables.map((table) => (
                    <Button
                      key={table.id}
                      type="button"
                      role="option"
                      aria-selected={table.id === selectedTableId}
                      variant={table.id === selectedTableId ? 'secondary' : 'ghost'}
                      size="sm"
                      className="h-7 justify-between gap-2 px-2 text-xs"
                      title={table.name}
                      onClick={() => onSelectTable(table.id)}
                    >
                      <ProjectText className="min-w-0 truncate font-mono">{table.name}</ProjectText>
                      <ProjectText className="shrink-0 text-muted-foreground">{table.columns.length}</ProjectText>
                    </Button>
                  ))}
                </ProjectStack>
              </ScrollArea>
            </ProjectStack>
          </PopoverContent>
        </Popover>

        <Separator orientation="vertical" className="my-1.5 data-[orientation=vertical]:h-auto" />

        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          disabled={pending || readOnly}
          aria-label={t('dbdesign.databases.addTitle')}
          title={t('dbdesign.databases.addTitle')}
          onClick={onAdd}
        >
          <Plus aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8"
          disabled={pending || readOnly}
          aria-label={t('dbdesign.databases.edit', { name: current.name })}
          title={t('dbdesign.databases.edit', { name: current.name })}
          onClick={() => onEdit(current)}
        >
          <Pencil aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-8 hover:text-destructive"
          disabled={pending || readOnly || lastOne}
          aria-label={t('dbdesign.databases.delete', { name: current.name })}
          title={lastOne ? t('dbdesign.databases.lastOne') : t('dbdesign.databases.delete', { name: current.name })}
          onClick={() => onDelete(current)}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </ProjectRow>
      {!tablesOpen && (
        <ProjectText className="pl-1 text-xs text-muted-foreground">
          {t('dbdesign.editor.searchHintBefore')}
          <ProjectText className="mx-1 rounded border border-border bg-card px-1 font-mono text-xs">/</ProjectText>
          {t('dbdesign.editor.searchHintAfter')}
        </ProjectText>
      )}
    </ProjectStack>
  )
}
