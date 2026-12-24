// The documents an epic holds: the PM's spec, the tech lead's optional design, and the backend's API contract.
// The design and the contract both wait for the published spec.
export const EPIC_DOCUMENT_KINDS = ['spec', 'design', 'contract'] as const
export type EpicDocumentKind = (typeof EPIC_DOCUMENT_KINDS)[number]

export function isEpicDocumentKind(value: unknown): value is EpicDocumentKind {
  return (EPIC_DOCUMENT_KINDS as readonly unknown[]).includes(value)
}

// The sections of each document, from the team artifact standard. Every one must be filled in, "None" included.
// The spec is one free Markdown text. Acceptance criteria are records of their own.
export const EPIC_DOCUMENT_SECTIONS: Record<EpicDocumentKind, readonly string[]> = {
  spec: ['body'],
  design: ['summary', 'currentState', 'architecture', 'options', 'dataModel', 'apiSurface', 'perRepo', 'security', 'rollout', 'observability', 'risks', 'openQuestions'],
  contract: ['summary', 'endpoints', 'errors', 'breakingChanges'],
}

// The document a kind is built from. The spec stands first.
export const EPIC_DOCUMENT_SOURCE: Record<EpicDocumentKind, EpicDocumentKind | null> = { spec: null, design: 'spec', contract: 'spec' }

// Whoever writes a document publishes it: the PM the spec, the tech lead the design, the backend the contract.
export const EPIC_DOCUMENT_OWNER: Record<EpicDocumentKind, 'pm' | 'tech_lead' | 'backend'> = { spec: 'pm', design: 'tech_lead', contract: 'backend' }

export const SECTION_MAX_LENGTH = 20_000
// Room for the eleven sections of 20,000 characters a spec could hold before, so every old spec can still be saved.
export const SPEC_MAX_LENGTH = 250_000

export type EpicDocumentSections = Record<string, string>

// The named sections a spec had before it became one text, with their headings in that text.
const OLD_SPEC_SECTIONS: Record<string, string> = {
  problem: 'Problem',
  goals: 'Goals',
  users: 'Users',
  decisions: 'Decisions',
  businessRules: 'Business rules',
  flows: 'Flows',
  nonFunctional: 'Non-functional',
  impact: 'Impact',
  dependencies: 'Dependencies',
  outOfScope: 'Out of scope',
  openQuestions: 'Open questions',
}

const isWritten = (value: unknown): value is string => typeof value === 'string' && !['', 'none', '-', '—'].includes(value.trim().toLowerCase())

// Stored versions and installed agent kits still use the named sections, so they are joined into the text here.
export function joinOldSpec(kind: EpicDocumentKind, sections: Record<string, unknown>): Record<string, unknown> {
  if (kind !== 'spec' || 'body' in sections) return sections
  const others = Object.entries(sections).filter(([name]) => !Object.hasOwn(OLD_SPEC_SECTIONS, name))
  const body = Object.entries(OLD_SPEC_SECTIONS)
    .flatMap(([name, heading]) => {
      const text = sections[name]
      return isWritten(text) ? [`## ${heading}\n\n${text.trim()}`] : []
    })
    .join('\n\n')
  return { ...Object.fromEntries(others), body }
}

// The sections that are missing or blank, in the order of the standard. Unknown names are reported apart.
export function checkSections(kind: EpicDocumentKind, sections: Record<string, unknown>): { missing: string[]; unknown: string[] } {
  const expected = EPIC_DOCUMENT_SECTIONS[kind]
  const missing = expected.filter((name) => {
    const value = sections[name]
    return typeof value !== 'string' || value.trim() === ''
  })
  const unknown = Object.keys(sections).filter((name) => !expected.includes(name))
  return { missing, unknown }
}

// The sections as stored: trimmed, in the order of the standard.
export function normalizeSections(kind: EpicDocumentKind, sections: Record<string, unknown>): EpicDocumentSections {
  return Object.fromEntries(EPIC_DOCUMENT_SECTIONS[kind].map((name) => [name, String(sections[name]).trim()]))
}

export function parseSections(kind: EpicDocumentKind, content: string): EpicDocumentSections {
  try {
    const parsed = JSON.parse(content) as unknown
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (joinOldSpec(kind, parsed as EpicDocumentSections) as EpicDocumentSections) : {}
  } catch {
    return {}
  }
}

export interface DocumentState {
  status: string
  // True when the document it was built from has a newer version than the one it was built on.
  stale: boolean
}

// Why a kind cannot be drafted or approved yet, or null when it can. A design or contract needs an approved spec that
// has not moved on since.
export function blockedBy(kind: EpicDocumentKind, live: Partial<Record<EpicDocumentKind, DocumentState>>): string | null {
  const sourceKind = EPIC_DOCUMENT_SOURCE[kind]
  if (sourceKind === null) return null
  const source = live[sourceKind]
  if (!source || source.status !== 'approved') return `${sourceKind}_approved`
  if (source.stale) return `${sourceKind}_current`
  return null
}
