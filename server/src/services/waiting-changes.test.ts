import { describe, expect, test } from 'bun:test'
import type { TreeNode } from '@/models/workspace'
import { committedBy, replayWaiting } from '@/services/waiting-changes'

type Request = Extract<TreeNode, { kind: 'request' }>
const list: Request = { id: 'list', kind: 'request', name: 'List', method: 'GET', url: '/users', body: '' }
const users = (...children: TreeNode[]): TreeNode => ({ id: 'users', kind: 'folder', name: 'Users', children })
const change = (id: string, operations: unknown[]) => ({ id, authorId: 'u', createdAt: new Date(0), delivered: true, operations })
const patch = (id: string, fields: Record<string, unknown>) => change(id, [{ action: 'update_request', requestId: 'list', patch: fields }])

// The way the desktop app writes a request: every field is there, and the query sits in the url and in the params.
const asDesktop = (request: Request): Request =>
  ({
    ...request,
    params: request.params ?? [],
    auth: request.auth ?? { type: 'none' },
    bodyMode: request.bodyMode ?? 'none',
    bodyFields: [],
    headers: request.headers ?? [{ id: `${request.id}-accept`, name: 'Accept', value: '*/*', enabled: true }],
    pathParams: [],
    documentation: request.documentation ?? '',
    responses: (request as { responses?: unknown[] }).responses ?? [],
  }) as Request

const taken = (head: TreeNode[], changes: ReturnType<typeof change>[], pushed: TreeNode[], named = changes.map((item) => item.id)) => committedBy(replayWaiting(head, changes), pushed, named)

describe('which waiting changes a pushed tree holds', () => {
  const head = [users(list)]

  test('a new item is held only when it is in the tree', () => {
    const added = change('p1', [{ action: 'create_folder', parentId: 'users', name: 'Orders' }])
    const [step] = replayWaiting(head, [added])
    expect(taken(head, [added], step.after ?? [])).toEqual(['p1'])
    expect(taken(head, [added], [users(list, { id: 'mine', kind: 'folder', name: 'Mine', children: [] })])).toEqual([])
  })

  test('a deleted item is held only when it is gone', () => {
    const removed = change('p1', [{ action: 'delete_node', nodeId: 'list' }])
    expect(taken(head, [removed], [users()])).toEqual(['p1'])
    expect(taken(head, [removed], head)).toEqual([])
  })

  test('an edit the user left out keeps waiting, however the desktop app writes the untouched request', () => {
    for (const fields of [{ documentation: 'Lists users' }, { headers: [{ id: 'h', name: 'X-Page', value: '1', enabled: true }] }, { bodyMode: 'json' }, { responses: [{ statusCode: '200', description: 'ok', content: [] }] }]) {
      expect(taken(head, [patch('p1', fields)], [users({ ...asDesktop(list), name: 'Renamed' })])).toEqual([])
      expect(taken(head, [patch('p1', fields)], [users(asDesktop({ ...list, ...fields } as Request))])).toEqual(['p1'])
    }
  })

  test('an untouched query keeps waiting when the desktop app moved its params into the url', () => {
    const paged: Request = { ...list, params: [{ id: 'q', name: 'page', value: '1', enabled: true }] }
    const pushed = [users(asDesktop({ ...paged, url: '/users?page=1' }))]
    expect(taken([users(paged)], [patch('p1', { url: '/people' })], pushed)).toEqual([])
    expect(taken([users(paged)], [patch('p1', { url: '/people' })], [users(asDesktop({ ...paged, url: '/people?page=1' }))])).toEqual(['p1'])
  })

  test('the version the user made of an edit counts when they pulled it, not when a teammate changed the same field', () => {
    const pushed = [users({ ...list, url: '/members' })]
    expect(taken(head, [patch('p1', { url: '/people' })], pushed)).toEqual(['p1'])
    expect(taken(head, [patch('p1', { url: '/people' })], pushed, [])).toEqual([])
    expect(taken(head, [patch('p1', { url: '/people' })], [users({ ...list, url: '/people' })], [])).toEqual(['p1'])
  })

  test('a later edit is not held by a tree that stopped at the earlier one', () => {
    const changes = [patch('p1', { url: '/people' }), patch('p2', { url: '/members' })]
    expect(taken(head, changes, [users({ ...list, url: '/people' })])).toEqual(['p1'])
    expect(taken(head, changes, head)).toEqual([])
  })

  test('a move is held only when the item sits in the new folder', () => {
    const tree = [users(list), { id: 'admin', kind: 'folder' as const, name: 'Admin', children: [] }]
    const moved = change('p1', [{ action: 'move_node', nodeId: 'list', parentId: 'admin' }])
    expect(taken(tree, [moved], tree)).toEqual([])
    expect(taken(tree, [moved], [users(), { id: 'admin', kind: 'folder', name: 'Admin', children: [list] }])).toEqual(['p1'])
  })
})

describe('replaying waiting changes', () => {
  test('a change that no longer fits is skipped, and the ones after it still apply', () => {
    const steps = replayWaiting([users()], [patch('gone', { url: '/x' }), change('p2', [{ action: 'create_folder', parentId: 'users', name: 'Orders' }])])
    expect(steps[0].after).toBeNull()
    expect(JSON.stringify(steps[1].after)).toContain('Orders')
  })

  test('a change of which a part is committed already applies again without a duplicate', () => {
    const added = change('p1', ['A', 'B'].map((name) => ({ action: 'create_request', parentId: 'users', request: { name, method: 'GET', url: '/', body: '' } })))
    const full = (replayWaiting([users()], [added])[0].after?.[0] as Extract<TreeNode, { kind: 'folder' }>).children
    const [again] = replayWaiting([users({ ...full[0], name: 'A edited' })], [added])
    expect((again.after?.[0] as Extract<TreeNode, { kind: 'folder' }>).children.map((node) => node.name)).toEqual(['A edited', 'B'])
  })
})
