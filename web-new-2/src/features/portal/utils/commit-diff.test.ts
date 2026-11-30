import { expect, it } from 'vitest'
import type { ApiNode } from '../models/portal.model'
import { computeLineDiff, diffTrees } from './commit-diff'

const req = (id: string, name: string, url: string): ApiNode => ({
  id,
  name,
  kind: 'request',
  method: 'GET',
  url,
})

it('detects added, modified, and removed nodes across two trees', () => {
  const parent: ApiNode[] = [
    { id: 'f1', name: 'Auth', kind: 'folder', children: [req('r1', 'Login', 'https://api.test/login')] },
    req('r2', 'Legacy', 'https://api.test/old'),
  ]
  const current: ApiNode[] = [
    { id: 'f1', name: 'Auth', kind: 'folder', children: [req('r1', 'Login', 'https://api.test/v2/login')] },
    req('r3', 'Profile', 'https://api.test/me'),
  ]

  const diffs = diffTrees(parent, current)
  expect(diffs.map((item) => [item.id, item.status])).toEqual([
    ['r1', 'modified'],
    ['r3', 'added'],
    ['r2', 'removed'],
  ])
  expect(diffs[0].path).toBe('Auth / Login')
  expect(diffs[0].additions).toBe(1)
  expect(diffs[0].deletions).toBe(1)
})

it('computes line-by-line additions and removals', () => {
  const lines = computeLineDiff('a\nb\nc', 'a\nx\nc\nd')
  expect(lines).toEqual([
    { type: 'context', text: 'a' },
    { type: 'remove', text: 'b' },
    { type: 'add', text: 'x' },
    { type: 'context', text: 'c' },
    { type: 'add', text: 'd' },
  ])
})

it('masks secrets in the serialized request', () => {
  const secret: ApiNode = {
    ...req('r1', 'Login', 'https://api.test/login?api_key=abc123'),
    headers: [{ id: 'h1', name: 'Authorization', value: 'Bearer sk_live_999', enabled: true }],
    body: '{"password":"hunter2","user":"ana"}',
  }
  const text = diffTrees([], [secret])[0]
    .lines.map((line) => line.text)
    .join('\n')
  expect(text).not.toMatch(/abc123|sk_live_999|hunter2/)
  expect(text).toContain('ana')
})
