import { lazy, type ReactNode, Suspense } from 'react'
import { MarkdownPreview } from './markdown-preview'
import { Textarea } from './textarea'

export type MarkdownEditorLabels = Record<
  | 'text'
  | 'placeholder'
  | 'toolbar'
  | 'heading'
  | 'subheading'
  | 'bold'
  | 'italic'
  | 'code'
  | 'bulletList'
  | 'orderedList'
  | 'taskList'
  | 'codeBlock'
  | 'link'
  | 'image'
  | 'table'
  | 'addRow'
  | 'addColumn'
  | 'deleteRow'
  | 'deleteColumn'
  | 'deleteTable'
  | 'undo'
  | 'redo'
  | 'url'
  | 'urlInvalid'
  | 'alt'
  | 'apply'
  | 'remove',
  string
>

export interface MarkdownEditorProps {
  value: string
  onChange: (value: string) => void
  labels: MarkdownEditorLabels
  describedBy?: string
  'data-testid'?: string
}

// The editor is large, so it loads when a document is opened. When it cannot load, after a deploy for example, the
// Markdown stays readable and editable as plain text.
const Editor = lazy(() =>
  import('./markdown-editor').then(
    (module) => ({ default: module.MarkdownEditor }),
    () => ({ default: PlainEditor }),
  ),
)
const Reader = lazy(() =>
  import('./markdown-editor').then(
    (module) => ({ default: module.MarkdownDocument }),
    () => ({ default: PlainReader }),
  ),
)

export function PlainEditor({ value, onChange, labels, describedBy, ...props }: MarkdownEditorProps) {
  return (
    <Textarea
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={labels.placeholder}
      aria-label={labels.text}
      aria-describedby={describedBy}
      className="min-h-96 font-mono"
      {...props}
    />
  )
}

function PlainReader({ value, ...props }: { value: string; 'data-testid'?: string }) {
  return (
    <div {...props}>
      <MarkdownPreview text={value} className="whitespace-pre-line break-words" />
    </div>
  )
}

export function MarkdownField({ fallback, ...props }: MarkdownEditorProps & { fallback: ReactNode }) {
  return (
    <Suspense fallback={fallback}>
      <Editor {...props} />
    </Suspense>
  )
}

export function MarkdownReader({ fallback, value, ...props }: { value: string; fallback: ReactNode; 'data-testid'?: string }) {
  return (
    <Suspense fallback={fallback}>
      <Reader key={value} value={value} {...props} />
    </Suspense>
  )
}
