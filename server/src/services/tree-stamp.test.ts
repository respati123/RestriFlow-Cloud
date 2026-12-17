import { describe, expect, test } from 'bun:test'
import type { TreeNode } from '@/models/workspace'
import { stampTree } from '@/services/tree-stamp'

const NOW = '2026-12-17T08:00:00.000Z'
const EARLIER = '2026-12-10T08:00:00.000Z'
const request = (id: string, patch: Partial<Extract<TreeNode, { kind: 'request' }>> = {}): TreeNode => ({ id, kind: 'request', name: id, method: 'GET', url: '/x', body: '', ...patch })
const folder = (id: string, children: TreeNode[], patch: Partial<Extract<TreeNode, { kind: 'folder' }>> = {}): TreeNode => ({ id, kind: 'folder', name: id, children, ...patch })

describe('stampTree', () => {
  test('stamps a request that is new or changed with the commit time', () => {
    const stamped = stampTree([request('a', { url: '/new' })], [[request('a', { url: '/old' })]], NOW)
    expect(stamped).toEqual([request('a', { url: '/new', updatedAt: NOW })])
  })

  test('keeps the time of a request that is the same as in a parent', () => {
    const parent = [request('a', { updatedAt: EARLIER })]
    expect(stampTree([request('a')], [parent], NOW)).toEqual([request('a', { updatedAt: EARLIER })])
  })

  test('ignores a time the client sent, and uses the parent time when the content did not change', () => {
    const parent = [request('a', { updatedAt: EARLIER })]
    expect(stampTree([request('a', { updatedAt: '2030-01-01T00:00:00.000Z' })], [parent], NOW)).toEqual([request('a', { updatedAt: EARLIER })])
  })

  test('stamps a request whose folder changed, since the move changed it', () => {
    const parent = [folder('f', [request('a', { updatedAt: EARLIER })]), folder('g', [])]
    const moved = [folder('f', []), folder('g', [request('a')])]
    const stamped = stampTree(moved, [parent], NOW)
    expect(stamped[1]).toEqual(folder('g', [request('a', { updatedAt: NOW })]))
  })

  test('a folder is stamped by its own change, not by a change to its children', () => {
    const parent = [folder('f', [request('a')], { updatedAt: EARLIER })]
    const child = [folder('f', [request('a', { url: '/changed' })])]
    const stamped = stampTree(child, [parent], NOW)
    expect(stamped[0]).toMatchObject({ id: 'f', updatedAt: EARLIER })
    expect(stamped[0].kind === 'folder' && stamped[0].children[0]).toMatchObject({ id: 'a', updatedAt: NOW })
  })

  test('takes the latest time among parents that agree on the content (merge commits)', () => {
    const left = [request('a', { updatedAt: EARLIER })]
    const right = [request('a', { updatedAt: '2026-12-12T08:00:00.000Z' })]
    expect(stampTree([request('a')], [left, right], NOW)).toEqual([request('a', { updatedAt: '2026-12-12T08:00:00.000Z' })])
  })

  test('with no parents, every node is new', () => {
    expect(stampTree([request('a')], [], NOW)).toEqual([request('a', { updatedAt: NOW })])
  })

  test('a parent without times leaves an unchanged node without one', () => {
    expect(stampTree([request('a')], [[request('a')]], NOW)).toEqual([request('a')])
  })
})
