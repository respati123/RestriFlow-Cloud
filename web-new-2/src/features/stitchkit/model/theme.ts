// Copied from restri-ui/src/render/theme.ts. Keep the two in step.
import type { Tokens } from './node'

const isAlias = (v: string) => v.startsWith('@')
const key = (k: string) => k.replace(/[^a-zA-Z0-9-]/g, '-')
const value = (v: string) => v.replace(/[;{}<>]/g, '')

/** Nilai CSS untuk warna: alias menjadi var() ke warna tujuan, sehingga ikut berubah di mode gelap. */
const colorValue = (v: string) => (isAlias(v) ? `var(--color-${key(v.slice(1))})` : value(v))

/**
 * Design token → blok `@theme` Tailwind v4, ditambah override mode gelap.
 * Mode gelap hanya mengganti variabel warna pada `:root[data-theme="dark"]`, sehingga kelas node tidak berubah.
 * Dengan defaultMode "dark", root juga gelap sampai pengguna memilih terang (`data-theme="light"`).
 */
export function themeCss(tokens: Tokens): string {
  const lines: string[] = []
  for (const [k, v] of Object.entries(tokens.colors ?? {})) lines.push(`  --color-${key(k)}: ${colorValue(v)};`)
  for (const [k, v] of Object.entries(tokens.fonts ?? {})) lines.push(`  --font-${key(k)}: ${value(v)};`)
  for (const [k, v] of Object.entries(tokens.radius ?? {})) lines.push(`  --radius-${key(k)}: ${value(v)};`)
  for (const [k, v] of Object.entries(tokens.spacing ?? {})) lines.push(`  --spacing-${key(k)}: ${value(v)};`)
  for (const [k, v] of Object.entries(tokens.shadow ?? {})) lines.push(`  --shadow-${key(k)}: ${value(v)};`)
  for (const [k, t] of Object.entries(tokens.typography ?? {})) {
    lines.push(`  --text-${key(k)}: ${value(t.size)};`)
    if (t.lineHeight) lines.push(`  --text-${key(k)}--line-height: ${value(t.lineHeight)};`)
    if (t.weight !== undefined) lines.push(`  --text-${key(k)}--font-weight: ${value(String(t.weight))};`)
  }
  const theme = lines.length ? `@theme {\n${lines.join('\n')}\n}` : ''

  const dark = tokens.modes?.dark?.colors ?? {}
  const darkLines = Object.entries(dark).map(([k, v]) => `  --color-${key(k)}: ${colorValue(v)};`)
  if (!darkLines.length) return theme
  const blocks = [theme, `:root[data-theme="dark"] {\n${darkLines.join('\n')}\n}`]
  if (tokens.defaultMode === 'dark') {
    // Dengan data-theme="light", variabel dari @theme (mode terang) sudah berlaku.
    blocks.push(`:root:not([data-theme="light"]) {\n${darkLines.join('\n')}\n}`)
  }
  return blocks.filter(Boolean).join('\n\n')
}
