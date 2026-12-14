import { describe, expect, test } from 'bun:test'
import { bundleFor, effectiveKitItems, type KitItemRow, parseKitItem, withStackPointer } from '@/models/kit-item'

const skillFiles = (body: string) => ({ 'SKILL.md': `---\nname: backend-implement\ndescription: "Use when adding an endpoint."\n---\n\n${body}\n` })

const workflowFiles = (uses: string[], steps: string) => ({
  'SKILL.md': `---\nname: rf-backend-implement\ndescription: "Implement one ticket."\nargument-hint: "<ticket key>"\ndisable-model-invocation: true\nuses: [${uses.join(', ')}]\nsteps:\n${steps}\n---\n\n# /rf-backend-implement\n`,
})

const row = (fields: Partial<KitItemRow> & Pick<KitItemRow, 'kind' | 'role' | 'name'>): KitItemRow => ({
  description: '',
  uses: [],
  steps: [],
  files: {},
  appliesTo: [],
  updatedAt: new Date(0),
  updatedBy: null,
  ...fields,
})

describe('kit items', () => {
  test('a skill is read from its SKILL.md frontmatter', () => {
    const item = parseKitItem({ kind: 'skill', role: 'backend', name: 'backend-implement', files: skillFiles('Write the code.') })
    expect(item).toMatchObject({ kind: 'skill', role: 'backend', name: 'backend-implement', description: 'Use when adding an endpoint.', uses: [], steps: [] })
  })

  test('a skill whose frontmatter name differs from its folder is refused', () => {
    expect(() => parseKitItem({ kind: 'skill', role: 'backend', name: 'backend-review', files: skillFiles('x') })).toThrow()
  })

  test('a workflow keeps its steps and uses, and every step skill must be in uses', () => {
    const steps = '  - title: "Write the code"\n    skill: backend-implement\n  - title: "Ask before push"\n    gate: true'
    const item = parseKitItem({ kind: 'workflow', role: 'backend', name: 'rf-backend-implement', files: workflowFiles(['backend-implement'], steps) })
    expect(item.uses).toEqual(['backend-implement'])
    expect(item.steps).toEqual([{ title: 'Write the code', skill: 'backend-implement' }, { title: 'Ask before push', gate: true }])

    const stray = '  - title: "Write the code"\n    skill: backend-test'
    expect(() => parseKitItem({ kind: 'workflow', role: 'backend', name: 'rf-backend-implement', files: workflowFiles(['backend-implement'], stray) })).toThrow()
  })

  test('a file path must be relative, end in .md, and never climb out of the folder', () => {
    const files = { ...skillFiles('x'), '../secrets.md': 'x' }
    expect(() => parseKitItem({ kind: 'skill', role: 'backend', name: 'backend-implement', files })).toThrow()
    const script = { ...skillFiles('x'), 'run.sh': 'rm -rf /' }
    expect(() => parseKitItem({ kind: 'skill', role: 'backend', name: 'backend-implement', files: script })).toThrow()
    const nested = { ...skillFiles('x'), 'references/stacks/bun.md': 'ok' }
    expect(Object.keys(parseKitItem({ kind: 'skill', role: 'backend', name: 'backend-implement', files: nested }).files)).toContain('references/stacks/bun.md')
  })

  test('a role persona needs AGENTS.md and rules.md, and common needs only rules.md', () => {
    const agents = { 'AGENTS.md': '# Backend', 'rules.md': '# Rules' }
    expect(parseKitItem({ kind: 'role', role: 'backend', name: 'backend', files: agents })).toMatchObject({ kind: 'role', description: '' })
    expect(() => parseKitItem({ kind: 'role', role: 'backend', name: 'backend', files: { 'rules.md': '# Rules' } })).toThrow()
    expect(parseKitItem({ kind: 'role', role: 'common', name: 'common', files: { 'rules.md': '# Common' } }).role).toBe('common')
  })

  test('a work role may add rules/ files beside its persona, and common may not', () => {
    const files = { 'AGENTS.md': '# Backend', 'rules.md': '# Rules', 'rules/TESTING.md': '# Testing' }
    expect(Object.keys(parseKitItem({ kind: 'role', role: 'backend', name: 'backend', files }).files)).toContain('rules/TESTING.md')
    expect(() => parseKitItem({ kind: 'role', role: 'backend', name: 'backend', files: { ...files, 'notes/x.md': '#' } })).toThrow()
    expect(() => parseKitItem({ kind: 'role', role: 'common', name: 'common', files: { 'rules.md': '#', 'rules/x.md': '#' } })).toThrow()
  })

  test('a workspace item replaces the default with the same name and marks it override', () => {
    const defaults = [row({ kind: 'skill', role: 'backend', name: 'backend-review', description: 'default' }), row({ kind: 'skill', role: 'backend', name: 'backend-test' })]
    const own = [row({ kind: 'skill', role: 'backend', name: 'backend-review', description: 'mine' }), row({ kind: 'skill', role: 'backend', name: 'backend-docs' })]
    const merged = effectiveKitItems(defaults, own)
    expect(merged.find((item) => item.name === 'backend-review')).toMatchObject({ description: 'mine', source: 'override' })
    expect(merged.find((item) => item.name === 'backend-test')).toMatchObject({ source: 'global' })
    expect(merged.find((item) => item.name === 'backend-docs')).toMatchObject({ source: 'workspace' })
  })

  test('a role bundle holds that role and common, and nothing from other roles', () => {
    const items = [
      row({ kind: 'role', role: 'common', name: 'common', files: { 'rules.md': '#' } }),
      row({ kind: 'role', role: 'backend', name: 'backend', files: { 'AGENTS.md': '#', 'rules.md': '#' } }),
      row({ kind: 'skill', role: 'backend', name: 'backend-test', files: { 'SKILL.md': '#' } }),
      row({ kind: 'skill', role: 'qa', name: 'qa-cases', files: { 'SKILL.md': '#' } }),
    ]
    expect(bundleFor(items, 'backend').map((item) => item.name)).toEqual(['common', 'backend', 'backend-test'])
  })
})

