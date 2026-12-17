import { afterEach, expect, it, vi } from 'vitest'
import { request } from '@/lib/api'
import { portalService } from './portal.service'

afterEach(() => vi.unstubAllGlobals())
it('uses cookie authentication and exposes server errors', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: 'Session expired' }), { status: 401 }))
  vi.stubGlobal('fetch', fetcher)
  await expect(request('/api/me')).rejects.toMatchObject({ message: 'Session expired', status: 401 })
  expect(fetcher.mock.calls[0][1].credentials).toBe('include')
})
it('preserves the workspace cursor from the response envelope', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { workspaces: [{ id: 'w1' }] }, meta: { nextCursor: 'next' } }))),
  )
  expect(await portalService.workspaces()).toEqual({ items: [{ id: 'w1' }], nextCursor: 'next' })
})
it('reads branch heads instead of the legacy tree', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      async (path: string) =>
        new Response(
          JSON.stringify({
            data: path.endsWith('sync/pull')
              ? { workspace: { id: 'w1', tree: [], usesBranches: true } }
              : path.endsWith('branches')
                ? { branches: [{ id: 'b1', name: 'main' }] }
                : { tree: [{ id: 'r1', kind: 'request', name: 'Get users' }] },
          }),
        ),
    ),
  )
  expect((await portalService.snapshot('w1'))?.tree[0].id).toBe('r1')
})
it('lists only the main branch of each collection in the tree, not the branches on their way to main', async () => {
  const pulled: string[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      if (path.includes('/branches/') && path.endsWith('/pull')) pulled.push(path)
      const tree = path.includes('/b2/')
        ? [{ id: 'r-feature', kind: 'request', name: 'Feature only' }]
        : [{ id: 'r-main', kind: 'request', name: 'On main' }]
      return new Response(
        JSON.stringify({
          data: path.endsWith('sync/pull')
            ? { workspace: { id: 'w1', tree: [], usesBranches: true } }
            : path.endsWith('branches')
              ? {
                  branches: [
                    { id: 'b1', name: 'main' },
                    { id: 'b2', name: 'login' },
                  ],
                }
              : { tree },
        }),
      )
    }),
  )
  const snapshot = await portalService.snapshot('w1')
  expect(snapshot?.tree.map((node) => node.id)).toEqual(['r-main'])
  expect(pulled.some((path) => path.includes('/b2/'))).toBe(false)
})
it('reads the diff of a branch against main', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify({ data: { changes: [{ id: 'r2', name: 'Login', status: 'added', method: 'POST' }] } })))
  vi.stubGlobal('fetch', fetcher)
  const diff = await portalService.branchDiff('w1', 'b2')
  expect(fetcher.mock.calls[0][0]).toBe('/api/workspaces/w1/branches/b2/diff')
  expect(diff.changes).toEqual([{ id: 'r2', name: 'Login', status: 'added', method: 'POST' }])
})
it('reads the tree of one branch, for the read-only branch view', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify({ data: { tree: [{ id: 'r9', kind: 'request', name: 'Login' }] } })))
  vi.stubGlobal('fetch', fetcher)
  const result = await portalService.branchTree('w1', 'b2')
  expect(fetcher.mock.calls[0][0]).toBe('/api/workspaces/w1/branches/b2/pull')
  expect(result.tree[0].id).toBe('r9')
})
it('sends the established create workspace payload', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ data: { workspace: { id: 'w1', name: 'Docs' } } })))
  vi.stubGlobal('fetch', fetcher)
  await portalService.create('Docs')
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ name: 'Docs', tree: [], variables: { globals: [], environments: [] } })
})
