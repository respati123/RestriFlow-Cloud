// Parses markdown into safe React-renderable blocks: headings, paragraphs, lists, blockquotes, tables, horizontal rules, and fenced code.
// Text stays text. Nothing here produces raw HTML, so user-supplied docs cannot inject markup.

export type MarkdownInline = { kind: 'text' | 'code' | 'strong' | 'em'; text: string } | { kind: 'link'; text: string; href: string }

export type MarkdownBlock =
  | { kind: 'heading'; level: 2 | 3 | 4; inline: MarkdownInline[] }
  | { kind: 'paragraph'; inline: MarkdownInline[] }
  | { kind: 'list'; ordered: boolean; items: MarkdownInline[][] }
  | { kind: 'code'; text: string; language?: string }
  | { kind: 'blockquote'; inline: MarkdownInline[] }
  | { kind: 'hr' }
  | { kind: 'table'; headers: MarkdownInline[][]; rows: MarkdownInline[][][] }

// Splits the frontmatter that opens a SKILL.md (`key: value` lines between two `---`) from the body.
export function splitFrontmatter(text: string): { meta: Array<[string, string]>; body: string } {
  const normalized = text.replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  if (lines[0] !== '---') return { meta: [], body: normalized }
  const end = lines.indexOf('---', 1)
  if (end < 0) return { meta: [], body: normalized }
  const meta = lines.slice(1, end).flatMap((line): Array<[string, string]> => {
    const match = line.match(/^([\w-]+):\s*(.*)$/)
    return match ? [[match[1], match[2].replace(/^"(.*)"$/, '$1')]] : []
  })
  return { meta, body: lines.slice(end + 1).join('\n') }
}

// The addresses a person may link to or show an image from.
export const SAFE_URL = /^(?:https?:\/\/|mailto:|\/(?!\/))/i

// Plain text that was written as Markdown, as an agent or another editor hands it over.
export function looksLikeMarkdown(text: string): boolean {
  return /^(?:#{1,6}\s|\s*[-*+]\s|\s*\d+\.\s|>\s|```|\|.+\|)/m.test(text) || /\*\*[^*\n]+\*\*|\[[^\]\n]+\]\([^)\n]+\)/.test(text)
}

const SAFE_HREF = /^(?:https?:\/\/|\/)/i
const INLINE_TOKEN = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)\n]+\)|(?<!\*)\*[^*]+\*(?!\*))/

export function parseInline(text: string): MarkdownInline[] {
  const parts = text
    .split(INLINE_TOKEN)
    .filter((part) => part !== '')
    .map((part): MarkdownInline => {
      if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) return { kind: 'code', text: part.slice(1, -1) }
      if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) return { kind: 'strong', text: part.slice(2, -2) }
      if (part.length > 2 && part.startsWith('*') && part.endsWith('*')) return { kind: 'em', text: part.slice(1, -1) }
      if (part.startsWith('[') && part.endsWith(')')) {
        const match = part.match(/^\[([^\]\n]+)\]\(([^)\n]+)\)$/)
        if (match && SAFE_HREF.test(match[2].trim())) return { kind: 'link', text: match[1], href: match[2].trim() }
      }
      return { kind: 'text', text: part }
    })

  const merged: MarkdownInline[] = []
  for (const part of parts) {
    const prev = merged[merged.length - 1]
    if (part.kind === 'text' && prev?.kind === 'text') prev.text += part.text
    else merged.push(part)
  }
  return merged
}

const FENCE = /^\s*```([^\s`]*)\s*$/
const LIST_ITEM = /^\s*([-*+•]|\d+\.)\s+(.*)$/
const HEADING = /^\s*(#{1,6})\s+(.*)$/
const BLOCKQUOTE = /^\s*>\s?(.*)$/
const HORIZONTAL_RULE = /^\s*(?:---+|\*\*\*+|___+)\s*$/
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}:?(?:\s*\|\s*:?-{3,}:?)*\s*\|?\s*$/

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '')
  return trimmed.split('|').map((cell) => cell.trim())
}

function isTableStart(lines: string[], index: number): boolean {
  if (index + 1 >= lines.length) return false
  return lines[index].includes('|') && TABLE_SEPARATOR.test(lines[index + 1])
}

export function parseMarkdown(text: string): MarkdownBlock[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const blocks: MarkdownBlock[] = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (line.trim() === '') {
      index++
      continue
    }
    const fence = line.match(FENCE)
    if (fence) {
      const language = fence[1]?.trim().toLowerCase() || undefined
      const code: string[] = []
      index++
      while (index < lines.length && !FENCE.test(lines[index])) code.push(lines[index++])
      index++
      blocks.push(language ? { kind: 'code', text: code.join('\n'), language } : { kind: 'code', text: code.join('\n') })
      continue
    }
    if (HORIZONTAL_RULE.test(line)) {
      blocks.push({ kind: 'hr' })
      index++
      continue
    }
    const heading = line.match(HEADING)
    if (heading) {
      // The page title is the level-one heading, so a file's `#` becomes level two.
      const level = heading[1].length <= 1 ? 2 : heading[1].length === 2 ? 3 : 4
      blocks.push({ kind: 'heading', level, inline: parseInline(heading[2].trim()) })
      index++
      continue
    }
    if (isTableStart(lines, index)) {
      const headers = splitTableRow(lines[index]).map((cell) => parseInline(cell))
      index += 2
      const rows: MarkdownInline[][][] = []
      while (index < lines.length && lines[index].trim() !== '' && lines[index].includes('|') && !FENCE.test(lines[index])) {
        rows.push(splitTableRow(lines[index]).map((cell) => parseInline(cell)))
        index++
      }
      blocks.push({ kind: 'table', headers, rows })
      continue
    }
    const quote = line.match(BLOCKQUOTE)
    if (quote) {
      const quoteLines: string[] = []
      while (index < lines.length) {
        const next = lines[index].match(BLOCKQUOTE)
        if (!next) break
        quoteLines.push(next[1])
        index++
      }
      blocks.push({ kind: 'blockquote', inline: parseInline(quoteLines.join(' ')) })
      continue
    }
    const item = line.match(LIST_ITEM)
    if (item) {
      const ordered = /\d/.test(item[1])
      const items: MarkdownInline[][] = []
      while (index < lines.length) {
        const next = lines[index].match(LIST_ITEM)
        if (!next || /\d/.test(next[1]) !== ordered) break
        items.push(parseInline(next[2]))
        index++
      }
      blocks.push({ kind: 'list', ordered, items })
      continue
    }
    const paragraph: string[] = []
    while (
      index < lines.length &&
      lines[index].trim() !== '' &&
      !HEADING.test(lines[index]) &&
      !LIST_ITEM.test(lines[index]) &&
      !FENCE.test(lines[index]) &&
      !BLOCKQUOTE.test(lines[index]) &&
      !HORIZONTAL_RULE.test(lines[index]) &&
      !isTableStart(lines, index)
    ) {
      paragraph.push(lines[index++])
    }
    blocks.push({ kind: 'paragraph', inline: parseInline(paragraph.join('\n')) })
  }
  return blocks
}
