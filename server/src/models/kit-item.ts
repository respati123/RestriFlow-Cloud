import { z } from 'zod'

// The kit: rules per role (a persona and its rules), skills, workflows, and stacks. A workflow is started by the person; a
// skill is used when the situation calls for it. A stack adds its rules to the rules of the roles it applies to.
export const KIT_ROLES = ['common', 'pm', 'tech_lead', 'backend', 'frontend', 'mobile', 'qa', 'ui_ux', 'devops'] as const
export type KitRole = (typeof KIT_ROLES)[number]
export const WORK_ROLES = KIT_ROLES.filter((role) => role !== 'common')
export const KIT_KINDS = ['role', 'skill', 'workflow', 'stack'] as const
export type KitKind = (typeof KIT_KINDS)[number]

// shortcut: one scope holds at most this many items, so one account cannot fill the table; raise it when a team outgrows the kit
export const MAX_KIT_ITEMS_PER_SCOPE = 300
const MAX_FILES = 40
const MAX_FILE_CHARS = 100_000
const MAX_TOTAL_CHARS = 400_000

export class KitInputError extends Error {}

export interface KitStep {
  title: string
  skill?: string
  when?: string
  note?: string
  gate?: boolean
}

export interface KitItemFields {
  kind: KitKind
  role: KitRole
  name: string
  description: string
  uses: string[]
  steps: KitStep[]
  // The roles a stack applies to. Other kinds leave it empty.
  appliesTo: KitRole[]
  files: Record<string, string>
}

export interface KitItemRow extends KitItemFields {
  updatedAt: Date
  updatedBy: string | null
}

export type KitSource = 'global' | 'workspace' | 'override'
export type WorkspaceKitItem = KitItemRow & { source: KitSource }

const slug = z
  .string()
  .max(64)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)

// Relative Markdown paths only: a segment never starts with a dot, so ".." and hidden files cannot appear.
const filePath = z
  .string()
  .max(120)
  .regex(/^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*\.md$/)

const filesSchema = z
  .record(filePath, z.string().max(MAX_FILE_CHARS))
  .refine((files) => Object.keys(files).length <= MAX_FILES, `a kit item holds at most ${MAX_FILES} files`)
  .refine((files) => Object.values(files).reduce((sum, text) => sum + text.length, 0) <= MAX_TOTAL_CHARS, 'the files of a kit item are too large together')

const appliesToSchema = z
  .array(z.enum(KIT_ROLES))
  .max(9)
  .refine((roles) => !roles.includes('common'), 'a stack applies to work roles, not to common')
  .refine((roles) => new Set(roles).size === roles.length, 'appliesTo lists a role twice')

const inputSchema = z.object({
  kind: z.enum(KIT_KINDS),
  role: z.enum(KIT_ROLES),
  name: z.string().max(64),
  files: filesSchema,
  appliesTo: appliesToSchema.optional(),
})

const stepSchema = z.object({
  title: z.string().trim().min(1).max(120),
  skill: slug.optional(),
  when: z.string().trim().max(200).optional(),
  note: z.string().trim().max(400).optional(),
  gate: z.boolean().optional(),
})

const skillHeader = z.object({ name: slug, description: z.string().trim().min(1).max(1024) })

const workflowHeader = z
  .object({
    name: slug,
    description: z.string().trim().min(1).max(1024),
    uses: z
      .array(slug)
      .max(20)
      .refine((uses) => new Set(uses).size === uses.length, 'uses lists a skill twice'),
    steps: z.array(stepSchema).min(1).max(20),
  })
  .refine((header) => header.steps.every((step) => !step.skill || header.uses.includes(step.skill)), 'a step names a skill that uses does not list')

const ROLE_FILES = ['AGENTS.md', 'rules.md']
// A work role may add its own always-loaded rules under rules/, one Markdown file each.
const RULE_FILE = /^rules\/[A-Za-z0-9_][A-Za-z0-9_.-]*\.md$/
// A stack may include on-demand reference files under references/, read via links from its rules.md.
const STACK_REF_FILE = /^references\/(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_][A-Za-z0-9_.-]*\.md$/

// The frontmatter of SKILL.md, read as YAML. Bad YAML is an input error, not a server error.
function headerOf(files: Record<string, string>): unknown {
  const text = files['SKILL.md']
  if (text === undefined) throw new KitInputError('SKILL.md is required')
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)
  if (!match) throw new KitInputError('SKILL.md needs a frontmatter block')
  try {
    return Bun.YAML.parse(match[1])
  } catch {
    throw new KitInputError('SKILL.md frontmatter is not valid YAML')
  }
}

function roleFields(role: KitRole, name: string, files: Record<string, string>): KitItemFields {
  if (name !== role) throw new KitInputError('a role item is named after its role')
  const extra = Object.keys(files).filter((path) => !ROLE_FILES.includes(path))
  if (extra.some((path) => !RULE_FILE.test(path) || role === 'common')) throw new KitInputError('a role item holds only AGENTS.md, rules.md, and rules/ files of a work role')
  if (files['rules.md'] === undefined) throw new KitInputError('rules.md is required')
  if (role !== 'common' && files['AGENTS.md'] === undefined) throw new KitInputError('AGENTS.md is required for a role')
  return { kind: 'role', role, name, description: '', uses: [], steps: [], appliesTo: [], files }
}

