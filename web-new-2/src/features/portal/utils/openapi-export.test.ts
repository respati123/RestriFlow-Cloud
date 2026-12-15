import { describe, expect, it } from 'vitest'
import type { ApiNode } from '../models/portal.model'
import { buildOpenApiSpec } from './openapi-export'

describe('openapi-export', () => {
  it('exports folders as tags, normalizes template paths, and redacts secrets', () => {
    const tree: ApiNode[] = [
      {
        id: 'f1',
        kind: 'folder',
        name: 'Users',
        children: [
          {
            id: 'r1',
            kind: 'request',
            name: 'Get user',
            method: 'GET',
            url: '{{baseUrl}}/v1/users/{{userId}}',
            deprecated: true,
            pathParams: [{ id: 'pp1', name: 'userId', value: 'u_1', enabled: true }],
            headers: [{ id: 'h1', name: 'Authorization', value: 'Bearer secret', enabled: true }],
            responses: [
              {
                id: 'res1',
                statusCode: '200',
                description: 'User detail',
                content: [{ id: 'c1', mediaType: 'application/json', schema: '{"type":"object"}', example: '{"id":"u_1","token":"raw"}' }],
              },
            ],
          },
        ],
      },
    ]

    const spec = buildOpenApiSpec('Acme API', tree)
    expect(spec.openapi).toBe('3.0.3')
    expect(spec.info.title).toBe('Acme API')
    const op = spec.paths['/v1/users/{userId}']?.get as Record<string, unknown>
    expect(op).toBeDefined()
    expect(op.tags).toEqual(['Users'])
    expect(op.deprecated).toBe(true)
    const serialized = JSON.stringify(spec)
    expect(serialized).not.toContain('Bearer secret')
    expect(serialized).not.toContain('"token":"raw"')
  })
})
