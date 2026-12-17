// Tailwind CSS for the canvas frames, compiled once in the editor instead of once per iframe. The compiler is
// cumulative: its output covers every class built so far for the same theme.
import type { NodeRow } from './node'

type Compiler = { build(candidates: string[]): string }

let cache: { theme: string; compiler: Promise<Compiler> } | null = null

function compilerFor(theme: string): Promise<Compiler> {
  if (cache?.theme === theme) return cache.compiler
  const compiler = (async () => {
    const [{ compile }, index] = await Promise.all([import('tailwindcss'), import('tailwindcss/index.css?raw')])
    return compile(`${index.default}\n${theme}`)
  })()
  cache = { theme, compiler }
  return compiler
}

// Classes the frame itself adds to elements, outside the nodes' own classes.
const SAFELIST = ['hidden', 'contents', 'cursor-pointer']

export function collectCandidates(nodeLists: Iterable<readonly Pick<NodeRow, 'class' | 'stateVariants'>[]>): string[] {
  const out = new Set(SAFELIST)
  const add = (cls: string | undefined) => {
    for (const c of (cls ?? '').split(/\s+/)) if (c) out.add(c)
  }
  for (const nodes of nodeLists) {
    for (const n of nodes) {
      add(n.class)
      for (const v of Object.values(n.stateVariants ?? {})) add(v?.class)
    }
  }
  return [...out].sort()
}

export async function buildFrameCss(theme: string, candidates: string[]): Promise<string> {
  return (await compilerFor(theme)).build(candidates)
}
