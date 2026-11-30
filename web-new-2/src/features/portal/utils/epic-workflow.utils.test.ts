import { describe, expect, it } from 'vitest'
import type { AcceptanceCriterion, EpicDocument, EpicDocuments, EpicTicket } from '../models/portal.model'
import { computeEpicNextStep, isPopulatedSection, summarizeEpicGates } from './epic-workflow.utils'

function makeDoc(kind: 'spec' | 'design' | 'contract', status: 'draft' | 'approved' = 'approved', stale = false): EpicDocument {
  return {
    id: `doc-${kind}`,
    epicId: 'ep-1',
    kind,
    title: kind,
    status,
    version: 1,
    sections: {},
    sourceDocumentId: null,
    sourceVersion: null,
    stale,
    approvedBy: status === 'approved' ? 'u-1' : null,
    approvedAt: status === 'approved' ? '2026-11-27T00:00:00Z' : null,
    createdBy: 'u-1',
    updatedAt: '2026-11-27T00:00:00Z',
  }
}

function makeCriterion(status: 'active' | 'struck' = 'active'): AcceptanceCriterion {
  return {
    id: 'ac-1',
    number: 1,
    code: 'AC1',
    ref: 'AUTH-001#AC1',
    flow: 'Sign in',
    title: 'Valid login',
    given: 'User exists',
    when: 'Logs in',
    // biome-ignore lint/suspicious/noThenProperty: then is the Given/When/Then field of the ticket contract the API stores
    then: ['Returns 200'],
    status,
    struckReason: null,
    struckAt: null,
    designMapping: [],
    coverage: { inDesign: false, inTask: false, hasTestCase: false },
    issues: [],
    testCases: [],
  }
}

function makeTicket(startable: boolean): EpicTicket {
  return {
    issue: {
      id: startable ? 't-1' : 't-2',
      projectId: 'p-1',
      number: 1,
      key: 'AD-1',
      type: 'task',
      parentId: 'ep-1',
      title: 'Endpoint',
      description: '',
      acceptanceCriteria: '',
      status: 'todo',
      points: 3,
      priority: 'medium',
      rank: 100,
      sprintId: null,
      role: 'backend',
      assigneeId: null,
      assigneeEmail: null,
      startDate: null,
      dueDate: null,
      publishedAt: '2026-11-27T00:00:00Z',
      createdBy: 'u-1',
      createdAt: '2026-11-27T00:00:00Z',
      updatedAt: '2026-11-27T00:00:00Z',
    },
    details: {
      repo: 'cloud/server',
      goal: 'Goal',
      scope: 'Scope',
      designNotes: 'Notes',
      codeFollow: 'routes/sessions.ts',
      codeTouch: 'routes/sessions.ts',
      ticketAcs: [],
      requiredTests: [],
      outOfScope: 'Other',
      skills: ['bun'],
      size: 'M',
      usesApi: true,
      openQuestions: '',
    },
    readiness: {
      ready: startable,
      failing: startable ? [] : [{ item: 1, rule: 'Goal', reason: 'Missing goal' }],
      override: null,
      startable,
    },
    dependsOn: [],
  }
}

const emptyDocs: EpicDocuments = { documents: [], blocked: { spec: null, design: 'spec', contract: 'design' } }

