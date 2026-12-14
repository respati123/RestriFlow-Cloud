import { strToU8, zipSync } from 'fflate'

// The roles with a tab. common has no tab of its own: its rules are shown on every tab and installed with each role.
export const KIT_ROLES = ['pm', 'tech_lead', 'backend', 'frontend', 'mobile', 'qa', 'ui_ux', 'devops'] as const
export type KitRole = (typeof KIT_ROLES)[number] | 'common'
export const STACK_ROLES = ['backend', 'frontend', 'mobile'] as const
export function isStackRole(role: KitRole): boolean {
  return (STACK_ROLES as readonly string[]).includes(role)
}
export type KitKind = 'role' | 'skill' | 'workflow'
export type KitSource = 'global' | 'override' | 'workspace'
export type KitLayout = 'claude' | 'agents'
// null is the app defaults, shown to the admin; a workspace id is that workspace's kit.
export type KitScope = string | null

export interface KitStep {
  title: string
  skill?: string
  when?: string
  note?: string
  gate?: boolean
}

export interface KitItem {
  kind: KitKind
  role: KitRole
  name: string
  description: string
  uses: string[]
  steps: KitStep[]
  files: Record<string, string>
  source?: KitSource
  updatedAt?: string
  // Set on a workspace owner's draft that differs from what is published.
  pending?: boolean
}

const ROOT: Record<KitLayout, string> = { claude: '.claude', agents: '.agents' }

// The files one role installs, by their path in the project. The CLI installs the same paths.
export function kitEntries(items: KitItem[], layout: KitLayout): Record<string, string> {
  const root = ROOT[layout]
  const entries: Record<string, string> = {}
  for (const item of items) {
    if (item.kind === 'role') {
      if (item.role === 'common') entries[`${root}/rules/restriflow/common.md`] = item.files['rules.md'] ?? ''
      else {
        if (item.files['AGENTS.md'] !== undefined) entries[`${root}/rules/restriflow/${item.role}-agent.md`] = item.files['AGENTS.md']
        entries[`${root}/rules/restriflow/${item.role}.md`] = item.files['rules.md'] ?? ''
        for (const [path, text] of Object.entries(item.files)) {
          if (path.startsWith('rules/')) entries[`${root}/rules/restriflow/${item.role}/${path.slice('rules/'.length)}`] = text
        }
      }
      continue
    }
    for (const [path, text] of Object.entries(item.files)) entries[`${root}/skills/${item.name}/${path}`] = text
  }
  return entries
}

export function kitZip(items: KitItem[], layout: KitLayout): Uint8Array<ArrayBuffer> {
  const files = Object.fromEntries(Object.entries(kitEntries(items, layout)).map(([path, text]) => [path, strToU8(text)]))
  return zipSync(files, { level: 6 })
}

export interface KitStack {
  name: string
  files: Record<string, string>
}

// A picked stack's files as the tree shows them. They are not installed: kitZip and the CLI take role items only.
export function kitStackEntries(stacks: KitStack[], layout: KitLayout): Record<string, string> {
  const entries: Record<string, string> = {}
  for (const stack of stacks) {
    for (const [path, text] of Object.entries(stack.files)) entries[`${ROOT[layout]}/restriflow/stacks/${stack.name}/${path}`] = text
  }
  return entries
}

export function installCommand(workspaceId: string, role: string, layout: KitLayout): string {
  return `restriflow kit install ${role} --workspace ${workspaceId} --layout ${layout}`
}

export interface KitFileMeta {
  pending: boolean
  override: boolean
  // The stacks named in the file's `## Stacks` pointer or legacy `## Stack: <name>` headings.
  stacks: string[]
}

function pointedStacks(text: string): string[] {
  const inline = [...text.matchAll(/^## Stack: (.+)$/gm)].map((match) => match[1])
  const pointerMatch = text.match(/^## Stacks\n\n[^\n]+\): ([^.\n]+)\./m)
  const pointed = pointerMatch
    ? pointerMatch[1]
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean)
    : []
  return [...new Set([...inline, ...pointed])]
}

// What is true about each installed file: a draft the owner has not published, an override of the default, and the stacks named in it.
export function kitFileMeta(items: KitItem[], layout: KitLayout = 'claude'): Record<string, KitFileMeta> {
  const entries = kitEntries(items, layout)
  const meta: Record<string, KitFileMeta> = {}
  for (const item of items) {
    for (const path of Object.keys(kitEntries([item], layout))) {
      meta[path] = {
        pending: item.pending === true,
        override: item.source === 'override',
        stacks: pointedStacks(entries[path] ?? ''),
      }
    }
  }
  return meta
}

export interface DiffLine {
  id: number
  type: 'same' | 'add' | 'remove'
  text: string
}

// shortcut: a plain longest-common-subsequence table, fine for kit files of a few thousand lines, a diff library above that
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split('\n')
  const b = after.split('\n')
  const common = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i][j] = a[i] === b[j] ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1])
    }
  }
  const lines: Array<Omit<DiffLine, 'id'>> = []
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      lines.push({ type: 'same', text: a[i] })
      i++
      j++
    } else if (common[i + 1][j] >= common[i][j + 1]) {
      lines.push({ type: 'remove', text: a[i++] })
    } else {
      lines.push({ type: 'add', text: b[j++] })
    }
  }
  while (i < a.length) lines.push({ type: 'remove', text: a[i++] })
  while (j < b.length) lines.push({ type: 'add', text: b[j++] })
  // The id is the line's place in the diff, so a list can key its rows.
  return lines.map((line, id) => ({ id, ...line }))
}

// The paths whose text differs between two sets of files, including a file present on one side only.
export function changedPaths(before: Record<string, string>, after: Record<string, string>): string[] {
  const paths = new Set([...Object.keys(before), ...Object.keys(after)])
  return [...paths].filter((path) => before[path] !== after[path]).sort()
}

// A role's or a skill's files under one key each, such as backend/rules.md, so two items can share a file name.
export function bundleFiles(items: KitItem[]): Record<string, string> {
  const files: Record<string, string> = {}
  for (const item of items) for (const [path, text] of Object.entries(item.files)) files[`${item.name}/${path}`] = text
  return files
}
