import { z } from 'zod'

export const KNOWLEDGE_CATEGORIES = ['product', 'business', 'architecture', 'flow', 'glossary', 'convention', 'repo', 'decision'] as const
export const KNOWLEDGE_AREAS = ['backend', 'frontend', 'mobile'] as const
export type KnowledgeArea = (typeof KNOWLEDGE_AREAS)[number]
export const MAX_KNOWLEDGE_PAGES = 200

export const knowledgeSlug = z.string().max(80).regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)

export const knowledgePageInput = z
  .object({
    title: z.string().trim().min(1).max(180),
    // One line for the index: when an agent should open the page.
    summary: z.string().trim().min(1).max(300).regex(/^[^\r\n]*$/),
    category: z.enum(KNOWLEDGE_CATEGORIES),
    area: z.enum(KNOWLEDGE_AREAS).nullish(),
    body: z.string().max(50_000),
    expectedVersion: z.number().int().positive().optional(),
  })
  .refine((page) => !page.area || page.category === 'architecture', { path: ['area'], message: 'Only an architecture page has an area.' })

export interface KnowledgeSummary {
  slug: string
  title: string
  summary: string
  category: (typeof KNOWLEDGE_CATEGORIES)[number]
  area: KnowledgeArea | null
  version: number
  updatedAt: Date
  updatedBy: string
}

export type KnowledgePage = KnowledgeSummary & { body: string }

export interface KnowledgeVersion {
  version: number
  savedAt: Date
  savedBy: string
}
