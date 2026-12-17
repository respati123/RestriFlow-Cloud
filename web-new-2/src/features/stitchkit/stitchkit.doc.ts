import type { ProjectComment } from './model/comment'
import type { NodeRow, Page, Project, Screen, ScreenDoc } from './model/node'

/**
 * State dokumen di browser. Hanya diisi dokumen penuh dari server dan pesan perubahannya (layar, patch, komentar);
 * frontend tidak pernah mengubahnya sendiri. Modul ini murni (tanpa React/DOM) supaya mudah diuji.
 */
export interface DocState {
  project: Project | null
  /** Page proyek (urut). Layar dan komponen dikelompokkan per page lewat screen.pageId. */
  pages: Page[]
  screens: Record<string, ScreenDoc>
  order: string[]
  error: string | null
  deleted: boolean
  /** Semua komentar proyek, juga yang node-nya sedang hilang (lihat visibleComments). */
  comments: ProjectComment[]
}

export const initialDoc: DocState = { project: null, pages: [], screens: {}, order: [], error: null, deleted: false, comments: [] }

/** Dokumen penuh dari GET /projects/:id. */
export interface DocumentPayload {
  project: Project
  pages: Page[]
  screens: ScreenDoc[]
  comments: ProjectComment[]
}

export function fromDocument(doc: DocumentPayload): DocState {
  return {
    project: doc.project,
    pages: doc.pages,
    screens: Object.fromEntries(doc.screens.map((s) => [s.screen.id, s])),
    order: doc.screens.map((s) => s.screen.id),
    error: null,
    deleted: false,
    comments: doc.comments,
  }
}

/**
 * Komentar yang tampil: yang node-nya hilang disembunyikan (muncul lagi bila node kembali), dan `changed` dihitung dari
 * rev node sekarang ("Sudah diubah"; hilang saat komentar selesai).
 */
export function visibleComments(state: DocState): ProjectComment[] {
  const out: ProjectComment[] = []
  for (const c of state.comments) {
    const screen = state.screens[c.screenId]
    if (!screen) continue
    if (!c.nodeId) {
      out.push({ ...c, changed: false })
      continue
    }
    const node = screen.nodes.find((n) => n.id === c.nodeId)
    if (!node) continue
    out.push({
      ...c,
      node: { state: 'ok', tag: node.tag, name: node.name, class: node.class, text: node.text },
      changed: c.status === 'open' && c.nodeRev !== null && node.rev > c.nodeRev,
    })
  }
  return out
}

export interface PatchMsg {
  type: 'screen_patch'
  source?: 'editor' | 'mcp' | 'system'
  screen: Screen
  /** Versi layar yang menjadi dasar patch; klien harus sudah setidaknya di versi ini. */
  fromVersion: number
  /** Node baru atau yang isinya berubah (baris penuh). */
  upsert: NodeRow[]
  /** Node yang hanya bergeser. */
  reposition: { id: string; parentId: string | null; position: number }[]
  remove: string[]
}

export type ServerMsg =
  | { type: 'ready' }
  | { type: 'resync' }
  | { type: 'project'; project: Project }
  | { type: 'comment'; comment: ProjectComment }
  | { type: 'pages'; pages: Page[] }
  | { type: 'page_renamed'; pageId: string; name: string }
  | { type: 'screen'; doc: ScreenDoc; source?: 'editor' | 'mcp' | 'system' }
  | PatchMsg
  | { type: 'screen_deleted'; screenId: string }
  | { type: 'project_deleted'; projectId: string }
  | { type: 'error'; message: string }

/** Jika patch tidak nyambung dengan state klien (belum punya layarnya, atau tertinggal), kembalikan id layar yang harus diminta utuh. */
export function needsResync(state: DocState, msg: { type: string } & Partial<PatchMsg>): string | null {
  if (msg.type !== 'screen_patch' || !msg.screen) return null
  const cur = state.screens[msg.screen.id]
  if (!cur || cur.screen.version < (msg.fromVersion ?? 0)) return msg.screen.id
  return null
}

export function applyPatch(cur: ScreenDoc, msg: PatchMsg): ScreenDoc {
  const removed = new Set(msg.remove)
  const upserts = new Map(msg.upsert.map((n) => [n.id, n]))
  const moves = new Map(msg.reposition.map((r) => [r.id, r]))
  const seen = new Set<string>()
  const nodes: NodeRow[] = []
  for (const n of cur.nodes) {
    if (removed.has(n.id)) continue
    const u = upserts.get(n.id)
    if (u) {
      nodes.push(u)
      seen.add(n.id)
      continue
    }
    const m = moves.get(n.id)
    nodes.push(m ? { ...n, parentId: m.parentId, position: m.position } : n)
  }
  for (const [id, u] of upserts) if (!seen.has(id)) nodes.push(u)
  return { screen: msg.screen, nodes }
}

export function reduceDoc(state: DocState, msg: ServerMsg): DocState {
  switch (msg.type) {
    case 'project':
      return { ...state, project: msg.project }
    case 'screen': {
      const id = msg.doc.screen.id
      const cur = state.screens[id]
      if (cur && cur.screen.version > msg.doc.screen.version) return state // pesan lama datang terlambat
      return {
        ...state,
        screens: { ...state.screens, [id]: msg.doc },
        order: state.order.includes(id) ? state.order : [...state.order, id],
      }
    }
    case 'pages':
      return { ...state, pages: msg.pages }
    case 'page_renamed':
      return { ...state, pages: state.pages.map((p) => (p.id === msg.pageId ? { ...p, name: msg.name } : p)) }
    case 'screen_patch': {
      const id = msg.screen.id
      const cur = state.screens[id]
      if (!cur || msg.screen.version <= cur.screen.version || cur.screen.version < msg.fromVersion) return state
      return { ...state, screens: { ...state.screens, [id]: applyPatch(cur, msg) } }
    }
    case 'screen_deleted': {
      const screens = { ...state.screens }
      delete screens[msg.screenId]
      return { ...state, screens, order: state.order.filter((id) => id !== msg.screenId) }
    }
    case 'project_deleted':
      return { ...state, deleted: true }
    case 'error':
      return { ...state, error: msg.message }
    case 'comment': {
      const at = state.comments.findIndex((c) => c.id === msg.comment.id)
      if (at < 0) return { ...state, comments: [msg.comment, ...state.comments] }
      if ((state.comments[at]?.updatedAt ?? '') > msg.comment.updatedAt) return state // pesan lama datang terlambat
      return { ...state, comments: state.comments.map((c, i) => (i === at ? msg.comment : c)) }
    }
    case 'ready':
    case 'resync':
      return state
  }
}
