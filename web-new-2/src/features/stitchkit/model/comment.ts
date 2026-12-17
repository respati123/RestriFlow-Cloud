// Copied from restri-ui/src/model/comment.ts. Keep the two in step.
// Tipe komentar bersama server dan editor (tanpa dependensi DB, aman dipakai di browser).

export type CommentStatus = 'open' | 'resolved'
/** Pelaku komentar: pengguna (sesi editor) atau agen (lewat MCP). */
export interface CommentAuthor {
  name: string
  kind: 'user' | 'agent'
}
export interface CommentReply {
  id: string
  body: string
  author: CommentAuthor
  createdAt: string
}
/** Potongan node yang dikomentari; state "deleted" bila node sudah dihapus dari layar. */
export type CommentNode = { state: 'ok'; tag: string; name: string | null; class: string; text: string | null } | { state: 'deleted' }
export interface CommentEvent {
  kind: 'created' | 'reply' | 'resolved'
  actor: CommentAuthor
  note: string | null
  at: string
}
export interface ProjectComment {
  id: string
  projectId: string
  screenId: string
  screenName: string
  nodeId: string | null
  node: CommentNode | null
  nodeRev: number | null
  /** "Sudah diubah": komentar masih open dan node-nya berubah sejak komentar dibuat. */
  changed: boolean
  body: string
  status: CommentStatus
  author: CommentAuthor
  createdAt: string
  updatedAt: string
  resolvedNote: string | null
  resolvedBy: CommentAuthor | null
  resolvedAt: string | null
  replies: CommentReply[]
  events?: CommentEvent[]
}
