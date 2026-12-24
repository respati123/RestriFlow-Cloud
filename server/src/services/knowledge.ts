import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { AppError } from '@/lib/errors/app-error'
import { parseInput } from '@/lib/parse-input'
import { type KnowledgeArea, type KnowledgePage, type KnowledgeSummary, type KnowledgeVersion, knowledgePageInput, knowledgeSlug, MAX_KNOWLEDGE_PAGES } from '@/models/knowledge'
import {
  countKnowledgePages,
  findKnowledgeRow,
  findKnowledgeVersion,
  hideKnowledgePage,
  insertKnowledgePage,
  insertKnowledgeVersion,
  listKnowledgeSummaries,
  listKnowledgeVersions,
  updateKnowledgePage,
} from '@/repositories/knowledge.repository'
import { listUserDisciplines } from '@/repositories/planning-audience.repository'
import { requireAccess } from '@/services/access'
import type { Actor } from '@/services/issues'

export interface KnowledgeRights {
  all: boolean
  // The architecture areas a frontend or mobile engineer writes when they may not write everything.
  areas: KnowledgeArea[]
}

const readers = ['owner', 'editor', 'viewer'] as const

async function rightsOf(db: SQL, workspaceId: string, userId: string): Promise<KnowledgeRights> {
  const { role, viaAdmin } = await requireAccess(db, workspaceId, userId, [...readers])
  if (role === 'viewer' || viaAdmin) return { all: false, areas: [] }
  const held = role === 'owner' ? [] : await listUserDisciplines(db, workspaceId, userId)
  if (role === 'owner' || held.some((discipline) => discipline === 'pm' || discipline === 'tech_lead' || discipline === 'backend')) return { all: true, areas: [] }
  return { all: false, areas: (['frontend', 'mobile'] as const).filter((area) => held.includes(area)) }
}

function mayWrite(rights: KnowledgeRights, page: { category: string; area?: string | null }): boolean {
  return rights.all || (page.category === 'architecture' && rights.areas.some((area) => area === page.area))
}

export async function listKnowledge(db: SQL, workspaceId: string, actor: Actor): Promise<{ pages: KnowledgeSummary[]; canWrite: KnowledgeRights }> {
  const canWrite = await rightsOf(db, workspaceId, actor.userId)
  return { pages: await listKnowledgeSummaries(db, workspaceId), canWrite }
}

async function livePage(db: SQL, workspaceId: string, userId: string, slug: string) {
  await requireAccess(db, workspaceId, userId, [...readers])
  const row = await findKnowledgeRow(db, workspaceId, slug)
  if (!row || row.deleted) throw new AppError('KNOWLEDGE_PAGE_NOT_FOUND')
  return row
}

export async function readKnowledgePage(db: SQL, workspaceId: string, actor: Actor, slug: string, version?: number): Promise<KnowledgePage> {
  const { id, deleted: _deleted, ...page } = await livePage(db, workspaceId, actor.userId, slug)
  if (version === undefined || version === page.version) return page
  const old = await findKnowledgeVersion(db, id, version)
  if (!old) throw new AppError('KNOWLEDGE_PAGE_NOT_FOUND')
  return old
}

export async function knowledgeHistory(db: SQL, workspaceId: string, actor: Actor, slug: string): Promise<KnowledgeVersion[]> {
  return listKnowledgeVersions(db, (await livePage(db, workspaceId, actor.userId, slug)).id)
}

export async function saveKnowledgePage(db: SQL, workspaceId: string, actor: Actor, slug: string, input: unknown): Promise<KnowledgePage> {
  const rights = await rightsOf(db, workspaceId, actor.userId)
  if (!knowledgeSlug.safeParse(slug).success) throw new AppError('KNOWLEDGE_INPUT_INVALID')
  const { expectedVersion, ...parsed } = parseInput(knowledgePageInput, input, 'KNOWLEDGE_INPUT_INVALID')
  const content = { ...parsed, area: parsed.area ?? null }
  if (!mayWrite(rights, content)) throw new AppError('ROLE_NOT_ALLOWED')

  await db.begin(async (tx) => {
    const current = await findKnowledgeRow(tx, workspaceId, slug, true)
    // Both what the page is now and what it becomes must be the caller's to write.
    if (current && !current.deleted && !mayWrite(rights, current)) throw new AppError('ROLE_NOT_ALLOWED')
    if (current && !current.deleted && expectedVersion !== current.version) throw new AppError('KNOWLEDGE_CONFLICT', { details: { version: current.version } })
    if (!current && expectedVersion !== undefined) throw new AppError('KNOWLEDGE_CONFLICT')
    if ((!current || current.deleted) && (await countKnowledgePages(tx, workspaceId)) >= MAX_KNOWLEDGE_PAGES) throw new AppError('KNOWLEDGE_LIMIT_REACHED')
    const id = current?.id ?? randomUUID()
    const version = (current?.version ?? 0) + 1
    if (current) await updateKnowledgePage(tx, id, version, content, actor.userId)
    else await insertKnowledgePage(tx, id, workspaceId, slug, content, actor.userId)
    await insertKnowledgeVersion(tx, id, version, content, actor.userId, actor.apiKeyId ?? null)
  })
  return readKnowledgePage(db, workspaceId, actor, slug)
}

export async function deleteKnowledgePage(db: SQL, workspaceId: string, actor: Actor, slug: string): Promise<void> {
  const rights = await rightsOf(db, workspaceId, actor.userId)
  const page = await livePage(db, workspaceId, actor.userId, slug)
  if (!mayWrite(rights, page)) throw new AppError('ROLE_NOT_ALLOWED')
  await hideKnowledgePage(db, page.id)
}