function skillFields(role: KitRole, name: string, files: Record<string, string>): KitItemFields {
  const header = skillHeader.safeParse(headerOf(files))
  if (!header.success || header.data.name !== name) throw new KitInputError('SKILL.md must name the same skill as its folder')
  return { kind: 'skill', role, name, description: header.data.description, uses: [], steps: [], appliesTo: [], files }
}

// A stack is written under common, since it belongs to no role. Its rules.md is what gets added to each role it applies to.
function stackFields(name: string, files: Record<string, string>, appliesTo: KitRole[]): KitItemFields {
  if (Object.keys(files).some((path) => path !== 'rules.md' && !STACK_REF_FILE.test(path))) {
    throw new KitInputError('a stack holds only rules.md and references/ files')
  }
  if (files['rules.md'] === undefined) throw new KitInputError('rules.md is required')
  if (appliesTo.length === 0) throw new KitInputError('a stack applies to at least one role')
  return { kind: 'stack', role: 'common', name, description: '', uses: [], steps: [], appliesTo, files }
}

function workflowFields(role: KitRole, name: string, files: Record<string, string>): KitItemFields {
  const header = workflowHeader.safeParse(headerOf(files))
  if (!header.success || header.data.name !== name) throw new KitInputError('SKILL.md must name the same workflow as its folder')
  const { description, uses, steps } = header.data
  return { kind: 'workflow', role, name, description, uses, steps, appliesTo: [], files }
}

// Checks one item as sent by the CLI, the portal's admin page, or the push script, and returns its fields with the
// frontmatter read into structured fields. Everything the server stores comes from here.
export function parseKitItem(input: unknown): KitItemFields {
  const parsed = inputSchema.safeParse(input)
  if (!parsed.success) throw new KitInputError(parsed.error.message)
  const { kind, role, name, files, appliesTo = [] } = parsed.data
  if (kind === 'stack') {
    if (role !== 'common') throw new KitInputError('a stack is written under common')
    return stackFields(name, files, appliesTo)
  }
  if (appliesTo.length > 0) throw new KitInputError('only a stack has appliesTo')
  if (kind === 'role') return roleFields(role, name, files)
  if (role === 'common') throw new KitInputError('only rules are written for common')
  return kind === 'skill' ? skillFields(role, name, files) : workflowFields(role, name, files)
}

const KIND_ORDER: Record<KitKind, number> = { role: 0, skill: 1, workflow: 2, stack: 3 }
const ROLE_ORDER = new Map(KIT_ROLES.map((role, index) => [role, index]))

function byOrder(a: KitItemRow, b: KitItemRow): number {
  return KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (ROLE_ORDER.get(a.role) ?? 0) - (ROLE_ORDER.get(b.role) ?? 0) || a.name.localeCompare(b.name)
}

// A workspace sees every default, with its own item replacing the default of the same name.
export function effectiveKitItems(defaults: KitItemRow[], own: KitItemRow[]): WorkspaceKitItem[] {
  const owned = new Map(own.map((item) => [item.name, item]))
  const defaultNames = new Set(defaults.map((item) => item.name))
  const merged: WorkspaceKitItem[] = defaults.map((item) => {
    const replacement = owned.get(item.name)
    return replacement ? { ...replacement, source: 'override' } : { ...item, source: 'global' }
  })
  merged.push(...own.filter((item) => !defaultNames.has(item.name)).map((item) => ({ ...item, source: 'workspace' as const })))
  return merged.sort(byOrder)
}

// What a role's folder holds: the role's own items and common's rules. Stacks reach a role only through its rules.
export function bundleFor<T extends KitItemRow>(items: T[], role: KitRole): T[] {
  return items.filter((item) => item.kind !== 'stack' && (item.role === role || item.role === 'common')).sort(byOrder)
}

// Adds a pointer to the picked stacks that apply to the role to its rules.md. A stack's files are not installed:
// the agent reads them with kit_bundle, whose stacks field carries them.
export function withStackPointer(bundle: KitItemRow[], role: KitRole, stacks: KitItemRow[]): KitItemRow[] {
  const names = stacks
    .filter((stack) => stack.kind === 'stack' && stack.appliesTo.includes(role))
    .map((stack) => stack.name)
    .sort((a, b) => a.localeCompare(b))
  if (names.length === 0) return bundle
  const pointer = `\n\n## Stacks\n\nThis folder does not install the stacks picked for this workspace. At the start of the work, read each stack's rules.md with the kit_stack_read tool (workspaceId, role: ${role}, name: the stack, optional path; see common.md for CLI fallback): ${names.join(', ')}. Read its other files only when the task needs them.`
  return bundle.map((item) =>
    item.kind === 'role' && item.name === role && item.files['rules.md'] !== undefined
      ? { ...item, files: { ...item.files, 'rules.md': `${item.files['rules.md']}${pointer}` } }
      : item,
  )
}
