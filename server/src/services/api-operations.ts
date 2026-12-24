import { createHash, randomUUID } from 'node:crypto'
import { AppError } from '@/lib/errors/app-error'
import { redactText } from '@/lib/redaction'
import { isRecord, validateTree } from '@/lib/validation'
import type { TreeNode } from '@/models/workspace'
import { authSecrets, hasRedactedMarker, holdsSecret, isSensitiveName, maskValue, redactedMarker } from '@/services/api-secrets'

// The changes an agent sends for one collection. Each one is applied in order to the collection tree.
export type ApiOperation =
  | { action: 'create_folder'; parentId: string | null; name: string; ref?: string }
  | { action: 'create_request'; parentId: string | null; request: Record<string, unknown> }
  | { action: 'update_request'; requestId: string; patch: Record<string, unknown> }
  | { action: 'rename_folder'; folderId: string; name: string }
  | { action: 'move_node'; nodeId: string; parentId: string | null; index?: number }
  | { action: 'deprecate_request'; requestId: string; deprecated: boolean; reason?: string }
  | { action: 'delete_node'; nodeId: string }

const maxOperations = 100
const maxName = 160
const operationFields: Record<ApiOperation['action'], string[]> = {
  create_folder: ['action', 'parentId', 'name', 'ref'],
  create_request: ['action', 'parentId', 'request'],
  update_request: ['action', 'requestId', 'patch'],
  rename_folder: ['action', 'folderId', 'name'],
  move_node: ['action', 'nodeId', 'parentId', 'index'],
  deprecate_request: ['action', 'requestId', 'deprecated', 'reason'],
  delete_node: ['action', 'nodeId'],
}
// The request fields an agent may write. Scripts are not in the list: they run on the machine that opens the request.
const requestFields = ['name', 'method', 'url', 'body', 'bodyMode', 'bodyFields', 'bodyVariables', 'bodyMimeType', 'bodyFileName', 'headers', 'params', 'pathParams', 'auth', 'documentation', 'responses', 'deprecated', 'deprecationReason']
const scriptFields = ['preScript', 'postScript']

const invalid = () => new AppError('BRANCH_OPERATION_INVALID')
const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.length <= max
const isOptionalText = (value: unknown, max: number) => value === undefined || isText(value, max)

// Checks the shape of the list and of each operation. What an operation does to the tree is checked by applyApiOperations.
export function parseApiOperations(input: unknown): ApiOperation[] {
  if (!Array.isArray(input) || input.length === 0 || input.length > maxOperations) throw invalid()
  return input.map((raw) => {
    if (!isRecord(raw) || typeof raw.action !== 'string' || !(raw.action in operationFields)) throw invalid()
    const action = raw.action as ApiOperation['action']
    if (Object.keys(raw).some((key) => !operationFields[action].includes(key))) throw invalid()
    if (!operationShapeIsValid(action, raw)) throw invalid()
    return raw as ApiOperation
  })
}

function operationShapeIsValid(action: ApiOperation['action'], raw: Record<string, unknown>): boolean {
  const parentOk = raw.parentId === undefined || raw.parentId === null || typeof raw.parentId === 'string'
  switch (action) {
    case 'create_folder':
      return parentOk && isText(raw.name, maxName) && raw.name.trim() !== '' && (raw.ref === undefined || (isText(raw.ref, 64) && raw.ref.trim() !== ''))
    case 'create_request':
      return parentOk && isRecord(raw.request)
    case 'update_request':
      return typeof raw.requestId === 'string' && isRecord(raw.patch)
    case 'rename_folder':
      return typeof raw.folderId === 'string' && isText(raw.name, maxName) && raw.name.trim() !== ''
    case 'move_node':
      return typeof raw.nodeId === 'string' && parentOk && (raw.index === undefined || (Number.isInteger(raw.index) && (raw.index as number) >= 0))
    case 'deprecate_request':
      return typeof raw.requestId === 'string' && typeof raw.deprecated === 'boolean' && isOptionalText(raw.reason, 4096)
    case 'delete_node':
      return typeof raw.nodeId === 'string'
  }
}

type NewId = () => string

// The ids one waiting change gives its new items. A desktop pulls the same change more than once, so they must not move.
function idsFor(seed: string): NewId {
  let count = 0
  return () => {
    const hex = createHash('sha256').update(`${seed}:${count++}`).digest('hex')
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
  }
}

