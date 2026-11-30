import { cn } from 'cn'
import type { ReactNode } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

export interface DataColumn<Row> {
  key: string
  header: ReactNode
  cell: (row: Row) => ReactNode
  align?: 'start' | 'end'
  className?: string
}

// One table look for the whole portal: a quiet header with a rule under it, rows separated by a 1px rule, and no zebra or hover fill.
// Cells that show two lines (a name and a detail) use DataCellText.
export function DataTable<Row>({
  columns,
  rows,
  getRowKey,
  getRowTestId,
  className,
  testId,
}: {
  columns: Array<DataColumn<Row>>
  rows: Row[]
  getRowKey: (row: Row) => string
  getRowTestId?: (row: Row) => string
  className?: string
  testId?: string
}) {
  return (
    <Table className={className} data-testid={testId}>
      <TableHeader>
        <TableRow className="border-border hover:bg-transparent">
          {columns.map((column) => (
            <TableHead
              key={column.key}
              className={cn('h-10 text-sm font-medium text-foreground', column.align === 'end' && 'text-right', column.className)}
            >
              {column.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={getRowKey(row)} className="hover:bg-transparent" data-testid={getRowTestId?.(row)}>
            {columns.map((column) => (
              <TableCell
                key={column.key}
                className={cn('whitespace-normal py-3 align-middle', column.align === 'end' && 'text-right', column.className)}
              >
                {column.cell(row)}
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

// A name on the first line and a quieter detail under it.
export function DataCellText({ title, detail, mono }: { title: ReactNode; detail?: ReactNode; mono?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className={cn('min-w-0 text-sm/5 font-medium break-all text-foreground', mono && 'font-mono')}>{title}</div>
      {detail && <div className="text-xs/4 text-muted-foreground">{detail}</div>}
    </div>
  )
}
