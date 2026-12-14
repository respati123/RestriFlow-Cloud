import { cn } from 'cn'
import { type MarkdownBlock, type MarkdownInline, parseMarkdown } from './markdown'

// The rendered view of a markdown file. The parent scrolls; this only lays out the text.
export function MarkdownPreview({ text, className }: { text: string; className?: string }) {
  return <div className={cn('flex flex-col gap-3 text-sm/6 text-foreground', className)}>{parseMarkdown(text).map(renderBlock)}</div>
}

function renderBlock(block: MarkdownBlock, index: number) {
  if (block.kind === 'heading') {
    const className = block.level === 2 ? 'text-base/6 font-medium' : 'text-sm/5 font-medium'
    if (block.level === 2)
      return (
        <h2 key={index} className={className}>
          {renderInline(block.inline)}
        </h2>
      )
    if (block.level === 3)
      return (
        <h3 key={index} className={className}>
          {renderInline(block.inline)}
        </h3>
      )
    return (
      <h4 key={index} className={className}>
        {renderInline(block.inline)}
      </h4>
    )
  }
  if (block.kind === 'paragraph') return <p key={index}>{renderInline(block.inline)}</p>
  if (block.kind === 'code') {
    return (
      <pre
        key={index}
        className="rounded-md border border-border bg-background p-3 font-mono text-sm/5 whitespace-pre-wrap wrap-anywhere text-foreground"
      >
        {block.text}
      </pre>
    )
  }
  // biome-ignore lint/suspicious/noArrayIndexKey: markdown blocks and list items are static and never reorder
  const items = block.items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item)}</li>)
  return block.ordered ? (
    <ol key={index} className="flex list-decimal flex-col gap-1 pl-5">
      {items}
    </ol>
  ) : (
    <ul key={index} className="flex list-disc flex-col gap-1 pl-5">
      {items}
    </ul>
  )
}

function renderInline(inline: MarkdownInline[]) {
  return inline.map((part, index) => {
    if (part.kind === 'code')
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: markdown blocks and list items are static and never reorder
        <code key={index} className="rounded-sm bg-accent px-1 font-mono text-xs/4 text-foreground">
          {part.text}
        </code>
      )
    if (part.kind === 'strong')
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: markdown blocks and list items are static and never reorder
        <strong key={index} className="font-medium">
          {part.text}
        </strong>
      )
    // biome-ignore lint/suspicious/noArrayIndexKey: markdown blocks and list items are static and never reorder
    return <span key={index}>{part.text}</span>
  })
}

// The frontmatter of a SKILL.md as a small table: its name and description, at a glance.
export function FrontmatterTable({ rows }: { rows: Array<[string, string]> }) {
  if (rows.length === 0) return null
  return (
    <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1 rounded-md border border-border bg-background p-3 text-sm/5">
      {rows.map(([key, value]) => (
        <div key={key} className="contents">
          <dt className="text-muted-foreground">{key}</dt>
          <dd className="min-w-0 wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
