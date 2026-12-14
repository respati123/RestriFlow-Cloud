import { createHash } from 'node:crypto'
import { bundleFor, type KitItemRow, type KitRole } from '@/models/kit-item'

export interface RoleVersion {
  version: number
  hash: string
}

// What a role's install writes, plus the picked stacks' rules/references so stack edits also advance version hashes.
export function bundleContent(items: KitItemRow[], role: KitRole, stacks: KitItemRow[] = []): string {
  const content = bundleFor(items, role).map(({ kind, name, description, uses, steps, files }) => ({
    kind,
    name,
    description,
    uses,
    steps,
    files: Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b))),
  }))
  const stackContent = stacks
    .filter((stack) => stack.kind === 'stack' && stack.appliesTo.includes(role))
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(({ name, files }) => ({
      name,
      files: Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b))),
    }))
  return JSON.stringify(stackContent.length > 0 ? { content, stacks: stackContent } : content)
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
