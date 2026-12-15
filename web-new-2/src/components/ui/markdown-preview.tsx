import { cn } from 'cn'
import { CodeBlock } from './code-block'
import { type MarkdownBlock, type MarkdownInline, parseMarkdown } from './markdown'

// The rendered view of a markdown document. The parent scrolls; this only lays out the text.
export function MarkdownPreview({
  text,
  className,
  copyLabel = 'Copy',
  copiedLabel = 'Copied',
}: {
  text: string
  className?: string
  copyLabel?: string
  copiedLabel?: string
}) {
  return (
    <div className={cn('flex flex-col gap-2.5 text-sm/6 text-foreground/90', className)}>
      {parseMarkdown(text).map((block, index) => renderBlock(block, index, copyLabel, copiedLabel))}
    </div>
  )
}

function renderBlock(block: MarkdownBlock, index: number, copyLabel: string, copiedLabel: string) {
  if (block.kind === 'heading') {
    if (block.level === 2) {
      return (
        <h2 key={index} className="mt-2 border-b border-border/70 pb-1 text-base/6 font-semibold tracking-tight text-foreground first:mt-0">
          {renderInline(block.inline)}
        </h2>
      )
    }
    if (block.level === 3) {
      return (
        <h3 key={index} className="mt-2 text-sm/6 font-semibold text-foreground first:mt-0">
          {renderInline(block.inline)}
        </h3>
      )
    }
    return (
      <h4 key={index} className="mt-2 text-sm/5 font-semibold text-foreground first:mt-0">
        {renderInline(block.inline)}
      </h4>
    )
  }
  if (block.kind === 'paragraph') {
    return (
      <p key={index} className="break-words">
        {renderInline(block.inline)}
      </p>
    )
  }
  if (block.kind === 'hr') {
    return <hr key={index} className="my-1 border-border" />
  }
  if (block.kind === 'blockquote') {
    return (
      <blockquote key={index} className="rounded-r-sm border-l-2 border-primary/50 bg-muted/40 py-1.5 pl-3 text-sm/6 text-muted-foreground">
        {renderInline(block.inline)}
      </blockquote>
    )
  }
  if (block.kind === 'code') {
    return <CodeBlock key={index} code={block.text} language={block.language} copyLabel={copyLabel} copiedLabel={copiedLabel} />
  }
  if (block.kind === 'table') {
    return (
      <div key={index} className="overflow-x-auto rounded-md border border-border bg-background">
        <table className="w-full border-collapse text-left text-xs/5">
          <thead className="border-b border-border bg-muted/50 text-foreground">
            <tr>
              {block.headers.map((header, cellIndex) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: markdown table columns are static and never reorder
                <th key={cellIndex} className="px-3 py-2 font-semibold">
                  {renderInline(header)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {block.rows.map((row, rowIndex) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: markdown table rows are static and never reorder
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: markdown table cells are static and never reorder
                  <td key={cellIndex} className="px-3 py-2 align-top break-words">
                    {renderInline(cell)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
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
    if (part.kind === 'code') {
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: markdown inline segments are static and never reorder
        <code key={index} className="rounded-sm border border-border/70 bg-muted px-1 py-0.5 font-mono text-xs/4 text-foreground">
          {part.text}
        </code>
      )
    }
    if (part.kind === 'strong') {
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: markdown inline segments are static and never reorder
        <strong key={index} className="font-semibold text-foreground">
          {part.text}
        </strong>
      )
    }
    if (part.kind === 'em') {
      return (
        // biome-ignore lint/suspicious/noArrayIndexKey: markdown inline segments are static and never reorder
        <em key={index} className="italic">
          {part.text}
        </em>
      )
    }
    if (part.kind === 'link') {
      return (
        <a
          // biome-ignore lint/suspicious/noArrayIndexKey: markdown inline segments are static and never reorder
          key={index}
          href={part.href}
          target="_blank"
          rel="noreferrer noopener"
          className="font-medium text-primary underline underline-offset-4 hover:text-primary/80"
        >
          {part.text}
        </a>
      )
    }
    // biome-ignore lint/suspicious/noArrayIndexKey: markdown inline segments are static and never reorder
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
