export const KNOWLEDGE_CATEGORIES = ['product', 'business', 'architecture', 'flow', 'glossary', 'convention', 'repo', 'decision'] as const
export const KNOWLEDGE_AREAS = ['backend', 'frontend', 'mobile'] as const
export type KnowledgeCategory = (typeof KNOWLEDGE_CATEGORIES)[number]
export type KnowledgeArea = (typeof KNOWLEDGE_AREAS)[number]

export interface KnowledgeSummary {
  slug: string
  title: string
  summary: string
  category: KnowledgeCategory
  area: KnowledgeArea | null
  version: number
  updatedAt: string
  updatedBy: string
}

export type KnowledgePage = KnowledgeSummary & { body: string }

export interface KnowledgeRights {
  all: boolean
  areas: KnowledgeArea[]
}

export interface KnowledgeVersion {
  version: number
  savedAt: string
  savedBy: string
}

export interface KnowledgeDraft {
  title: string
  summary: string
  category: KnowledgeCategory
  area: KnowledgeArea | null
  body: string
  expectedVersion?: number
}

export const canWriteAny = (rights: KnowledgeRights) => rights.all || rights.areas.length > 0

// Mirrors the server rule, so only actions that will be accepted are offered.
export const canWritePage = (rights: KnowledgeRights, page: { category: KnowledgeCategory; area: KnowledgeArea | null }) =>
  rights.all || (page.category === 'architecture' && rights.areas.some((area) => area === page.area))

export function emptyDraft(rights: KnowledgeRights): KnowledgeDraft {
  return rights.all
    ? { title: '', summary: '', category: 'product', area: null, body: '' }
    : { title: '', summary: '', category: 'architecture', area: rights.areas[0] ?? null, body: '' }
}

export const slugOf = (title: string) =>
  title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 80)
    .replace(/^-+|-+$/g, '')
