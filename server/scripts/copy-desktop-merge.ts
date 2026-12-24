import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

// The tree merge belongs to the desktop app, and its copies here are not edited by hand:
// change it there, then run `bun scripts/copy-desktop-merge.ts`.
const files = ['lib/merge.ts', 'lib/merge.test.ts', 'lib/tree-order.ts', 'shared/models/api-node.model.ts']

export const desktopSource = new URL('../../../desktop/src/renderer/src/', import.meta.url)
const target = new URL('../shared/desktop/', import.meta.url)

export function copies(): { destination: URL; text: string }[] {
  return files.map((file) => ({
    destination: new URL(file, target),
    text: readFileSync(new URL(file, desktopSource), 'utf8')
      .replaceAll("from '@/", "from '@shared/desktop/")
      .replace("from 'vitest'", "from 'bun:test'"),
  }))
}

if (import.meta.main) {
  for (const { destination, text } of copies()) {
    mkdirSync(new URL('./', destination), { recursive: true })
    writeFileSync(destination, text)
  }
}
