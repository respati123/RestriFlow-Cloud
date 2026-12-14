import { describe, expect, test } from 'vitest'
import { buildFileTree, folderPaths, subtreeFolderPaths, visibleRows } from './file-tree-rows'

describe('file tree', () => {
  const tree = buildFileTree(['.claude/skills/b/SKILL.md', '.claude/rules/a.md', '.claude/skills/a/SKILL.md'])

  test('puts folders before files and sorts each group by name', () => {
    expect(tree[0].name).toBe('.claude')
    expect(tree[0].children?.map((node) => node.name)).toEqual(['rules', 'skills'])
    expect(tree[0].children?.[1].children?.map((node) => node.name)).toEqual(['a', 'b'])
  })

  test('lists the folders that can open', () => {
    expect(folderPaths(tree)).toEqual(['.claude', '.claude/rules', '.claude/skills', '.claude/skills/a', '.claude/skills/b'])
  })

  test('shows a folder child only while the folder is open', () => {
    const closed = visibleRows(tree, new Set())
    expect(closed.map((row) => row.node.path)).toEqual(['.claude'])
    const open = visibleRows(tree, new Set(['.claude', '.claude/skills']))
    expect(open.map((row) => row.node.name)).toEqual(['.claude', 'rules', 'skills', 'a', 'b'])
    expect(open.find((row) => row.node.name === 'a' && row.depth === 3)?.parent).toBe('.claude/skills')
  })

  test('a subtree is the folder and every folder under it, and nothing for a file or a path not in the tree', () => {
    expect(subtreeFolderPaths(tree, '.claude/skills')).toEqual(['.claude/skills', '.claude/skills/a', '.claude/skills/b'])
    expect(subtreeFolderPaths(tree, '.claude')).toEqual(folderPaths(tree))
    expect(subtreeFolderPaths(tree, '.claude/rules/a.md')).toEqual([])
    expect(subtreeFolderPaths(tree, 'missing')).toEqual([])
  })
})
