import { describe, expect, test } from 'bun:test'
import { mergeTreeSnapshots, type SyncTreeNode } from './shared/merge'

const base: SyncTreeNode[] = [{ id: 'folder', kind: 'folder', name: 'API', children: [
  { id: 'get', kind: 'request', name: 'Get item', method: 'GET', url: '/item', body: '' },
  { id: 'post', kind: 'request', name: 'Create item', method: 'POST', url: '/item', body: '{}' }
] }]

describe('mergeTreeSnapshots', () => {
  test('automatically combines changes to separate requests', () => {
    const local = structuredClone(base)
    const remote = structuredClone(base)
    const localFolder = local[0]
    const remoteFolder = remote[0]
    if (localFolder.kind !== 'folder' || remoteFolder.kind !== 'folder') throw new Error('Expected folders')
    localFolder.children[0].name = 'Get one item'
    const changedRequest = remoteFolder.children[1]
    if (changedRequest.kind !== 'request') throw new Error('Expected a request')
    changedRequest.url = '/items'
    const result = mergeTreeSnapshots(base, local, remote)
    const folder = result.tree[0]
    expect(result.conflicts).toHaveLength(0)
    if (folder.kind !== 'folder') throw new Error('Expected a folder')
    expect(folder.children[0].name).toBe('Get one item')
    const mergedRequest = folder.children[1]
    expect(mergedRequest.kind === 'request' && mergedRequest.url).toBe('/items')
  })

  test('a same-request conflict goes to the newer change', () => {
    const local = structuredClone(base)
    const remote = structuredClone(base)
    const localFolder = local[0]
    const remoteFolder = remote[0]
    if (localFolder.kind !== 'folder' || remoteFolder.kind !== 'folder') throw new Error('Expected folders')
    localFolder.children[0] = { ...localFolder.children[0], name: 'Local name', updatedAt: '2026-12-01T10:00:00.000Z' }
    remoteFolder.children[0] = { ...remoteFolder.children[0], name: 'Cloud name', updatedAt: '2026-12-02T10:00:00.000Z' }
    const result = mergeTreeSnapshots(base, local, remote)
    expect(result.conflicts.map((item) => [item.id, item.winner])).toEqual([['get', 'remote']])
    const folder = result.tree[0]
    if (folder.kind !== 'folder') throw new Error('Expected a folder')
    expect(folder.children[0].name).toBe('Cloud name')
  })

  test('a caller choice overrides the newer change', () => {
    const local = structuredClone(base)
    const remote = structuredClone(base)
    const localFolder = local[0]
    const remoteFolder = remote[0]
    if (localFolder.kind !== 'folder' || remoteFolder.kind !== 'folder') throw new Error('Expected folders')
    localFolder.children[0] = { ...localFolder.children[0], name: 'Local name', updatedAt: '2026-12-01T10:00:00.000Z' }
    remoteFolder.children[0] = { ...remoteFolder.children[0], name: 'Cloud name', updatedAt: '2026-12-02T10:00:00.000Z' }
    const resolved = mergeTreeSnapshots(base, local, remote, { get: 'local' })
    const folder = resolved.tree[0]
    if (folder.kind !== 'folder') throw new Error('Expected a folder')
    expect(folder.children[0].name).toBe('Local name')
  })

  test('an edit that meets a delete keeps the edit', () => {
    const local = structuredClone(base)
    const remote = structuredClone(base)
    const localFolder = local[0]
    const remoteFolder = remote[0]
    if (localFolder.kind !== 'folder' || remoteFolder.kind !== 'folder') throw new Error('Expected folders')
    localFolder.children[0].name = 'Updated locally'
    remoteFolder.children = remoteFolder.children.filter((item) => item.id !== 'get')
    const result = mergeTreeSnapshots(base, local, remote)
    expect(result.conflicts.map((item) => item.id)).toEqual(['get'])
    expect(result.conflicts[0].winner).toBe('local')
    expect(result.conflicts[0].remote).toBeNull()
    const folder = result.tree[0]
    if (folder.kind !== 'folder') throw new Error('Expected a folder')
    expect(folder.children[0].name).toBe('Updated locally')
  })

  test('a changed time alone is not a change', () => {
    const stamped = structuredClone(base)
    const local = structuredClone(stamped)
    const remote = structuredClone(stamped)
    const remoteFolder = remote[0]
    if (remoteFolder.kind !== 'folder') throw new Error('Expected a folder')
    remoteFolder.children[0] = { ...remoteFolder.children[0], updatedAt: '2026-12-02T10:00:00.000Z' }
    const result = mergeTreeSnapshots(stamped, local, remote)
    expect(result.conflicts).toHaveLength(0)
  })
})
