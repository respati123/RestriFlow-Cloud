export interface DocEntry {
  label: string
  value: string
}

export interface ParsedDocumentation {
  lead: string | null
  entries: DocEntry[]
  paragraphs: string[]
}

function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .trim()
}

const LABELED_LINE = /^\*\*([^*\n]+?):?\*\*:?\s*(.+)$/

export function parseDocumentation(raw: string): ParsedDocumentation {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  let lead: string | null = null
  const entries: DocEntry[] = []
  const paragraphs: string[] = []

  for (const line of lines) {
    const match = line.match(LABELED_LINE)
    if (match) {
      const label = match[1].replace(/:$/, '').trim()
      const value = stripInlineMarkdown(match[2])
      if (!lead && /^(tujuan|purpose|summary|overview)$/i.test(label)) {
        lead = value
      } else {
        entries.push({ label, value })
      }
      continue
    }
    paragraphs.push(stripInlineMarkdown(line.replace(/^[-*]\s+/, '• ')))
  }

  return { lead, entries, paragraphs }
}
