// Copied from restri-ui/src/model/tree.ts. Keep the two in step.
import type { NodeInput, NodeRow } from './node'

/** Subtree sebagai input node (tanpa id) agar bisa disisipkan ulang: dipakai duplikat, salin/tempel, dan komponen. */
export function subtreeToInput(root: NodeRow, all: NodeRow[]): NodeInput {
  const children = new Map<string, NodeRow[]>()
  for (const n of all) {
    if (!n.parentId) continue
    const list = children.get(n.parentId) ?? []
    list.push(n)
    children.set(n.parentId, list)
  }
  const toInput = (n: NodeRow): NodeInput => {
    const link = n.linkScreenId ? { link: n.linkScreenId } : {}
    const local = {
      ...(n.prototypeAction ? { prototypeAction: n.prototypeAction } : {}),
      ...(Object.keys(n.stateVariants ?? {}).length ? { stateVariants: n.stateVariants } : {}),
      ...(n.visibleWhen ? { visibleWhen: n.visibleWhen } : {}),
      ...(n.isOverlay ? { isOverlay: true } : {}),
    }
    if (n.componentId) {
      return {
        component: n.componentId,
        overrides: n.overrides,
        ...(n.componentVariant ? { componentVariant: n.componentVariant } : {}),
        ...(n.componentProps ? { props: n.componentProps } : {}),
        ...(n.name ? { name: n.name } : {}),
        ...(n.class ? { class: n.class } : {}),
        ...link,
        ...local,
      }
    }
    return {
      tag: n.tag,
      ...(n.name ? { name: n.name } : {}),
      class: n.class,
      ...(n.text !== null ? { text: n.text } : {}),
      attrs: n.attrs,
      ...link,
      ...local,
      children: (children.get(n.id) ?? []).sort((a, b) => a.position - b.position).map(toInput),
    }
  }
  return toInput(root)
}

export type DropZone = 'before' | 'inside' | 'after'

/**
 * Tujuan pemindahan untuk drag & drop (di panel Layers maupun di kanvas): parent dan indeks akhir
 * di antara saudara setelah node yang dipindah dilepas dari tempat lamanya (semantik `moveNode`).
 * Mengembalikan null untuk drop yang tidak valid (ke diri sendiri atau ke turunannya).
 */
export function dropTarget(
  nodes: NodeRow[],
  dragId: string,
  targetId: string,
  zone: DropZone,
): { parentId: string | null; index: number } | null {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const drag = byId.get(dragId)
  const target = byId.get(targetId)
  if (!drag || !target || dragId === targetId) return null
  for (let c: NodeRow | undefined = target; c; c = c.parentId ? byId.get(c.parentId) : undefined) if (c.id === dragId) return null
  const leaf = !!target.componentId || ['img', 'input', 'hr', 'br'].includes(target.tag)
  const z: DropZone = zone === 'inside' && leaf ? 'after' : zone
  if (z === 'inside') return { parentId: target.id, index: nodes.filter((n) => n.parentId === target.id).length }
  let index = z === 'before' ? target.position : target.position + 1
  if (drag.parentId === target.parentId && drag.position < index) index -= 1
  return { parentId: target.parentId, index }
}

/** Node terpilih yang bukan turunan dari node terpilih lain (agar tidak tersalin ganda), urut sesuai dokumen. */
export function selectionRoots(nodes: NodeRow[], ids: string[]): NodeRow[] {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const wanted = new Set(ids)
  const hasSelectedAncestor = (n: NodeRow): boolean => {
    for (let p = n.parentId ? byId.get(n.parentId) : undefined; p; p = p.parentId ? byId.get(p.parentId) : undefined)
      if (wanted.has(p.id)) return true
    return false
  }
  const depth = (n: NodeRow): number[] => {
    const path: number[] = []
    for (let c: NodeRow | undefined = n; c; c = c.parentId ? byId.get(c.parentId) : undefined) path.unshift(c.position)
    return path
  }
  return ids
    .map((id) => byId.get(id))
    .filter((n): n is NodeRow => !!n && !hasSelectedAncestor(n))
    .sort((a, b) => {
      const pa = depth(a),
        pb = depth(b)
      for (let i = 0; i < Math.min(pa.length, pb.length); i++) if (pa[i] !== pb[i]) return (pa[i] ?? 0) - (pb[i] ?? 0)
      return pa.length - pb.length
    })
}

/** Node `rootId` beserta seluruh turunannya (urut dokumen), termasuk root itu sendiri. */
export function subtreeRows(nodes: NodeRow[], rootId: string): NodeRow[] {
  const children = new Map<string, NodeRow[]>()
  for (const n of nodes) {
    if (!n.parentId) continue
    const list = children.get(n.parentId) ?? []
    list.push(n)
    children.set(n.parentId, list)
  }
  const out: NodeRow[] = []
  const root = nodes.find((n) => n.id === rootId)
  if (!root) return out
  const walk = (n: NodeRow) => {
    out.push(n)
    for (const c of (children.get(n.id) ?? []).sort((a, b) => a.position - b.position)) walk(c)
  }
  walk(root)
  return out
}
