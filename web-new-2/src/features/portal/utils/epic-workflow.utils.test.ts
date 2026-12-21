import { describe, expect, it } from 'vitest'
import type { AcceptanceCriterion, EpicDocument, EpicDocuments, EpicTicket, EpicUiDesigns } from '../models/portal.model'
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
    coverage: { inDesign: false, inTask: false, hasTestCase: true },
    issues: [],
    testCases: [
      { id: 'tc-1', code: 'TC-1', title: 'Valid login', kind: 'positive', flagged: false },
      { id: 'tc-2', code: 'TC-2', title: 'Wrong password', kind: 'negative', flagged: false },
    ],
  }
}

const approvedUi: EpicUiDesigns = {
  designs: [{ id: 'd-1', title: 'Sign in', url: 'https://stitch.example/s/1', note: '', createdBy: 'ux@example.com', viaKey: null }],
  approvedAt: '2026-11-28T00:00:00Z',
  approvedBy: 'u-1',
  stale: false,
}

function makeTicket(startable: boolean, assigneeId: string | null = 'u-2'): EpicTicket {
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
      assigneeId,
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
      canStart: startable,
      startMissing: [],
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

  it('guides the backend to publish the contract, without waiting for a design document', () => {
    const base = { criteria: [makeCriterion('active')], tickets: [], isPm: false, isTechLead: false, isBackend: true }
    expect(computeEpicNextStep({ ...base, documents: { ...emptyDocs, documents: [makeDoc('spec')] } })).toEqual({
      stage: 'contract',
      kind: 'draft_contract',
      owner: 'backend',
      canAct: true,
    })
    expect(
      computeEpicNextStep({ ...base, documents: { ...emptyDocs, documents: [makeDoc('spec'), makeDoc('contract', 'draft')] } }),
    ).toEqual({ stage: 'contract', kind: 'approve_contract', owner: 'backend', canAct: true })
  })

  it('walks tickets from the PM writing them to the tech lead assigning them', () => {
    const documents = { ...emptyDocs, documents: [makeDoc('spec'), makeDoc('contract')] }
    const base = { documents, criteria: [makeCriterion('active')], isPm: true, isTechLead: true }
    expect(computeEpicNextStep({ ...base, tickets: [] })).toEqual({ stage: 'tickets', kind: 'split_tickets', owner: 'pm', canAct: true })
    expect(computeEpicNextStep({ ...base, tickets: [makeTicket(true), makeTicket(false)] })).toEqual({
      stage: 'tickets',
      kind: 'fix_readiness',
      owner: 'pm',
      canAct: true,
      count: 1,
    })
    expect(computeEpicNextStep({ ...base, tickets: [makeTicket(true), makeTicket(true, null)] })).toEqual({
      stage: 'tickets',
      kind: 'assign_tickets',
      owner: 'tech_lead',
      canAct: true,
      count: 1,
    })
  })

  it('returns ready_for_board when every ticket is startable and assigned', () => {
    expect(
      computeEpicNextStep({
        documents: { ...emptyDocs, documents: [makeDoc('spec'), makeDoc('contract')] },
        criteria: [makeCriterion('active')],
        tickets: [makeTicket(true), makeTicket(true)],
        isPm: false,
        isTechLead: false,
      }),
    ).toEqual({ stage: 'board', kind: 'ready_for_board', owner: 'team', canAct: true, count: 2 })
  })
})

describe('computeEpicNextStep: UI design and test cases', () => {
  const allApproved: EpicDocuments = {
    ...emptyDocs,
    documents: [makeDoc('spec', 'approved'), makeDoc('design', 'approved'), makeDoc('contract', 'approved')],
  }

  it('asks UI/UX for screens, then the PM to approve them, before tickets', () => {
    const noScreens = { ...approvedUi, designs: [], approvedAt: null, approvedBy: null }
    expect(
      computeEpicNextStep({
        documents: allApproved,
        criteria: [makeCriterion()],
        tickets: [],
        uiDesigns: noScreens,
        isPm: false,
        isTechLead: true,
        isUiUx: true,
      }),
    ).toEqual({ stage: 'ui', kind: 'attach_ui_design', owner: 'ui_ux', canAct: true })
    expect(
      computeEpicNextStep({
        documents: allApproved,
        criteria: [makeCriterion()],
        tickets: [],
        uiDesigns: { ...approvedUi, stale: true },
        isPm: true,
        isTechLead: false,
      }),
    ).toEqual({ stage: 'ui', kind: 'approve_ui_design', owner: 'pm', canAct: true })
  })

  it('skips the UI design when every ticket is backend work', () => {
    const noScreens = { ...approvedUi, designs: [], approvedAt: null, approvedBy: null }
    expect(
      computeEpicNextStep({
        documents: allApproved,
        criteria: [makeCriterion()],
        tickets: [makeTicket(true)],
        uiDesigns: noScreens,
        isPm: false,
        isTechLead: false,
      }),
    ).toEqual({ stage: 'board', kind: 'ready_for_board', owner: 'team', canAct: true, count: 1 })
  })

  it('asks QA for a test case per criterion and at least one negative', () => {
    const bare = { ...makeCriterion(), testCases: [] }
    expect(
      computeEpicNextStep({
        documents: allApproved,
        criteria: [bare, makeCriterion()],
        tickets: [makeTicket(true)],
        uiDesigns: approvedUi,
        isPm: false,
        isTechLead: false,
        isQa: true,
      }),
    ).toEqual({ stage: 'criteria', kind: 'write_test_cases', owner: 'qa', canAct: true, count: 1 })
    const positiveOnly = { ...makeCriterion(), testCases: [makeCriterion().testCases[0]] }
    expect(
      computeEpicNextStep({
        documents: allApproved,
        criteria: [positiveOnly],
        tickets: [makeTicket(true)],
        uiDesigns: approvedUi,
        isPm: false,
        isTechLead: false,
      }),
    ).toEqual({ stage: 'criteria', kind: 'write_test_cases', owner: 'qa', canAct: false, count: 0 })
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
