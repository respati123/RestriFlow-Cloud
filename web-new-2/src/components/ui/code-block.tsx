import { cn } from 'cn'
import { Check, Copy } from 'lucide-react'
import { type ReactNode, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { toneText } from './tone'

const JSON_TOKEN = /("(?:\\u[0-9a-fA-F]{4}|\\[^u]|[^\\"])*"(?:\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\],:])/g

function looksLikeJson(code: string, language?: string): boolean {
  const lang = language?.trim().toLowerCase()
  if (lang === 'json' || lang === 'jsonc' || lang === 'application/json') return true
  if (lang && lang !== 'text' && lang !== 'plain') return false
  const trimmed = code.trim()
  return (trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))
}

function renderJsonHighlighted(code: string): ReactNode[] {
  const nodes: ReactNode[] = []
  let lastIndex = 0
  let tokenIndex = 0
  for (const match of code.matchAll(JSON_TOKEN)) {
    const start = match.index ?? 0
    if (start > lastIndex) nodes.push(code.slice(lastIndex, start))
    const raw = match[0]
    let className = 'text-foreground'
    if (raw.startsWith('"')) {
      if (raw.endsWith(':')) {
        const key = raw.slice(0, -1)
        nodes.push(
          <span key={`k-${tokenIndex}`} className={toneText.sky}>
            {key}
          </span>,
        )
        nodes.push(
          <span key={`c-${tokenIndex}`} className="text-muted-foreground">
            :
          </span>,
        )
        lastIndex = start + raw.length
        tokenIndex++
        continue
      }
      className = toneText.green
    } else if (raw === 'true' || raw === 'false') {
      className = toneText.violet
    } else if (raw === 'null') {
      className = 'text-muted-foreground italic'
    } else if (/^-?\d/.test(raw)) {
      className = toneText.amber
    } else {
      className = 'text-muted-foreground'
    }
    nodes.push(
      <span key={`t-${tokenIndex}`} className={className}>
        {raw}
      </span>,
    )
    lastIndex = start + raw.length
    tokenIndex++
  }
  if (lastIndex < code.length) nodes.push(code.slice(lastIndex))
  return nodes
}

// A block of code with optional language badge, lightweight JSON syntax highlighting, and a copy button.
export function CodeBlock({
  code,
  copyLabel,
  copiedLabel,
  language,
  className,
  testId,
}: {
  code: string
  copyLabel: string
  copiedLabel: string
  language?: string
  className?: string
  testId?: string
}) {
  const [copied, setCopied] = useState(false)
  const highlighted = useMemo(() => (looksLikeJson(code, language) ? renderJsonHighlighted(code) : null), [code, language])

  async function copy() {
    await navigator.clipboard?.writeText(code)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className={cn('relative overflow-hidden rounded-md border border-border bg-background', className)}>
      <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/40 px-3 py-1.5">
        <span className="font-mono text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{language || 'code'}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 cursor-pointer gap-1 px-2 text-xs/4 text-muted-foreground hover:text-foreground"
          onClick={() => void copy()}
          data-testid={testId ? `${testId}-copy` : undefined}
        >
          {copied ? <Check aria-hidden="true" className="size-3" /> : <Copy aria-hidden="true" className="size-3" />}
          {copied ? copiedLabel : copyLabel}
        </Button>
      </div>
      <pre data-testid={testId} className="max-h-96 overflow-auto px-3.5 py-3 font-mono text-xs/5 whitespace-pre text-foreground">
        <code>{highlighted ?? code}</code>
      </pre>
    </div>
  )
}
