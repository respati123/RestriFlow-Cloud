import { createHash } from 'node:crypto'
import type { SQL } from 'bun'
import { EPIC_DOCUMENT_SECTIONS, parseSections } from '@/models/epic-document'
import type { KnowledgePage } from '@/models/knowledge'
import { flowDiagramToMermaid } from '@/models/product-flow'
import { listAcceptanceCriteria } from '@/repositories/acceptance-criteria.repository'
import { listKnowledgePages, listPublishedDocuments, type PublishedDocumentRow } from '@/repositories/knowledge.repository'
import { listAllProductFlowRows } from '@/repositories/product-flows.repository'
import { listProjects } from '@/repositories/projects.repository'
import { requireAccess } from '@/services/access'
import { docsTree } from '@/services/branch-changes'
import { searchCollectionRequests } from '@/services/collection-search'
import type { Actor } from '@/services/issues'

const MAX_REQUESTS = 1000

export interface KnowledgeExport {
  version: string
  // Relative path to Markdown text. INDEX.md names every other file.
  files: Record<string, string>
}

interface Section {
  heading: string
  lines: string[]
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()
const link = (title: string, path: string, note: string) => `- [${oneLine(title).replace(/[[\]]/g, '')}](${path})${note ? `: ${oneLine(note)}` : ''}`

function pageFile(page: KnowledgePage): string {
  const where = page.area ? `${page.category}, ${page.area}` : page.category
  return `# ${oneLine(page.title)}\n\n> ${page.summary}\n> ${where}. Slug ${page.slug}, version ${page.version}.\n\n${page.body}\n`
}

function writtenPages(pages: KnowledgePage[], files: Record<string, string>): Section {
  const lines = pages.map((page) => {
    const path = `pages/${page.slug}.md`
    files[path] = pageFile(page)
    return link(page.title, path, `${page.summary} (${page.area ? `${page.area} ` : ''}${page.category})`)
  })
  return { heading: 'Pages', lines }
}

function documentText(document: PublishedDocumentRow): string {
  const sections = parseSections(document.kind, document.content)
  if (document.kind === 'spec') return sections.body ?? ''
  return EPIC_DOCUMENT_SECTIONS[document.kind].map((name) => `### ${name}\n\n${sections[name] ?? ''}`).join('\n\n')
}

async function epics(db: SQL, workspaceId: string, files: Record<string, string>): Promise<Section> {
  const byEpic = new Map<string, PublishedDocumentRow[]>()
  for (const document of await listPublishedDocuments(db, workspaceId)) byEpic.set(document.issueId, [...(byEpic.get(document.issueId) ?? []), document])
  const lines: string[] = []
  // shortcut: one criteria query per published epic, join them when a workspace has hundreds of epics
  for (const [epicId, documents] of byEpic) {
    const { key, code, title } = documents[0]
    const name = `${code ?? key} ${title}`
    const criteria = (await listAcceptanceCriteria(db, epicId))
      .filter((criterion) => criterion.status === 'active')
      .map((criterion) => `### AC ${criterion.number}: ${oneLine(criterion.title)}\n\n- Given ${criterion.given}\n- When ${criterion.when}\n${criterion.then.map((item) => `- Then ${item}`).join('\n')}`)
    const parts = documents.map((document) => `## ${document.kind}\n\n${documentText(document)}`)
    if (criteria.length > 0) parts.push(`## Acceptance criteria\n\n${criteria.join('\n\n')}`)
    const path = `epics/${key}.md`
    files[path] = `# ${oneLine(name)}\n\n${parts.join('\n\n')}\n`
    lines.push(link(name, path, documents.map((document) => document.kind).join(', ')))
  }
  return { heading: 'Epics (published documents)', lines }
}

async function flows(db: SQL, workspaceId: string, files: Record<string, string>): Promise<Section> {
  const lines: string[] = []
  for (const project of await listProjects(db, workspaceId)) {
    for (const flow of await listAllProductFlowRows(db, project.id)) {
      const path = `flows/${flow.id}.md`
      const mermaid = flowDiagramToMermaid(flow.diagramKind, flow.nodes, flow.edges, flow.sequence)
      files[path] = `# ${oneLine(flow.name)}\n\n${flow.description}\n\n\`\`\`mermaid\n${mermaid}\n\`\`\`\n`
      lines.push(link(flow.name, path, flow.description.slice(0, 200)))
    }
  }
  return { heading: 'Product flows', lines: lines.sort() }
}

// A path only: the host, the user info and the query string can carry secrets.
function pathOnly(url: string): string {
  const path = url
    .split(/[?#]/)[0]
    .replace(/^\{\{[^}]+\}\}/, '')
    .replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, '')
    .replace(/^[^/{]*[.:@][^/]*/, '')
  return path || '/'
}

async function apiRequests(db: SQL, workspaceId: string, files: Record<string, string>): Promise<Section> {
  const requests = searchCollectionRequests({ tree: await docsTree(db, workspaceId) }, {}, MAX_REQUESTS)
  if (requests.length === 0) return { heading: 'API', lines: [] }
  const rows = requests.map((request) => `- ${request.method} ${oneLine(pathOnly(request.url))} ${oneLine(request.name)}`)
  files['api-requests.md'] = `# API requests in the shared collections\n\nRead one in full with api_requests_search and the api_request tools.\n\n${rows.join('\n')}\n`
  return { heading: 'API', lines: [link('API requests', 'api-requests.md', `${requests.length} requests, method and path`)] }
}

function indexFile(sections: Section[]): string {
  const body = sections
    .filter((section) => section.lines.length > 0)
    .map((section) => `## ${section.heading}\n\n${section.lines.join('\n')}`)
  return [
    '# Project knowledge',
    'Open a file only when the task needs it. These are read-only copies of RestriFlow: change a page with knowledge_save.',
    ...body,
    'Database schema is not copied here: read it with the dbdesign_ tools.',
  ].join('\n\n') + '\n'
}

// Every member gets the same files, so the version can tell any of them that their copy is old.
export async function exportKnowledge(db: SQL, workspaceId: string, actor: Actor): Promise<KnowledgeExport> {
  await requireAccess(db, workspaceId, actor.userId, ['owner', 'editor', 'viewer'])
  const files: Record<string, string> = {}
  const sections = [
    writtenPages(await listKnowledgePages(db, workspaceId), files),
    await epics(db, workspaceId, files),
    await flows(db, workspaceId, files),
    await apiRequests(db, workspaceId, files),
  ]
  files['INDEX.md'] = indexFile(sections)
  const hash = createHash('sha256')
  for (const path of Object.keys(files).sort()) hash.update(`${path}\0${files[path]}\0`)
  return { version: hash.digest('hex').slice(0, 12), files }
}
