import { isRecord } from '@/lib/validation'
import { contractPath } from '@/services/stories'

// folderId is the request's own folder, or null at the top level. It is the parentId api_folder_create takes.
export type FoundRequest = { id: string; name: string; method: string; url: string; path: string; folder: string; folderId: string | null }

const LIMIT = 50

// Requests in a workspace collection whose name, url, or folder contains the query, optionally of one method.
// The agent uses the id with story_link_api_contract.
export function searchCollectionRequests(snapshot: unknown, filter: { query?: string; method?: string }, limit = LIMIT): FoundRequest[] {
  const query = filter.query?.trim().toLowerCase() ?? ''
  const method = filter.method?.trim().toUpperCase() ?? ''
  const found: FoundRequest[] = []
  const walk = (nodes: unknown, folders: string[], folderId: string | null) => {
    if (!Array.isArray(nodes)) return
    for (const node of nodes) {
      if (found.length >= limit || !isRecord(node)) continue
      if (node.kind === 'folder') walk(node.children, [...folders, String(node.name ?? '')], typeof node.id === 'string' ? node.id : null)
      if (node.kind !== 'request' || typeof node.id !== 'string') continue
      const request = { id: node.id, name: String(node.name ?? ''), method: String(node.method ?? 'GET').toUpperCase(), url: String(node.url ?? ''), folder: folders.join(' / ') }
      const text = `${request.name} ${request.url} ${request.folder}`.toLowerCase()
      if ((!method || request.method === method) && (!query || text.includes(query))) found.push({ ...request, path: contractPath(request.url), folderId })
    }
  }
  if (isRecord(snapshot)) walk(snapshot.tree, [], null)
  return found
}