// Applies the operations to the API docs tree and returns the new tree. Throws on the first change that does not fit.
// A folder created with a ref can be the parentId of a later operation in the same list: the ref names it before the server gives it an id.
// seed is the id of the change, for one that may be applied again. Without it the new ids are random.
// accepted is set for a waiting change: its literals were checked when it came in, and a rule added since must not strand its branch.
// An item it creates that is in the tree already, from a commit that took a part of the change, is left as it is.
export function applyApiOperations(tree: TreeNode[], operations: ApiOperation[], seed?: string, accepted = false): TreeNode[] {
  const newId: NewId = seed ? idsFor(seed) : randomUUID
  let next = structuredClone(tree)
  const folderIds = new Map<string, string>()
  for (const raw of operations) {
    const operation = resolveRefs(raw, folderIds)
    if (operation.action === 'create_folder' && operation.ref !== undefined) {
      if (folderIds.has(operation.ref)) throw invalid()
      const id = newId()
      folderIds.set(operation.ref, id)
      next = applyOne(next, operation, newId, accepted, id)
    } else next = applyOne(next, operation, newId, accepted)
  }
  if (!validateTree(next)) throw invalid()
  return next
}

function resolveRefs(operation: ApiOperation, folderIds: Map<string, string>): ApiOperation {
  if (!('parentId' in operation) || typeof operation.parentId !== 'string') return operation
  const parentId = folderIds.get(operation.parentId)
  return parentId ? { ...operation, parentId } : operation
}

function applyOne(tree: TreeNode[], operation: ApiOperation, newId: NewId, accepted: boolean, folderId?: string): TreeNode[] {
  switch (operation.action) {
    case 'create_folder': {
      const folder: TreeNode = { id: folderId ?? newId(), kind: 'folder', name: operation.name.trim(), children: [] }
      if (accepted && findNode(tree, folder.id)) return tree
      if (operation.parentId === null) return [...tree, folder]
      requireFolder(tree, operation.parentId)
      return insertNode(tree, operation.parentId, folder)
    }
    case 'create_request': {
      if (operation.parentId === null) throw invalid()
      const request = writeRequest(undefined, operation.request, newId, accepted)
      if (accepted && findNode(tree, request.id)) return tree
      requireFolder(tree, operation.parentId)
      return insertNode(tree, operation.parentId, request)
    }
    case 'update_request': {
      const before = findNode(tree, operation.requestId)
      if (!before || before.kind !== 'request') throw new AppError('API_REQUEST_NOT_FOUND')
      return replaceNode(tree, operation.requestId, writeRequest(before, operation.patch, newId, accepted))
    }
    case 'rename_folder': {
      const folder = findNode(tree, operation.folderId)
      if (!folder || folder.kind !== 'folder') throw new AppError('API_FOLDER_NOT_FOUND')
      return replaceNode(tree, operation.folderId, { ...folder, name: operation.name.trim() })
    }
    case 'move_node': {
      const node = findNode(tree, operation.nodeId)
      if (!node || operation.parentId === null) throw invalid()
      requireFolder(tree, operation.parentId)
      if (node.kind === 'folder' && (node.id === operation.parentId || findNode(node.children, operation.parentId))) throw invalid()
      const removed = removeNode(tree, operation.nodeId)
      return insertNode(removed, operation.parentId, node, operation.index)
    }
    case 'deprecate_request': {
      const before = findNode(tree, operation.requestId)
      if (!before || before.kind !== 'request') throw new AppError('API_REQUEST_NOT_FOUND')
      const reason = operation.reason?.trim()
      if (reason) checkText(reason, accepted)
      const updated: TreeNode = {
        ...before,
        deprecated: operation.deprecated,
        deprecationReason: operation.deprecated && reason ? reason : undefined,
      }
      return replaceNode(tree, operation.requestId, updated)
    }
    case 'delete_node': {
      if (!findNode(tree, operation.nodeId)) throw invalid()
      return removeNode(tree, operation.nodeId)
    }
  }
}

// The request as it will be stored. Fields the agent does not send keep their stored value, including scripts.
function writeRequest(previous: TreeNode | undefined, input: Record<string, unknown>, newId: NewId, accepted: boolean): TreeNode {
  for (const key of Object.keys(input)) {
    if (scriptFields.includes(key)) throw new AppError('BRANCH_SCRIPT_NOT_ALLOWED')
    if (!requestFields.includes(key)) throw invalid()
  }
  const stored = previous?.kind === 'request' ? previous : undefined
  const storedFields: Record<string, unknown> | undefined = stored
  if (!stored && !(typeof input.name === 'string' && typeof input.method === 'string' && typeof input.url === 'string')) throw invalid()
  const checked: Record<string, unknown> = { ...input }
  const literal = accepted ? (value: string) => value : checkLiteral
  const text = (value: string) => checkText(value, accepted)
  for (const field of ['headers', 'params', 'pathParams', 'bodyFields'] as const) {
    if (input[field] !== undefined) checked[field] = checkSecretItems(input[field], storedFields?.[field], newId, literal, text)
  }
  if (input.auth !== undefined) checked.auth = checkAuth(input.auth, stored?.auth, literal)
  for (const field of ['url', 'body', 'documentation', 'bodyVariables', 'deprecationReason'] as const) {
    if (typeof input[field] === 'string') text(input[field])
  }
  if (input.responses !== undefined) {
    if (!Array.isArray(input.responses) || input.responses.some((item) => !isRecord(item) || typeof item.statusCode !== 'string' || typeof item.description !== 'string' || !Array.isArray(item.content))) throw invalid()
    text(JSON.stringify(input.responses))
  }
  const base = stored ?? { id: newId(), kind: 'request' as const, name: '', method: 'GET', url: '', body: '' }
  const node = {
    ...base,
    ...checked,
    id: base.id,
    kind: 'request' as const,
    name: typeof checked.name === 'string' ? checked.name.trim() : base.name,
    method: typeof checked.method === 'string' ? checked.method.toUpperCase() : base.method,
  }
  if (!node.name || !validateTree([node])) throw invalid()
  return node as TreeNode
}

