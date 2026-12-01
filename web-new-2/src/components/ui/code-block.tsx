import { cn } from 'cn'
import { Check, Copy } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'

// A block of code with a copy button. The labels come from the caller, so the block can be used in any language.
export function CodeBlock({
  code,
  copyLabel,
  copiedLabel,
  className,
  testId,
}: {
  code: string
  copyLabel: string
  copiedLabel: string
  className?: string
  testId?: string
}) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    await navigator.clipboard.writeText(code)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className={cn('relative overflow-hidden rounded-md border border-border bg-secondary', className)}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="absolute top-2 right-2 h-8 gap-1.5 px-2 text-xs/4"
        onClick={() => void copy()}
        data-testid={testId ? `${testId}-copy` : undefined}
      >
        {copied ? <Check aria-hidden="true" className="size-3.5" /> : <Copy aria-hidden="true" className="size-3.5" />}
        {copied ? copiedLabel : copyLabel}
      </Button>
      <pre data-testid={testId} className="max-h-96 overflow-auto px-4 py-4 pr-28 font-mono text-xs/5 whitespace-pre text-foreground">
        {code}
      </pre>
    </div>
  )
}
