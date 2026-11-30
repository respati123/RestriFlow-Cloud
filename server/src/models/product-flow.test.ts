import { describe, expect, test } from 'bun:test'
import {
  createProductFlowBody,
  flowDiagramToMermaid,
  resolveFlowNodeCoords,
  sequenceDataSchema,
  sequenceToMermaid,
  updateProductFlowBody,
} from './product-flow'

describe('product-flow models', () => {
  test('accepts subflow node with targetFlowId and emits subflow Mermaid syntax', () => {
    const parsed = createProductFlowBody.parse({
      name: 'Auth entry',
      nodes: [
        { id: 'n1', kind: 'start', label: 'Visit', x: 0, y: 0 },
        { id: 'n2', kind: 'subflow', label: 'Session flow', x: 0, y: 120, targetFlowId: 'flow-sessions' },
      ],
      edges: [{ id: 'e1', from: 'n1', to: 'n2', label: 'Next' }],
    })
    expect(parsed.nodes[1].kind).toBe('subflow')
    expect(parsed.nodes[1].targetFlowId).toBe('flow-sessions')
    expect(flowDiagramToMermaid('flowchart', parsed.nodes, parsed.edges, null)).toContain('n2[["↗ Session flow"]]')
  })

  test('validates sequence actors/steps and formats sequenceDiagram Mermaid', () => {
    const seq = sequenceDataSchema.parse({
      actors: [
        { id: 'user', name: 'User' },
        { id: 'api', name: 'API Server' },
      ],
      steps: [
        { id: 's1', kind: 'note', label: '1. Sign in', fromActorId: 'user', toActorId: 'api' },
        { id: 's2', kind: 'message', label: 'POST /login', fromActorId: 'user', toActorId: 'api', style: 'solid' },
        { id: 's3', kind: 'message', label: '200 OK', fromActorId: 'api', toActorId: 'user', style: 'dashed' },
      ],
    })
    const mermaid = sequenceToMermaid(seq)
    expect(mermaid).toContain('sequenceDiagram')
    expect(mermaid).toContain('participant user as User')
    expect(mermaid).toContain('Note over user,api: 1. Sign in')
    expect(mermaid).toContain('user->>api: POST /login')
    expect(mermaid).toContain('api-->>user: 200 OK')

    expect(() =>
      sequenceDataSchema.parse({
        actors: [{ id: 'user', name: 'User' }],
        steps: [{ id: 's1', kind: 'message', label: 'Invalid', fromActorId: 'user', toActorId: 'ghost' }],
      }),
    ).toThrow()
  })

  test('auto-layouts flowchart nodes without manual coordinates and preserves partial updates', () => {
    const parsed = createProductFlowBody.parse({
      name: 'Vertical auth flow',
      autoLayout: 'TB',
      nodes: [
        { id: 'n1', kind: 'start', label: 'Start' },
        { id: 'n2', kind: 'screen', label: 'Login' },
        { id: 'n3', kind: 'api', label: 'POST /login' },
      ],
      edges: [
        { id: 'e1', from: 'n1', to: 'n2' },
        { id: 'e2', from: 'n2', to: 'n3', label: 'Submit' },
      ],
    })
    const tb = resolveFlowNodeCoords(parsed.nodes, parsed.edges, parsed.autoLayout)
    expect(tb.map((n) => n.y)).toEqual([0, 128, 256])
    expect(flowDiagramToMermaid('flowchart', tb, parsed.edges, null)).toContain('flowchart TD')

    const lr = resolveFlowNodeCoords(parsed.nodes, parsed.edges, 'LR')
    expect(lr.map((n) => n.x)).toEqual([0, 256, 512])
    expect(flowDiagramToMermaid('flowchart', lr, parsed.edges, null)).toContain('flowchart LR')

    const patch = updateProductFlowBody.parse({ version: 2, name: 'Renamed flow' })
    expect(patch.nodes).toBeUndefined()
    expect(patch.edges).toBeUndefined()
  })
})