describe('computeEpicNextStep', () => {
  it('guides PM from draft_spec to add_criteria then approve_spec', () => {
    expect(computeEpicNextStep({ documents: emptyDocs, criteria: [], tickets: [], isPm: true, isTechLead: false })).toEqual({
      stage: 'spec',
      kind: 'draft_spec',
      owner: 'pm',
      canAct: true,
    })

    expect(
      computeEpicNextStep({
        documents: { ...emptyDocs, documents: [makeDoc('spec', 'draft')] },
        criteria: [],
        tickets: [],
        isPm: true,
        isTechLead: false,
      }),
    ).toEqual({ stage: 'spec', kind: 'add_criteria', owner: 'pm', canAct: true })

    expect(
      computeEpicNextStep({
        documents: { ...emptyDocs, documents: [makeDoc('spec', 'draft')] },
        criteria: [makeCriterion('active')],
        tickets: [],
        isPm: false,
        isTechLead: true,
      }),
    ).toEqual({ stage: 'spec', kind: 'approve_spec', owner: 'pm', canAct: false })
  })

  it('guides Tech Lead through design (including stale), contract, split_tickets, and fix_readiness', () => {
    expect(
      computeEpicNextStep({
        documents: { ...emptyDocs, documents: [makeDoc('spec', 'approved'), makeDoc('design', 'approved', true)] },
        criteria: [makeCriterion('active')],
        tickets: [],
        isPm: false,
        isTechLead: true,
      }),
    ).toEqual({ stage: 'design', kind: 'approve_design', owner: 'tech_lead', canAct: true })

    expect(
      computeEpicNextStep({
        documents: {
          ...emptyDocs,
          documents: [makeDoc('spec', 'approved'), makeDoc('design', 'approved'), makeDoc('contract', 'approved')],
        },
        criteria: [makeCriterion('active')],
        tickets: [],
        isPm: false,
        isTechLead: true,
      }),
    ).toEqual({ stage: 'tickets', kind: 'split_tickets', owner: 'tech_lead', canAct: true })

    expect(
      computeEpicNextStep({
        documents: {
          ...emptyDocs,
          documents: [makeDoc('spec', 'approved'), makeDoc('design', 'approved'), makeDoc('contract', 'approved')],
        },
        criteria: [makeCriterion('active')],
        tickets: [makeTicket(true), makeTicket(false)],
        isPm: false,
        isTechLead: true,
      }),
    ).toEqual({ stage: 'tickets', kind: 'fix_readiness', owner: 'tech_lead', canAct: true, count: 1 })
  })

  it('returns ready_for_board when every ticket is startable', () => {
    expect(
      computeEpicNextStep({
        documents: {
          ...emptyDocs,
          documents: [makeDoc('spec', 'approved'), makeDoc('design', 'approved'), makeDoc('contract', 'approved')],
        },
        criteria: [makeCriterion('active')],
        tickets: [makeTicket(true), makeTicket(true)],
        isPm: false,
        isTechLead: false,
      }),
    ).toEqual({ stage: 'board', kind: 'ready_for_board', owner: 'team', canAct: true, count: 2 })
  })
})

describe('epic overview helpers', () => {
  it('filters unpopulated None and placeholder sections', () => {
    expect(isPopulatedSection(undefined)).toBe(false)
    expect(isPopulatedSection('')).toBe(false)
    expect(isPopulatedSection('   ')).toBe(false)
    expect(isPopulatedSection('None')).toBe(false)
    expect(isPopulatedSection('none')).toBe(false)
    expect(isPopulatedSection('—')).toBe(false)
    expect(isPopulatedSection('Users authenticate via cookie.')).toBe(true)
  })

  it('summarizes epic gate visual states and execution readiness bucket', () => {
    const partial = summarizeEpicGates({
      documents: {
        documents: [makeDoc('spec', 'approved'), makeDoc('design', 'approved', true)],
        blocked: { spec: null, design: null, contract: 'design' },
      },
      workIssues: [makeTicket(true).issue],
      epicId: 'ep-1',
    })
    expect(partial).toEqual({
      spec: 'approved',
      design: 'stale',
      contract: 'blocked',
      ticketsReady: false,
      bucket: 'needs_action',
    })

    const ready = summarizeEpicGates({
      documents: {
        documents: [makeDoc('spec', 'approved'), makeDoc('design', 'approved'), makeDoc('contract', 'approved')],
        blocked: { spec: null, design: null, contract: null },
      },
      workIssues: [makeTicket(true).issue],
      epicId: 'ep-1',
    })
    expect(ready).toEqual({
      spec: 'approved',
      design: 'approved',
      contract: 'approved',
      ticketsReady: true,
      bucket: 'ready',
    })
  })
})
