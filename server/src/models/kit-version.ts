import { createHash } from 'node:crypto'
import { bundleFor, type KitItemRow, type KitRole } from '@/models/kit-item'

export interface RoleVersion {
  version: number
  hash: string
}

// What a role's install writes, as text. Who saved an item and when are left out, so saving the same text again keeps the version.
export function bundleContent(items: KitItemRow[], role: KitRole): string {
  const content = bundleFor(items, role).map(({ kind, name, description, uses, steps, files }) => ({
    kind,
    name,
    description,
    uses,
    steps,
    files: Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b))),
  }))
  return JSON.stringify(content)
}

export function contentHash(content: string): string {
  return createHash('sha256').update(content).digest('hex')
}

// The first publish is version 1. A publish that leaves the content as it was keeps the version.
export function nextVersion(previous: RoleVersion | undefined, hash: string): RoleVersion {
  if (!previous) return { version: 1, hash }
  if (previous.hash === hash) return previous
  return { version: previous.version + 1, hash }
}
