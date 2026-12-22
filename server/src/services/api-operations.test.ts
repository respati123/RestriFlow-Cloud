import { describe, expect, test } from 'bun:test'
import type { ErrorCode } from '@/lib/errors/codes'
import { AppError } from '@/lib/errors/app-error'
import type { TreeNode } from '@/models/workspace'
import { applyApiOperations, parseApiOperations } from '@/services/api-operations'
import { redactedMarker } from '@/services/api-secrets'

const key = 'orders'
const request = (id: string, extra: Record<string, unknown> = {}): TreeNode => ({ id, kind: 'request', name: id, method: 'GET', url: '{{baseUrl}}/orders', body: '', ...extra }) as TreeNode
const folder = (id: string, children: TreeNode[] = [], name = id): TreeNode => ({ id, kind: 'folder', name, children })
const collection = (children: TreeNode[] = []) => [folder(key, children, 'Orders')]

function expectCode(run: () => unknown, code: ErrorCode) {
  try {
    run()
  } catch (error) {
    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).code).toBe(code)
    return
  }
  throw new Error(`expected ${code}`)
}

describe('parsing operations', () => {
  test('an unknown action is refused', () => {
    expectCode(() => parseApiOperations([{ action: 'rename_everything' }]), 'BRANCH_OPERATION_INVALID')
  })

  test('an empty list and a list over 100 are refused', () => {
    expectCode(() => parseApiOperations([]), 'BRANCH_OPERATION_INVALID')
    expectCode(() => parseApiOperations(Array.from({ length: 101 }, () => ({ action: 'delete_node', nodeId: 'x' }))), 'BRANCH_OPERATION_INVALID')
  })

  test('a field the operation does not know is refused', () => {
    expectCode(() => parseApiOperations([{ action: 'rename_folder', folderId: 'f', name: 'A', owner: 'x' }]), 'BRANCH_OPERATION_INVALID')
  })

  test('a valid list is returned as it was sent', () => {
    const ops = [{ action: 'delete_node', nodeId: 'req-1' }]
    expect(parseApiOperations(ops)).toEqual(ops as never)
  })
})

describe('creating folders and requests', () => {
  test('a top-level folder gets a new id, and another one can sit next to it', () => {
    const next = applyApiOperations(collection(), [{ action: 'create_folder', parentId: null, name: 'Other' }])
    expect(next).toEqual([expect.objectContaining({ id: key }), { id: expect.any(String), kind: 'folder', name: 'Other', children: [] }])
  })

  test('a folder under a missing parent is refused', () => {
    expectCode(() => applyApiOperations(collection(), [{ action: 'create_folder', parentId: 'nope', name: 'A' }]), 'API_FOLDER_NOT_FOUND')
  })

  test('a request is added with a fresh id and an empty body by default', () => {
    const next = applyApiOperations(collection([folder('f1')]), [
      { action: 'create_request', parentId: 'f1', request: { name: 'List', method: 'get', url: '{{baseUrl}}/orders' } },
    ])
    const created = (next[0] as { children: Array<{ children: TreeNode[] }> }).children[0].children[0] as TreeNode & { method: string; body: string }
    expect(created).toMatchObject({ kind: 'request', name: 'List', method: 'GET', body: '' })
    expect(created.id).not.toBe('f1')
  })

  test('a request at the top level is refused', () => {
    expectCode(() => applyApiOperations(collection(), [{ action: 'create_request', parentId: null, request: { name: 'A', method: 'GET', url: '/a' } }]), 'BRANCH_OPERATION_INVALID')
  })

  test('a request that carries a script is refused, whatever the script says', () => {
    expectCode(
      () => applyApiOperations(collection([folder('f1')]), [{ action: 'create_request', parentId: 'f1', request: { name: 'A', method: 'GET', url: '/a', preScript: 'x' } }]),
      'BRANCH_SCRIPT_NOT_ALLOWED',
    )
  })
})

