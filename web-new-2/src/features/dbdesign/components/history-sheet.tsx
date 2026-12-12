import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { FieldDescription } from '@/components/ui/field'
import { ProjectStack, ProjectText } from '@/components/ui/project-layout'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { restoreOperation } from '../dbdesign.changes'
import type { HistoryChange, HistoryEntry, Table } from '../dbdesign.model'
import { useApplyDbdesignOperation, useDbdesignHistory } from '../dbdesign.queries'

// Which history is open: the whole table (no columnId) or one of its columns.
export interface HistoryTarget {
  columnId?: string
}

// The history of a table or a column in a side sheet, newest first. An editor can put a field back to its value before a
// change; that is saved as a new version, so the history keeps both.
export function HistorySheet({
  workspaceId,
  databaseId,
  table,
  target,
  version,
  canEdit,
  onClose,
}: {
  workspaceId: string
  databaseId: string
  table: Table
  target: HistoryTarget | null
  version: number | undefined
  canEdit: boolean
  onClose: () => void
}) {
  const { t } = useTranslation()
  const column = target?.columnId ? table.columns.find((item) => item.id === target.columnId) : undefined
  const history = useDbdesignHistory(workspaceId, table.id, target?.columnId, version, target !== null)
  const apply = useApplyDbdesignOperation(workspaceId)

  return (
    <Sheet
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) {
          apply.reset()
          onClose()
        }
      }}
    >
      <SheetContent className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="border-b pr-12">
          <SheetDescription className="text-xs/4">{t('dbdesign.history.title')}</SheetDescription>
          <SheetTitle className="font-mono text-base/6 wrap-anywhere">{column ? `${table.name}.${column.name}` : table.name}</SheetTitle>
        </SheetHeader>
        <ScrollArea className="min-h-0 flex-1" viewportClassName="[&>div]:block!">
          <ProjectStack className="gap-0 p-4">
            <ProjectText role="status" className="text-xs/4">
              {apply.isSuccess && <ProjectText className="text-success">{t('dbdesign.history.restored')}</ProjectText>}
              {apply.error && (
                <ProjectText className="text-destructive">
                  {t('dbdesign.history.restoreFailed', { message: apply.error.message })}
                </ProjectText>
              )}
            </ProjectText>
            {history.isPending && (
              <ProjectStack className="gap-3" aria-label={t('common.loading')}>
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-16 w-full" />
              </ProjectStack>
            )}
            {history.error && !history.data && <FieldDescription className="text-destructive">{history.error.message}</FieldDescription>}
            {history.data?.length === 0 && <FieldDescription>{t('dbdesign.history.empty')}</FieldDescription>}
            <ProjectStack role="list" className="gap-0">
              {history.data?.map((entry) => (
                <Entry
                  key={entry.version}
                  entry={entry}
                  showColumn={!column}
                  restoreOf={(change) => (canEdit ? restoreOperation(databaseId, table, change) : null)}
                  onRestore={(operation) => apply.mutate(operation)}
                  busy={apply.isPending}
                />
              ))}
            </ProjectStack>
          </ProjectStack>
        </ScrollArea>
      </SheetContent>
    </Sheet>
  )
}

function Entry({
  entry,
  showColumn,
  restoreOf,
  onRestore,
  busy,
}: {
  entry: HistoryEntry
  showColumn: boolean
  restoreOf: (change: HistoryChange) => ReturnType<typeof restoreOperation>
  onRestore: (operation: NonNullable<ReturnType<typeof restoreOperation>>) => void
  busy: boolean
}) {
  const { t, i18n } = useTranslation()
  const when = new Date(entry.createdAt).toLocaleString(i18n.language, { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <ProjectStack role="listitem" className="gap-2 border-t py-4 first:border-t-0">
      <ProjectText className="text-xs/4 text-muted-foreground">
        <ProjectText className="font-medium text-foreground">{entry.author ?? t('dbdesign.history.deletedAccount')}</ProjectText>
        {entry.via === 'mcp' && ` · ${t('dbdesign.history.viaMcp')}`} · {when} · v{entry.version}
      </ProjectText>
      {entry.changes.map((change, index) => {
        const operation = restoreOf(change)
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: changes of one saved version never reorder
          <ProjectStack key={index} className="items-start gap-1.5">
            <ProjectText className="text-sm/5">
              {t(`dbdesign.history.kind.${change.kind}`)} {fieldLabel(t, change.field)}
              {showColumn && change.columnName && change.field !== 'column' && (
                <ProjectText className="font-mono text-xs/4 text-muted-foreground"> · {change.columnName}</ProjectText>
              )}
              {change.field === 'column' && <ProjectText className="font-mono text-xs/4"> {change.columnName}</ProjectText>}
            </ProjectText>
            <ChangeValues change={change} />
            {operation && (
              <Button type="button" variant="outline" size="xs" disabled={busy} onClick={() => onRestore(operation)}>
                {t('dbdesign.history.restore')}
              </Button>
            )}
          </ProjectStack>
        )
      })}
    </ProjectStack>
  )
}

type Translate = ReturnType<typeof useTranslation>['t']

const fieldLabel = (t: Translate, field: string) => t(`dbdesign.history.fields.${field}`, { defaultValue: field })

// Values whose before and after mean something to a reader. Relations, indexes and checks only say that they changed.
const SHOWN_VALUES = new Set([
  'name',
  'type',
  'description',
  'nullable',
  'defaultValue',
  'primaryKey',
  'unique',
  'autoIncrement',
  'softDelete',
])

function ChangeValues({ change }: { change: HistoryChange }) {
  const { t } = useTranslation()
  const text = (value: unknown) => {
    if (typeof value === 'boolean') return value ? t('dbdesign.docs.yes') : t('dbdesign.docs.no')
    if (value === undefined || value === null || value === '') return t('dbdesign.history.emptyValue')
    return String(value)
  }
  if (change.field === 'column') {
    const columnType = (change.after ?? change.before) as { type?: string } | undefined
    return columnType?.type ? <ProjectText className="font-mono text-xs/4 text-muted-foreground">{columnType.type}</ProjectText> : null
  }
  if (change.kind !== 'changed' || !SHOWN_VALUES.has(change.field)) return null
  return (
    <ProjectStack className="w-full gap-1 rounded-md border bg-muted/40 px-3 py-2 text-xs/4 whitespace-pre-line wrap-anywhere">
      <ProjectText className="text-destructive line-through decoration-destructive/40">{text(change.before)}</ProjectText>
      <ProjectText className="text-success">{text(change.after)}</ProjectText>
    </ProjectStack>
  )
}
