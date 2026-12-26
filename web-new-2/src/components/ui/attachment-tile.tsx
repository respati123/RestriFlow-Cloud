import { cn } from 'cn'
import { File, FileArchive, FileImage, FileSpreadsheet, FileText, X } from 'lucide-react'
import type * as React from 'react'
import { type Tone, toneText } from '@/components/ui/tone'

// The icon and tone of a file, read from its extension.
function fileKind(name: string): { icon: typeof File; tone: Tone } {
  const extension = name.split('.').pop()?.toLowerCase() ?? ''
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ai', 'fig', 'psd'].includes(extension)) return { icon: FileImage, tone: 'violet' }
  if (['pdf'].includes(extension)) return { icon: FileText, tone: 'red' }
  if (['doc', 'docx', 'md', 'txt', 'rtf'].includes(extension)) return { icon: FileText, tone: 'blue' }
  if (['xls', 'xlsx', 'csv'].includes(extension)) return { icon: FileSpreadsheet, tone: 'green' }
  if (['zip', 'rar', '7z', 'gz', 'tar'].includes(extension)) return { icon: FileArchive, tone: 'amber' }
  return { icon: File, tone: 'slate' }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// One attached file: its type icon, name, size and a short status such as "Download" or "Uploading…".
function AttachmentTile({
  name,
  size,
  meta,
  downloadHref,
  downloadLabel,
  onRemove,
  removeLabel,
  removing = false,
  className,
  'data-testid': testId,
}: {
  name: string
  size: number
  meta?: React.ReactNode
  downloadHref?: string
  downloadLabel?: string
  onRemove?: () => void
  removeLabel?: string
  removing?: boolean
  className?: string
  'data-testid'?: string
}) {
  const { icon: Icon, tone } = fileKind(name)
  return (
    <div
      data-slot="attachment-tile"
      data-testid={testId}
      className={cn('group/attachment flex w-56 min-w-0 items-center gap-2 rounded-lg border border-border bg-card px-3 py-2', className)}
    >
      <Icon className={cn('size-6 shrink-0', toneText[tone])} aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium text-foreground" title={name}>
          {name}
        </span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          {formatBytes(size)}
          {(meta || downloadHref) && <span aria-hidden>·</span>}
          {downloadHref ? (
            <a
              href={downloadHref}
              target="_blank"
              rel="noopener noreferrer"
              download={name}
              className="text-primary underline-offset-2 hover:underline"
            >
              {downloadLabel ?? 'Download'}
            </a>
          ) : (
            meta
          )}
        </span>
      </div>
      {onRemove && (
        <button
          type="button"
          disabled={removing}
          onClick={onRemove}
          aria-label={removeLabel}
          className="inline-flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground opacity-0 outline-none transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-40 group-hover/attachment:opacity-100"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}

export { AttachmentTile, formatBytes }
