import type { ApiNode, KeyValueRow, RequestBodyField, ResponseExample } from '../models/portal.model'
import { isSensitiveName, MASKED_VALUE, redactText } from './documentation-redaction'

export type DiffStatus = 'added' | 'modified' | 'removed'

export interface DiffLine {
  type: 'context' | 'add' | 'remove'
  text: string
}

export interface NodeDiff {
  id: string
  path: string
  kind: 'folder' | 'request'
  method?: string
  status: DiffStatus
  lines: DiffLine[]
  additions: number
  deletions: number
}

interface FlatNode {
  path: string
  node: ApiNode
}

function flattenTree(nodes: ApiNode[], prefix = '', out = new Map<string, FlatNode>()): Map<string, FlatNode> {
  for (const node of nodes) {
    const path = prefix ? `${prefix} / ${node.name}` : node.name
    out.set(node.id, { path, node })
    if (node.children?.length) flattenTree(node.children, path, out)
  }
  return out
}

// The diff is shown to every reader of the workspace, so it masks secrets the same way the endpoint page does.
const maskRows = <T extends KeyValueRow | RequestBodyField>(rows: T[]): T[] =>
  rows.map(row => (isSensitiveName(row.name) ? { ...row, value: MASKED_VALUE } : row))

const maskResponses = (responses: ResponseExample[]): ResponseExample[] =>
  responses.map(response => ({
    ...response,
    content: response.content.map(content => ({ ...content, example: redactText(content.example) })),
  }))

function serializeNode(node: ApiNode, path: string): string {
  if (node.kind === 'folder') {
    return JSON.stringify({ kind: 'folder', path, name: node.name }, null, 2)
  }
  const clean = {
    kind: 'request',
    path,
    name: node.name,
    method: node.method ?? 'GET',
    url: redactText(node.url ?? ''),
    ...(node.deprecated ? { deprecated: true, deprecationReason: node.deprecationReason ?? '' } : {}),
    ...(node.params?.length ? { params: maskRows(node.params) } : {}),
    ...(node.pathParams?.length ? { pathParams: maskRows(node.pathParams) } : {}),
    ...(node.headers?.length ? { headers: maskRows(node.headers) } : {}),
    ...(node.auth && node.auth.type !== 'none' ? { auth: { type: node.auth.type } } : {}),
    ...(node.bodyMode ? { bodyMode: node.bodyMode } : {}),
    ...(node.body ? { body: redactText(node.body) } : {}),
    ...(node.bodyFields?.length ? { bodyFields: maskRows(node.bodyFields) } : {}),
    ...(node.documentation ? { documentation: redactText(node.documentation) } : {}),
    ...(node.responses?.length ? { responses: maskResponses(node.responses) } : {}),
  }
  return JSON.stringify(clean, null, 2)
}

export function computeLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const before = beforeText ? beforeText.split('\n') : []
  const after = afterText ? afterText.split('\n') : []
  const m = before.length
  const n = after.length

  if (m * n > 20000) {
    return [
      ...before.map(text => ({ type: 'remove' as const, text })),
      ...after.map(text => ({ type: 'add' as const, text })),
    ]
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0))
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = before[i] === after[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }

  const lines: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < m && j < n) {
    if (before[i] === after[j]) {
      lines.push({ type: 'context', text: before[i] })
      i += 1
      j += 1
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({ type: 'remove', text: before[i] })
      i += 1
    } else {
      lines.push({ type: 'add', text: after[j] })
      j += 1
    }
  }
  while (i < m) {
    lines.push({ type: 'remove', text: before[i] })
    i += 1
  }
  while (j < n) {
    lines.push({ type: 'add', text: after[j] })
    j += 1
  }
  return lines
}

export function diffTrees(parentTree: ApiNode[], currentTree: ApiNode[]): NodeDiff[] {
  const beforeMap = flattenTree(parentTree)
  const afterMap = flattenTree(currentTree)
  const diffs: NodeDiff[] = []

  for (const [id, after] of afterMap) {
    const before = beforeMap.get(id)
    const afterText = serializeNode(after.node, after.path)
    if (!before) {
      const lines = computeLineDiff('', afterText)
      diffs.push({
        id,
        path: after.path,
        kind: after.node.kind,
        method: after.node.method,
        status: 'added',
        lines,
        additions: lines.length,
        deletions: 0,
      })
      continue
    }
    const beforeText = serializeNode(before.node, before.path)
    if (beforeText !== afterText) {
      const lines = computeLineDiff(beforeText, afterText)
      diffs.push({
        id,
        path: after.path,
        kind: after.node.kind,
        method: after.node.method,
        status: 'modified',
        lines,
        additions: lines.filter(l => l.type === 'add').length,
        deletions: lines.filter(l => l.type === 'remove').length,
      })
    }
  }

  for (const [id, before] of beforeMap) {
    if (afterMap.has(id)) continue
    const beforeText = serializeNode(before.node, before.path)
    const lines = computeLineDiff(beforeText, '')
    diffs.push({
      id,
      path: before.path,
      kind: before.node.kind,
      method: before.node.method,
      status: 'removed',
      lines,
      additions: 0,
      deletions: lines.length,
    })
  }

  return diffs
}