describe('stacks', () => {
  const goRules = { 'rules.md': '# Go rules\n\nUse gofmt.' }

  test('a stack lives under common, names the roles it applies to, and holds rules.md and optional references/', () => {
    expect(parseKitItem({ kind: 'stack', role: 'common', name: 'go', files: goRules, appliesTo: ['backend', 'devops'] })).toMatchObject({
      kind: 'stack',
      role: 'common',
      appliesTo: ['backend', 'devops'],
    })
    const withRefs = parseKitItem({
      kind: 'stack',
      role: 'common',
      name: 'go',
      files: { ...goRules, 'references/GO-CODE-STYLE.md': '# Style', 'references/sub/doc.md': '# Sub' },
      appliesTo: ['backend'],
    })
    expect(Object.keys(withRefs.files).sort()).toEqual(['references/GO-CODE-STYLE.md', 'references/sub/doc.md', 'rules.md'])
    expect(() => parseKitItem({ kind: 'stack', role: 'backend', name: 'go', files: goRules })).toThrow()
    expect(() => parseKitItem({ kind: 'stack', role: 'common', name: 'go', files: { 'notes.md': 'x' } })).toThrow()
    expect(() =>
      parseKitItem({ kind: 'stack', role: 'common', name: 'go', files: { ...goRules, 'rules/x.md': 'x' }, appliesTo: ['backend'] }),
    ).toThrow()
  })

  test('a stack is not part of any role folder', () => {
    const stack = row({ kind: 'stack', role: 'common', name: 'go', files: goRules, appliesTo: ['backend'] })
    expect(bundleFor([stack], 'backend')).toEqual([])
  })

  test('a picked stack adds a pointer to its name to each role it applies to, and its files stay out of the role', () => {
    const backend = row({ kind: 'role', role: 'backend', name: 'backend', files: { 'AGENTS.md': '# P', 'rules.md': '# Rules' } })
    const frontend = row({ kind: 'role', role: 'frontend', name: 'frontend', files: { 'AGENTS.md': '# F', 'rules.md': '# Front' } })
    const go = row({
      kind: 'stack',
      role: 'common',
      name: 'go',
      files: { ...goRules, 'references/GO-CODE-STYLE.md': '# Style' },
      appliesTo: ['backend'],
    })
    const pointed = withStackPointer([backend], 'backend', [go])[0]
    expect(pointed.files['rules.md']).toBe(
      "# Rules\n\n## Stacks\n\nThis folder does not install the stacks picked for this workspace. At the start of the work, read each stack's rules.md with the kit_stack_read tool (workspaceId, role: backend, name: the stack, optional path; see common.md for CLI fallback): go. Read its other files only when the task needs them.",
    )
    expect(Object.keys(pointed.files).sort()).toEqual(['AGENTS.md', 'rules.md'])
    expect(withStackPointer([frontend], 'frontend', [go])[0].files['rules.md']).toBe('# Front')
    expect(withStackPointer([backend], 'backend', [])[0].files['rules.md']).toBe('# Rules')
  })
})