// A value written in a sensitive field is a {{reference}}, or the marker that stands for the stored value.
function checkSecretItems(items: unknown, previous: unknown, newId: NewId, literal: (value: string) => string, text: (value: string) => void): unknown {
  if (!Array.isArray(items)) return items
  const stored = new Map(Array.isArray(previous) ? previous.filter(isRecord).map((item) => [String(item.id), item] as const) : [])
  return items.map((raw) => {
    if (!isRecord(raw)) return raw
    const item = { ...raw, id: typeof raw.id === 'string' && raw.id ? raw.id : newId() }
    if (typeof raw.value !== 'string') return item
    if (typeof raw.name !== 'string' || !isSensitiveName(raw.name)) {
      // A read hides secrets inside this value too. Sent back as it was read, it stands for the stored value.
      const value = stored.get(item.id)?.value
      if (typeof value === 'string' && raw.value === redactText(value)) return { ...item, value }
      text(raw.value)
      return item
    }
    if (raw.value !== redactedMarker) return { ...item, value: literal(raw.value) }
    const old = stored.get(item.id)
    if (!old || typeof old.value !== 'string') throw new AppError('BRANCH_SECRET_NOT_ALLOWED')
    return { ...item, value: old.value }
  })
}

// The marker stands for the stored value. A user name may be literal, though a read hides it.
function checkAuth(auth: unknown, previous: unknown, literal: (value: string) => string): unknown {
  if (!isRecord(auth) || typeof auth.type !== 'string') return auth
  const next = { ...auth }
  for (const field of authSecrets[auth.type] ?? []) {
    const value = auth[field]
    if (typeof value !== 'string') continue
    if (value !== redactedMarker) {
      if (field !== 'username') next[field] = literal(value)
      continue
    }
    const old = isRecord(previous) && previous.type === auth.type ? previous[field] : undefined
    if (typeof old !== 'string') throw new AppError('BRANCH_SECRET_NOT_ALLOWED')
    next[field] = old
  }
  return next
}

function checkText(value: string, accepted: boolean): void {
  if (hasRedactedMarker(value) || (!accepted && holdsSecret(value))) throw new AppError('BRANCH_SECRET_NOT_ALLOWED')
}

function checkLiteral(value: string): string {
  if (maskValue(value) === value) return value
  throw new AppError('BRANCH_SECRET_NOT_ALLOWED')
}

function findNode(nodes: TreeNode[], id: string): TreeNode | undefined {
  for (const node of nodes) {
    if (node.id === id) return node
    if (node.kind === 'folder') {
      const nested = findNode(node.children, id)
      if (nested) return nested
    }
  }
  return undefined
}

function requireFolder(tree: TreeNode[], id: string): void {
  const folder = findNode(tree, id)
  if (!folder || folder.kind !== 'folder') throw new AppError('API_FOLDER_NOT_FOUND')
}

function replaceNode(nodes: TreeNode[], id: string, replacement: TreeNode): TreeNode[] {
  return nodes.map((node) => {
    if (node.id === id) return replacement
    if (node.kind !== 'folder') return node
    return { ...node, children: replaceNode(node.children, id, replacement) }
  })
}

function insertNode(nodes: TreeNode[], parentId: string, node: TreeNode, index?: number): TreeNode[] {
  return nodes.map((current) => {
    if (current.kind !== 'folder') return current
    if (current.id !== parentId) return { ...current, children: insertNode(current.children, parentId, node, index) }
    const children = [...current.children]
    children.splice(index === undefined ? children.length : Math.min(index, children.length), 0, node)
    return { ...current, children }
  })
}

function removeNode(nodes: TreeNode[], id: string): TreeNode[] {
  return nodes
    .filter((node) => node.id !== id)
    .map((node) => (node.kind === 'folder' ? { ...node, children: removeNode(node.children, id) } : node))
}
