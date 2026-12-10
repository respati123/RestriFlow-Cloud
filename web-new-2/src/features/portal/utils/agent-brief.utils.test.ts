import { expect, it } from 'vitest'
import type { Issue, Ticket } from '../models/portal.model'
import { agentBrief } from './agent-brief.utils'

const baseEpic: Issue = {
  id: 'ep-1',
  projectId: 'p-1',
  number: 1,
  key: 'CLOUD-1',
  featureCode: 'AUTH-001',
  type: 'epic',
  parentId: null,
  title: 'Desktop sign in',
  description: '',
  acceptanceCriteria: '',
  status: null,
  points: null,
  priority: 'medium',
  rank: null,
  sprintId: null,
  role: null,
  assigneeId: null,
  assigneeEmail: null,
  startDate: null,
  dueDate: null,
  publishedAt: '2026-11-27T00:00:00Z',
  createdBy: 'u-1',
  createdAt: '2026-11-27T00:00:00Z',
  updatedAt: '2026-11-27T00:00:00Z',
}

const makeTicket = (startable: boolean): Ticket => ({
  issue: {
    ...baseEpic,
    id: 'tk-1',
    number: 2,
    key: 'CLOUD-2',
    ticketCode: 'AUTH-001-BE-1',
    type: 'task',
    parentId: 'ep-1',
    title: 'Seal session box',
    status: 'todo',
    role: 'backend',
    size: 'M',
    isTicket: true,
  },
  details: {
    repo: 'cloud/server',
    goal: 'Seal session token for desktop login.',
    scope: 'POST /api/desktop-login/approve only.',
    designNotes: 'Use X25519 sealed box.',
    codeFollow: 'routes/sessions.ts',
    codeTouch: 'routes/desktop.ts',
    // biome-ignore lint/suspicious/noThenProperty: then is the Given/When/Then field of the ticket contract the API stores
    ticketAcs: [{ given: 'Valid key', when: 'Approve called', then: ['Returns 200'] }],
    requiredTests: [{ case: 'Rejects malformed key', unhappy: true }],
    outOfScope: 'Do not touch OIDC routes.',
    skills: ['bun', 'typescript'],
    size: 'M',
    usesApi: true,
    openQuestions: '',
  },
  readiness: {
    ready: startable,
    startable,
    canStart: startable,
    startMissing: [],
    override: null,
    failing: startable ? [] : [{ item: 3, rule: 'Contract approved', reason: 'contract not approved' }],
  },
})

it('includes scope boundaries, required tests, and only real MCP tools', () => {
  const text = agentBrief(makeTicket(true), baseEpic, 'ws-1')
  expect(text).toContain('AUTH-001-BE-1')
  expect(text).toContain('OUT OF SCOPE — DO NOT TOUCH:')
  expect(text).toContain('Do not touch OIDC routes.')
  expect(text).toContain('[unhappy] Rejects malformed key')
  expect(text).toContain('ticket_read')
  expect(text).toContain('epic_documents_read')
  expect(text).toContain('acceptance_criteria_list')
  expect(text).toContain('product_flow_read')
  expect(text).not.toContain('flow_diagram_read')
  expect(text).not.toContain('apm_')
  expect(text).not.toContain('This ticket is not ready.')
})

it('prepends a do-not-start warning when ticket is not startable', () => {
  const text = agentBrief(makeTicket(false), baseEpic, 'ws-1')
  expect(text.startsWith('This ticket is not ready. Do not start.')).toBe(true)
  expect(text).toContain('Rule 3: contract not approved')
})
