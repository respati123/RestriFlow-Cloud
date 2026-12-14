// Parses the markdown the kit's files use into blocks: headings, paragraphs, lists, and fenced code, with `code` and **bold** inline.
// Text stays text. Nothing here produces HTML, so a file cannot inject markup.

export type MarkdownInline = { kind: 'text' | 'code' | 'strong'; text: string }

export type MarkdownBlock =
  | { kind: 'heading'; level: 2 | 3 | 4; inline: MarkdownInline[] }
  | { kind: 'paragraph'; inline: MarkdownInline[] }
  | { kind: 'list'; ordered: boolean; items: MarkdownInline[][] }
  | { kind: 'code'; text: string }

// Splits the frontmatter that opens a SKILL.md (`key: value` lines between two `---`) from the body.
export function splitFrontmatter(text: string): { meta: Array<[string, string]>; body: string } {
  const lines = text.split('\n')
  if (lines[0] !== '---') return { meta: [], body: text }
  const end = lines.indexOf('---', 1)
  if (end < 0) return { meta: [], body: text }
  const meta = lines.slice(1, end).flatMap((line): Array<[string, string]> => {
    const match = line.match(/^([\w-]+):\s*(.*)$/)
    return match ? [[match[1], match[2].replace(/^"(.*)"$/, '$1')]] : []
  })
  return { meta, body: lines.slice(end + 1).join('\n') }
}

export function parseInline(text: string): MarkdownInline[] {
  return text
    .split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/)
    .filter((part) => part !== '')
    .map((part): MarkdownInline => {
      if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) return { kind: 'code', text: part.slice(1, -1) }
      if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) return { kind: 'strong', text: part.slice(2, -2) }
      return { kind: 'text', text: part }
    })
}

const LIST_ITEM = /^\s*([-*]|\d+\.)\s+(.*)$/
const HEADING = /^(#{1,6})\s+(.*)$/

export function parseMarkdown(text: string): MarkdownBlock[] {
  const lines = text.split('\n')
  const blocks: MarkdownBlock[] = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (line.trim() === '') {
      index++
      continue
    }
    if (line.startsWith('```')) {
      const code: string[] = []
      index++
      while (index < lines.length && !lines[index].startsWith('```')) code.push(lines[index++])
      index++
      blocks.push({ kind: 'code', text: code.join('\n') })
      continue
    }
    const heading = line.match(HEADING)
    if (heading) {
      // The page title is the level-one heading, so a file's `#` becomes level two.
      const level = heading[1].length <= 1 ? 2 : heading[1].length === 2 ? 3 : 4
      blocks.push({ kind: 'heading', level, inline: parseInline(heading[2]) })
      index++
      continue
    }
    const item = line.match(LIST_ITEM)
    if (item) {
      const ordered = /\d/.test(item[1])
      const items: MarkdownInline[][] = []
      while (index < lines.length) {
        const next = lines[index].match(LIST_ITEM)
        if (!next) break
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
      !lines[index].startsWith('```')
    ) {
      paragraph.push(lines[index++])
    }
    blocks.push({ kind: 'paragraph', inline: parseInline(paragraph.join(' ')) })
  }
  return blocks
}