describe('writing secrets', () => {
  test('a literal bearer token is refused, a {{variable}} reference is kept', () => {
    const create = (token: string) =>
      applyApiOperations(collection([folder('f1')]), [
        { action: 'create_request', parentId: 'f1', request: { name: 'A', method: 'GET', url: '/a', auth: { type: 'bearer', token } } },
      ])
    expectCode(() => create('eyJhbGciOi'), 'BRANCH_SECRET_NOT_ALLOWED')
    expect(create('{{accessToken}}')).toBeTruthy()
  })

  test('a literal password in a body is refused', () => {
    expectCode(
      () => applyApiOperations(collection([folder('f1')]), [{ action: 'create_request', parentId: 'f1', request: { name: 'A', method: 'POST', url: '/a', body: '{"password":"abc123"}' } }]),
      'BRANCH_SECRET_NOT_ALLOWED',
    )
  })

  test('a sensitive header that reads as the marker keeps the stored value', () => {
    const stored = request('r1', { headers: [{ id: 'h1', name: 'X-Api-Key', value: '{{apiKey}}', enabled: true }] })
    const next = applyApiOperations([folder(key, [stored])], [
      { action: 'update_request', requestId: 'r1', patch: { headers: [{ id: 'h1', name: 'X-Api-Key', value: redactedMarker, enabled: true }] } },
    ])
    const updated = (next[0] as { children: TreeNode[] }).children[0] as TreeNode & { headers: Array<{ value: string }> }
    expect(updated.headers[0].value).toBe('{{apiKey}}')
  })

  const createWith = (extra: Record<string, unknown>) => [
    { action: 'create_request' as const, parentId: 'f1', request: { name: 'A', method: 'POST', url: '/a', body: '', ...extra } },
  ]
  const responses = [{ id: 'a', statusCode: '200', description: '', content: [{ id: 'c', mediaType: 'application/json', schema: '', example: '{"accessToken":"abc123"}' }] }]

  test('a literal secret in a response example or a URL is refused', () => {
    for (const extra of [{ responses }, { url: 'https://admin:abc123@example.test/x' }]) {
      expectCode(() => applyApiOperations(collection([folder('f1')]), createWith(extra)), 'BRANCH_SECRET_NOT_ALLOWED')
    }
  })

  test('a change accepted before is applied again as it is', () => {
    const next = applyApiOperations(collection([folder('f1')]), createWith({ responses, url: '/a?token=abc123' }), 'change-1', true)
    expect(JSON.stringify(next)).toContain('token=abc123')
  })

  test('a basic auth that reads as the marker keeps the stored user and password', () => {
    const stored = request('r1', { auth: { type: 'basic', username: 'ana', password: '{{password}}' } })
    const next = applyApiOperations([folder(key, [stored])], [{ action: 'update_request', requestId: 'r1', patch: { auth: { type: 'basic', username: redactedMarker, password: redactedMarker } } }])
    const updated = (next[0] as { children: TreeNode[] }).children[0] as TreeNode & { auth: { username: string; password: string } }
    expect(updated.auth).toMatchObject({ username: 'ana', password: '{{password}}' })
  })

  const referer = { id: 'h1', name: 'Referer', value: '/x?token=abc123', enabled: true }
  const patchHeaders = (value: string) => [{ action: 'update_request' as const, requestId: 'r1', patch: { headers: [{ ...referer, value }] } }]

  test('a header under an ordinary name that is sent back hidden keeps the stored value', () => {
    const next = applyApiOperations([folder(key, [request('r1', { headers: [referer] })])], patchHeaders(`/x?token=${redactedMarker}`))
    expect(JSON.stringify(next)).toContain('/x?token=abc123')
  })

  test('a hidden value that was changed, and a literal under an ordinary name, are refused', () => {
    for (const value of [`/y?token=${redactedMarker}`, '/y?token=abc999']) {
      expectCode(() => applyApiOperations([folder(key, [request('r1', { headers: [referer] })])], patchHeaders(value)), 'BRANCH_SECRET_NOT_ALLOWED')
    }
  })

  test('a deprecation reason cannot carry a literal secret or the marker', () => {
    for (const reason of ['password: abc123', `password: ${redactedMarker}`]) {
      expectCode(() => applyApiOperations([folder(key, [request('r1')])], [{ action: 'deprecate_request', requestId: 'r1', deprecated: true, reason }]), 'BRANCH_SECRET_NOT_ALLOWED')
    }
  })

  test('the marker in a body would overwrite the secret, so it is refused', () => {
    const stored = request('r1', { body: '{"token":"{{accessToken}}"}' })
    expectCode(
      () => applyApiOperations([folder(key, [stored])], [{ action: 'update_request', requestId: 'r1', patch: { body: `{"token":"${redactedMarker}"}` } }]),
      'BRANCH_SECRET_NOT_ALLOWED',
    )
  })
})

describe('updating requests', () => {
  test('a script the desktop app stored stays when the agent changes the name', () => {
    const stored = request('r1', { preScript: 'apidocs.set("x", 1)' })
    const next = applyApiOperations([folder(key, [stored])], [{ action: 'update_request', requestId: 'r1', patch: { name: 'Renamed' } }])
    const updated = (next[0] as { children: TreeNode[] }).children[0] as TreeNode & { preScript: string; name: string }
    expect(updated.name).toBe('Renamed')
    expect(updated.preScript).toBe('apidocs.set("x", 1)')
  })

  test('a patch that carries a script is refused', () => {
    const stored = request('r1')
    expectCode(() => applyApiOperations([folder(key, [stored])], [{ action: 'update_request', requestId: 'r1', patch: { postScript: 'x' } }]), 'BRANCH_SCRIPT_NOT_ALLOWED')
  })

  test('a request that does not exist is reported as such', () => {
    expectCode(() => applyApiOperations(collection(), [{ action: 'update_request', requestId: 'missing', patch: { name: 'x' } }]), 'API_REQUEST_NOT_FOUND')
  })

  test('deprecating a request sets the reason, and undoing it clears the reason', () => {
    const stored = request('r1')
    const deprecated = applyApiOperations([folder(key, [stored])], [{ action: 'deprecate_request', requestId: 'r1', deprecated: true, reason: 'Use v2' }])
    expect((deprecated[0] as { children: TreeNode[] }).children[0]).toMatchObject({ deprecated: true, deprecationReason: 'Use v2' })
    const restored = applyApiOperations(deprecated, [{ action: 'deprecate_request', requestId: 'r1', deprecated: false }])
    expect((restored[0] as { children: TreeNode[] }).children[0]).toMatchObject({ deprecated: false, deprecationReason: undefined })
  })
})

