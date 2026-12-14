import { unzipSync } from 'fflate'
import { describe, expect, test } from 'vitest'
import {
  bundleFiles,
  changedPaths,
  installCommand,
  type KitItem,
  kitEntries,
  kitFileMeta,
  kitStackEntries,
  kitZip,
  lineDiff,
} from './kit.model'

const item = (fields: Partial<KitItem> & Pick<KitItem, 'kind' | 'role' | 'name'>): KitItem => ({
  description: '',
  uses: [],
  steps: [],
  files: {},
  ...fields,
})

const kit: KitItem[] = [
  item({ kind: 'role', role: 'common', name: 'common', files: { 'rules.md': '# Common' } }),
  item({ kind: 'role', role: 'backend', name: 'backend', files: { 'AGENTS.md': '# Backend persona', 'rules.md': '# Backend rules' } }),
  item({
    kind: 'skill',
    role: 'backend',
    name: 'backend-test',
    files: { 'SKILL.md': '---\nname: backend-test\n---\n', 'references/matrix.md': '# Matrix' },
  }),
  item({
    kind: 'workflow',
    role: 'backend',
    name: 'rf-backend-implement',
    files: { 'SKILL.md': '---\nname: rf-backend-implement\n---\n' },
  }),
]

describe('kit entries', () => {
  test('a role installs its persona and rules as always-loaded rules, and its skills and workflows as skill folders', () => {
    const entries = kitEntries(kit, 'claude')
    expect(Object.keys(entries).sort()).toEqual([
      '.claude/rules/restriflow/backend-agent.md',
      '.claude/rules/restriflow/backend.md',
      '.claude/rules/restriflow/common.md',
      '.claude/skills/backend-test/SKILL.md',
      '.claude/skills/backend-test/references/matrix.md',
      '.claude/skills/rf-backend-implement/SKILL.md',
    ])
    expect(entries['.claude/rules/restriflow/backend-agent.md']).toBe('# Backend persona')
  })

  test('the agents layout uses the .agents folder', () => {
    expect(Object.keys(kitEntries(kit, 'agents'))).toContain('.agents/skills/backend-test/SKILL.md')
  })

  test('a role rules/ file installs under the role folder of the rules', () => {
    const withRules = [
      item({ kind: 'role', role: 'backend', name: 'backend', files: { 'AGENTS.md': '# P', 'rules.md': '# R', 'rules/TESTING.md': '# T' } }),
    ]
    expect(kitEntries(withRules, 'claude')['.claude/rules/restriflow/backend/TESTING.md']).toBe('# T')
  })

  test('stack references on a role install under restriflow/stacks/, outside rules/', () => {
    const withStackRefs = [
      item({
        kind: 'role',
        role: 'backend',
        name: 'backend',
        files: { 'AGENTS.md': '# P', 'rules.md': '# R', 'stacks/go/GO-CODE-STYLE.md': '# Style' },
      }),
    ]
    expect(kitEntries(withStackRefs, 'claude')['.claude/restriflow/stacks/go/GO-CODE-STYLE.md']).toBe('# Style')
    expect(kitEntries(withStackRefs, 'agents')['.agents/restriflow/stacks/go/GO-CODE-STYLE.md']).toBe('# Style')
  })
})

describe('kit stacks in the tree', () => {
  test('a picked stack shows under restriflow/stacks/<name>/, one entry per file', () => {
    expect(kitStackEntries([{ name: 'go', files: { 'rules.md': '# Go', 'rules/testing.md': '# Test' } }], 'claude')).toEqual({
      '.claude/restriflow/stacks/go/rules.md': '# Go',
      '.claude/restriflow/stacks/go/rules/testing.md': '# Test',
    })
    expect(kitStackEntries([{ name: 'go', files: { 'rules.md': '# Go' } }], 'agents')).toEqual({
      '.agents/restriflow/stacks/go/rules.md': '# Go',
    })
  })
})

describe('kit zip and install command', () => {
  test('the zip holds the same paths and text as the entries', () => {
    const unzipped = unzipSync(kitZip(kit, 'agents'))
    expect(new TextDecoder().decode(unzipped['.agents/rules/restriflow/backend.md'])).toBe('# Backend rules')
  })

  test('the CLI command names the role, the workspace and the layout', () => {
    expect(installCommand('ws-1', 'backend', 'claude')).toBe('restriflow kit install backend --workspace ws-1 --layout claude')
  })
})

describe('file meta', () => {
  test('marks a draft, an override, and the stacks merged into a file', () => {
    const role = item({
      kind: 'role',
      role: 'backend',
      name: 'backend',
      source: 'override',
      files: { 'AGENTS.md': '# P', 'rules.md': '# R\n\n## Stack: go\n\nUse gofmt.' },
    })
    const draft = item({ kind: 'skill', role: 'backend', name: 'backend-test', pending: true, files: { 'SKILL.md': '# T' } })
    const meta = kitFileMeta([role, draft])
    expect(meta['.claude/rules/restriflow/backend.md']).toEqual({ pending: false, override: true, stacks: ['go'] })
    expect(meta['.claude/skills/backend-test/SKILL.md']).toEqual({ pending: true, override: false, stacks: [] })
  })
})
describe('comparing versions', () => {
  test('lineDiff marks the lines that were removed and added, and keeps the lines both versions share', () => {
    expect(lineDiff('a\nb\nc', 'a\nc\nd')).toEqual([
      { id: 0, type: 'same', text: 'a' },
      { id: 1, type: 'remove', text: 'b' },
      { id: 2, type: 'same', text: 'c' },
      { id: 3, type: 'add', text: 'd' },
    ])
  })

  test('changedPaths lists the files that differ, added or removed, and no others', () => {
    expect(changedPaths({ 'a.md': '1', 'b.md': '2' }, { 'a.md': '1', 'b.md': '3', 'c.md': '4' })).toEqual(['b.md', 'c.md'])
    expect(changedPaths({ 'a.md': '1' }, {})).toEqual(['a.md'])
  })

  test('bundleFiles keys each file by its item, so a role file and a skill file of the same path do not collide', () => {
    const files = bundleFiles([
      item({ kind: 'role', role: 'backend', name: 'backend', files: { 'AGENTS.md': 'p', 'rules.md': 'r' } }),
      item({ kind: 'skill', role: 'backend', name: 'backend-api', files: { 'SKILL.md': 's' } }),
    ])
    expect(files).toEqual({ 'backend/AGENTS.md': 'p', 'backend/rules.md': 'r', 'backend-api/SKILL.md': 's' })
  })
})
