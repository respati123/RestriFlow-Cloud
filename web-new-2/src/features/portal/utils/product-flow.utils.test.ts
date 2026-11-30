import { expect, it } from 'vitest'
import { autoLayoutFlow, flowToMermaid, sequenceToMermaid } from './product-flow.utils'

// The laid-out node with this id; a missing id fails the test with its name.
function at<T extends { id: string }>(map: Map<string, T>, id: string): T {
  const node = map.get(id)
  if (!node) throw new Error(`no node ${id}`)
  return node
}

it('assigns vertical (TB) layers and horizontal (LR) columns in autoLayoutFlow', () => {
  const nodes = [
    { id: 'n1', x: 0, y: 0 },
    { id: 'n2', x: 0, y: 0 },
    { id: 'n3', x: 0, y: 0 },
    { id: 'n4', x: 0, y: 0 },
  ]
  const edges = [
    { id: 'e1', from: 'n1', to: 'n2', label: '' },
    { id: 'e2', from: 'n2', to: 'n3', label: 'Yes' },
    { id: 'e3', from: 'n2', to: 'n4', label: 'No' },
  ]

  const tb = new Map(autoLayoutFlow(nodes, edges, 'TB').map((item) => [item.id, item]))
  expect(at(tb, 'n1').y).toBe(0)
  expect(at(tb, 'n2').y).toBe(128)
  expect(at(tb, 'n3').y).toBe(256)
  expect(at(tb, 'n4').y).toBe(256)
  expect(at(tb, 'n3').x).not.toBe(at(tb, 'n4').x)

  const lr = new Map(autoLayoutFlow(nodes, edges, 'LR').map((item) => [item.id, item]))
  expect(at(lr, 'n1').x).toBe(0)
  expect(at(lr, 'n2').x).toBe(256)
  expect(at(lr, 'n3').x).toBe(512)
  expect(at(lr, 'n4').x).toBe(512)
  expect(at(lr, 'n3').y).not.toBe(at(lr, 'n4').y)
})

it('exports Mermaid flowchart and sequenceDiagram syntax', () => {
  const flowchart = flowToMermaid(
    [
      { id: 's1', kind: 'start', label: 'Open app' },
      { id: 'a1', kind: 'api', label: 'POST /login' },
      { id: 'f1', kind: 'subflow', label: 'Sessions' },
    ],
    [{ id: 'e1', from: 's1', to: 'a1', label: 'Submit' }],
    'TB',
  )
  expect(flowchart).toContain('flowchart TD')
  expect(flowchart).toContain('s1(["Open app"])')
  expect(flowchart).toContain('a1[["POST /login"]]')
  expect(flowchart).toContain('f1[["↗ Sessions"]]')
  expect(flowchart).toContain('s1 -->|"Submit"| a1')

  const sequence = sequenceToMermaid({
    actors: [
      { id: 'buyer', name: 'Buyer' },
      { id: 'bank', name: 'Bank' },
    ],
    steps: [
      {
        id: 'st1',
        kind: 'note',
        label: '1. Agreement',
        fromActorId: 'buyer',
        toActorId: 'bank',
        style: 'solid',
        epicId: null,
        issueId: null,
        requestId: null,
        targetFlowId: null,
      },
      {
        id: 'st2',
        kind: 'message',
        label: 'Apply loan',
        fromActorId: 'buyer',
        toActorId: 'bank',
        style: 'solid',
        epicId: null,
        issueId: null,
        requestId: null,
        targetFlowId: null,
      },
      {
        id: 'st3',
        kind: 'message',
        label: 'Confirmed',
        fromActorId: 'bank',
        toActorId: 'buyer',
        style: 'dashed',
        epicId: null,
        issueId: null,
        requestId: null,
        targetFlowId: null,
      },
    ],
  })
  expect(sequence).toContain('sequenceDiagram')
  expect(sequence).toContain('participant buyer as Buyer')
  expect(sequence).toContain('Note over buyer,bank: 1. Agreement')
  expect(sequence).toContain('buyer->>bank: Apply loan')
  expect(sequence).toContain('bank-->>buyer: Confirmed')
})