describe('moving, renaming and deleting', () => {
  test('a folder cannot be moved inside itself or one of its descendants', () => {
    const tree = collection([folder('a', [folder('b')])])
    expectCode(() => applyApiOperations(tree, [{ action: 'move_node', nodeId: 'a', parentId: 'b' }]), 'BRANCH_OPERATION_INVALID')
    expectCode(() => applyApiOperations(tree, [{ action: 'move_node', nodeId: 'a', parentId: 'a' }]), 'BRANCH_OPERATION_INVALID')
  })

  test('a request moves to another folder at the index given', () => {
    const tree = collection([folder('a', [request('r1')]), folder('b')])
    const next = applyApiOperations(tree, [{ action: 'move_node', nodeId: 'r1', parentId: 'b', index: 0 }])
    const [a, b] = (next[0] as { children: Array<{ children: TreeNode[] }> }).children as Array<{ children: TreeNode[] }>
    expect(a.children).toEqual([])
    expect(b.children.map((node) => node.id)).toEqual(['r1'])
  })

  test('a node cannot be moved to the top level, and a top-level folder can be deleted', () => {
    expectCode(() => applyApiOperations(collection(), [{ action: 'move_node', nodeId: key, parentId: null }]), 'BRANCH_OPERATION_INVALID')
    expect(applyApiOperations(collection(), [{ action: 'delete_node', nodeId: key }])).toEqual([])
  })

  test('deleting a request removes it and its place in the folder', () => {
    const next = applyApiOperations(collection([folder('a', [request('r1'), request('r2')])]), [{ action: 'delete_node', nodeId: 'r1' }])
    expect(((next[0] as { children: TreeNode[] }).children[0] as { children: TreeNode[] }).children.map((node) => node.id)).toEqual(['r2'])
  })

  test('renaming a folder keeps its id and children', () => {
    const next = applyApiOperations(collection([folder('a', [request('r1')])]), [{ action: 'rename_folder', folderId: 'a', name: 'Billing' }])
    expect(((next[0] as { children: TreeNode[] }).children[0] as { name: string; children: TreeNode[] }).name).toBe('Billing')
  })
})

describe('folder refs in one list', () => {
  test('a folder with a ref is the parent of a later change in the same list', () => {
    const next = applyApiOperations(collection(), [
      { action: 'create_folder', parentId: key, name: 'Billing', ref: 'billing' },
      { action: 'create_request', parentId: 'billing', request: { name: 'Charge', method: 'POST', url: '{{baseUrl}}/charge', body: '' } },
    ])

    expect(next).toMatchObject([{ id: key, children: [{ kind: 'folder', name: 'Billing', children: [{ name: 'Charge' }] }] }])
  })

  test('two folders with the same ref are refused', () => {
    expectCode(
      () =>
        applyApiOperations(collection(), [
          { action: 'create_folder', parentId: key, name: 'A', ref: 'same' },
          { action: 'create_folder', parentId: key, name: 'B', ref: 'same' },
        ]),
      'BRANCH_OPERATION_INVALID',
    )
  })
})

describe('ids of a replayed change', () => {
  const ops = parseApiOperations([
    { action: 'create_folder', parentId: key, name: 'Refunds', ref: 'r' },
    { action: 'create_request', parentId: 'r', request: { name: 'Create', method: 'POST', url: '/refunds', headers: [{ name: 'Accept', value: '{{accept}}', enabled: true }] } },
  ])

  // A desktop pulls a waiting change again and again. A new id each time would show the same item twice.
  test('are the same every time for the same change', () => {
    expect(applyApiOperations(collection(), ops, 'change-1')).toEqual(applyApiOperations(collection(), ops, 'change-1'))
  })

  test('differ between changes, and between the items of one change', () => {
    const ids = (seed: string) => JSON.stringify(applyApiOperations(collection(), ops, seed)).match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g) ?? []

    expect(new Set([...ids('change-1'), ...ids('change-2')]).size).toBe(6)
  })
})
