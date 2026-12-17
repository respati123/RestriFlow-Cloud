// Copied from restri-ui/src/model/component.ts. Keep the two in step.
import {
  buildTree,
  type ComponentGroup,
  type NodeInput,
  type NodeRow,
  type Overrides,
  type PrototypeAction,
  type ScreenDoc,
  type Tag,
  type TreeNode,
} from './node'
import { type PropDefs, resolvePropVariants } from './props'
import { STYLE_GROUPS, splitClasses } from './tw'

/**
 * Atribut yang boleh di-override per instance, menurut tag node di master.
 * Field form (name/type/...) dan aria-label perlu berbeda per instance agar komponen design system
 * bisa dipakai di form sungguhan; `d` pada path membuat satu komponen ikon bisa menampilkan ikon lain.
 */
export const OVERRIDABLE_ATTRS: Record<string, string[]> = {
  img: ['src', 'alt'],
  a: ['href', 'aria-label'],
  input: ['placeholder', 'name', 'type', 'value', 'autocomplete', 'inputmode', 'min', 'aria-label'],
  textarea: ['placeholder', 'name', 'rows'],
  button: ['type', 'aria-label', 'aria-current'],
  path: ['d'],
  video: ['src', 'poster'],
}

export const MAX_INSTANCE_DEPTH = 8

export interface ComponentDef {
  name: string
  nodes: NodeRow[]
  /** Properti yang dideklarasikan master (P4-1). */
  props?: PropDefs
}
export type ComponentMap = Record<string, ComponentDef>

/**
 * Kelompok komponen di kanvas Komponen. Pilihan eksplisit menang; tanpa itu komponen yang berisi
 * instance komponen lain dianggap pattern, sisanya base.
 */
export function componentGroup(doc: Pick<ScreenDoc, 'nodes'> & { screen: { group?: ComponentGroup | null } }): ComponentGroup {
  return doc.screen.group ?? (doc.nodes.some((n) => n.componentId) ? 'pattern' : 'base')
}

export function componentVariantNames(nodes: NodeRow[]): string[] {
  return [...new Set(nodes.flatMap((n) => Object.keys(n.stateVariants ?? {})))].sort()
}

export interface OverrideField {
  nodeId: string
  kind: 'text' | 'attr'
  attr?: string
  /** Label untuk Inspector, mis. "Judul · teks". */
  label: string
  /** Nama prop di export React. */
  prop: string
  defaultValue: string
}

const TEXT_PROP: Record<string, string> = {
  h1: 'heading',
  h2: 'heading',
  h3: 'heading',
  h4: 'heading',
  h5: 'heading',
  h6: 'heading',
  p: 'text',
  span: 'label',
  strong: 'label',
  small: 'caption',
  label: 'label',
  button: 'buttonText',
  a: 'linkText',
  li: 'item',
}
const ATTR_PROP: Record<string, string> = { src: 'image', alt: 'imageAlt', href: 'href', placeholder: 'placeholder', poster: 'poster' }
const RESERVED = new Set(['className', 'children', 'key', 'ref', 'props', 'default', 'class', 'function', 'return'])

function camel(s: string): string {
  const words = s
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  const out = words.map((w, i) => (i === 0 ? w.charAt(0).toLowerCase() + w.slice(1) : w.charAt(0).toUpperCase() + w.slice(1))).join('')
  return /^[0-9]/.test(out) ? `v${out}` : out
}

/**
 * Field yang bisa diisi per instance: teks setiap node, plus src/alt/href/placeholder.
 * Urutan mengikuti pohon master. Nama prop dibuat unik dan stabil selama master tidak berubah.
 */
export function overrideFields(componentNodes: NodeRow[]): OverrideField[] {
  const fields: OverrideField[] = []
  const used = new Set<string>()
  const unique = (base: string) => {
    let b = camel(base) || 'value'
    if (RESERVED.has(b)) b = `${b}Value`
    let name = b
    for (let i = 2; used.has(name); i++) name = `${b}${i}`
    used.add(name)
    return name
  }
  const walk = (n: TreeNode) => {
    if (n.componentId) return // isi instance bersarang tidak di-override dari luar
    const title = n.name ?? n.tag
    if (n.text !== null && n.text !== '') {
      fields.push({
        nodeId: n.id,
        kind: 'text',
        label: `${title} · teks`,
        prop: unique(n.name ?? TEXT_PROP[n.tag] ?? 'text'),
        defaultValue: n.text,
      })
    }
    for (const attr of OVERRIDABLE_ATTRS[n.tag] ?? []) {
      if (!(attr in n.attrs)) continue
      const base = n.name ? (attr === 'src' ? n.name : `${n.name} ${attr}`) : (ATTR_PROP[attr] ?? attr)
      fields.push({ nodeId: n.id, kind: 'attr', attr, label: `${title} · ${attr}`, prop: unique(base), defaultValue: n.attrs[attr] ?? '' })
    }
    n.children.forEach(walk)
  }
  buildTree(componentNodes).forEach(walk)
  return fields
}

export function joinClass(...parts: (string | null | undefined)[]): string {
  return parts.filter(Boolean).join(' ').trim()
}

function applyOverride(n: TreeNode, overrides: Overrides | undefined): { text: string | null; attrs: Record<string, string> } {
  const ov = overrides?.[n.id]
  if (!ov) return { text: n.text, attrs: n.attrs }
  const allowed = OVERRIDABLE_ATTRS[n.tag] ?? []
  const attrs = { ...n.attrs }
  for (const [k, v] of Object.entries(ov.attrs ?? {})) if (allowed.includes(k)) attrs[k] = v
  return { text: ov.text !== undefined ? ov.text : n.text, attrs }
}

/**
 * Pilihan varian yang berlaku untuk sebuah subtree. `replace` = perilaku lama (satu varian bawaan atau pratinjau
 * master: kelas patch menggantikan kelas dasar). Tanpa `replace` (varian properti), kelas patch digabung per grup
 * utilitas, sehingga size dan type bisa dikombinasikan tanpa saling menimpa.
 */
export interface VariantSel {
  names: string[]
  replace: boolean
}

/** Grup utilitas Tailwind sebuah kelas (mis. "bg-primary" → "background"), atau null bila tidak dikenal. */
function groupOf(token: string): string | null {
  for (const [name, test] of Object.entries(STYLE_GROUPS)) if (test(token)) return name
  return null
}

/** Gabungkan kelas tambahan ke kelas dasar: kelas baru menggantikan kelas lain dalam grup yang sama. */
export function mergeClasses(base: string, extra: string): string {
  let out = splitClasses(base)
  for (const t of splitClasses(extra)) {
    const g = groupOf(t)
    out = out.filter((x) => (g ? groupOf(x) !== g : x !== t))
    out.push(t)
  }
  return out.join(' ')
}

/** Efek varian pada satu node: kelas, teks (bila diatur varian), atribut tambahan, dan hidden. */
export interface VariantEffect {
  class: string
  text?: { value: string | null }
  attrs: Record<string, string>
  hidden: boolean
}

export function variantEffect(n: NodeRow, sel: VariantSel | undefined): VariantEffect {
  if (!sel?.names.length) return { class: n.class, attrs: {}, hidden: false }
  if (sel.replace) {
    const p = n.stateVariants?.[sel.names[0] ?? '']
    if (!p) return { class: n.class, attrs: {}, hidden: false }
    return {
      class: p.class ?? n.class,
      ...('text' in p ? { text: { value: p.text ?? null } } : {}),
      attrs: { ...(p.attrs ?? {}) },
      hidden: p.hidden === true,
    }
  }
  let cls = n.class
  let text: { value: string | null } | undefined
  const attrs: Record<string, string> = {}
  let hidden = false
  for (const name of sel.names) {
    const p = n.stateVariants?.[name]
    if (!p) continue
    if (p.class) cls = mergeClasses(cls, p.class)
    if ('text' in p) text = { value: p.text ?? null }
    Object.assign(attrs, p.attrs ?? {})
    if (p.hidden !== undefined) hidden = p.hidden === true
  }
  return { class: cls, ...(text ? { text } : {}), attrs, hidden }
}

/**
 * Pilihan varian sebuah instance: pratinjau per-node, lalu componentVariant (perilaku lama), lalu nilai properti
 * (dengan default untuk yang belum diisi), lalu pilihan dari induk. Master tanpa properti dan tanpa varian: null.
 */
export function instanceSelection(
  instance: NodeRow,
  def: ComponentDef | undefined,
  preview?: string,
  outer?: VariantSel,
): VariantSel | undefined {
  if (preview) return { names: [preview], replace: true }
  if (instance.componentVariant) return { names: [instance.componentVariant], replace: true }
  if (def?.props && Object.keys(def.props).length) return { names: resolvePropVariants(def.props, instance.componentProps), replace: false }
  return outer
}

/** Elemen siap render: instance sudah diganti isi komponennya. */
export interface ResolvedNode {
  tag: Tag
  class: string
  text: string | null
  attrs: Record<string, string>
  children: ResolvedNode[]
  /** ID node yang dipilih saat elemen ini diklik; null untuk elemen di dalam instance. */
  selectId: string | null
  label: string
  /** Revisi node saat pohon dikirim ke editor. Dipakai untuk menolak interaksi yang sudah usang. */
  rev?: number
  /** Terisi pada root instance. */
  instanceOf?: string
  /** Prototype: ID layar tujuan saat elemen ini diklik. */
  link: string | null
  /** Prototype: layar tujuan setelah submit berhasil (`successScreenId`). Dipakai untuk panah flow di kanvas. */
  flowTo?: string
  actionType?: PrototypeAction['type'] | 'navigate'
  hidden?: boolean
  overlay?: boolean
}

export interface PrototypeRenderState {
  playing: boolean
  state?: Record<string, string>
  variants?: Record<string, string>
  overlays?: string[]
  /** Varian master yang dirender (layar komponen): menerapkan stateVariants ke node master di tingkat atas. */
  masterVariant?: string
}

/**
 * Ubah node layar menjadi pohon elemen siap render. Instance diganti pohon komponennya
 * (rekursif, dengan batas kedalaman), override diterapkan, dan kelas instance digabung ke root.
 */
export function resolveTree(nodes: NodeRow[], components: ComponentMap, runtime?: PrototypeRenderState): ResolvedNode[] {
  const state = runtime?.state ?? {}
  const overlays = new Set(runtime?.overlays ?? [])
  const interpolate = (value: string) => value.replace(/{{\s*([a-zA-Z][\w.-]{0,79})\s*}}/g, (_, key: string) => state[key] ?? '')
  const hiddenFor = (n: NodeRow, variantHidden: boolean): boolean => {
    if (!runtime?.playing) return variantHidden
    const conditionHidden = n.visibleWhen ? state[n.visibleWhen.key] !== n.visibleWhen.value : false
    return variantHidden || conditionHidden || (!!n.isOverlay && !overlays.has(n.id))
  }

  const flowOf = (n: TreeNode): { flowTo?: string } =>
    n.prototypeAction?.type === 'submit' && n.prototypeAction.successScreenId ? { flowTo: n.prototypeAction.successScreenId } : {}
  const visit = (
    n: TreeNode,
    depth: number,
    scope: Overrides | undefined,
    selectable: boolean,
    activeVariant?: VariantSel,
  ): ResolvedNode[] => {
    if (n.componentId) {
      const def = components[n.componentId]
      const roots = def && depth < MAX_INSTANCE_DEPTH ? buildTree(def.nodes) : []
      const label = n.name ?? def?.name ?? 'Instance'
      const sel = instanceSelection(n, def, runtime?.variants?.[n.id], activeVariant)
      if (!roots.length) {
        return [
          {
            tag: 'div',
            class: joinClass('min-h-10 rounded border border-dashed border-violet-400', n.class),
            text: null,
            attrs: {},
            children: [],
            selectId: selectable ? n.id : null,
            label,
            rev: n.rev,
            instanceOf: n.componentId,
            link: n.linkScreenId,
            actionType: n.prototypeAction?.type ?? (n.linkScreenId ? 'navigate' : undefined),
            hidden: hiddenFor(n, false),
            overlay: runtime?.playing ? n.isOverlay : false,
          },
        ]
      }
      const instanceOf = n.componentId
      return roots.flatMap((root, i) => {
        const [r] = visit(root, depth + 1, n.overrides, false, sel)
        if (!r) return []
        return {
          ...r,
          class: joinClass(r.class, n.class),
          selectId: selectable && i === 0 ? n.id : null,
          label,
          rev: n.rev,
          instanceOf,
          link: i === 0 ? (n.linkScreenId ?? r.link) : r.link,
          ...(i === 0 ? flowOf(n) : {}),
          actionType: n.prototypeAction?.type ?? (n.linkScreenId ? 'navigate' : undefined),
          hidden: r.hidden || hiddenFor(n, false),
          overlay: runtime?.playing && (n.isOverlay || r.overlay),
        }
      })
    }
    const base = applyOverride(n, scope)
    const eff = variantEffect(n, activeVariant)
    const text = eff.text !== undefined ? eff.text.value : base.text
    const attrs = { ...base.attrs, ...eff.attrs }
    if (runtime?.playing) for (const [key, value] of Object.entries(attrs)) attrs[key] = interpolate(value)
    return [
      {
        tag: n.tag,
        class: eff.class,
        text: text === null ? null : runtime?.playing ? interpolate(text) : text,
        attrs,
        children: n.children.flatMap((c) => visit(c, depth, scope, selectable, activeVariant)),
        selectId: selectable ? n.id : null,
        label: n.name ?? n.tag,
        rev: n.rev,
        link: n.linkScreenId,
        ...flowOf(n),
        actionType: n.prototypeAction?.type ?? (n.linkScreenId ? 'navigate' : undefined),
        hidden: hiddenFor(n, eff.hidden),
        overlay: runtime?.playing ? n.isOverlay : false,
      },
    ]
  }
  return buildTree(nodes).flatMap((n) =>
    visit(n, 0, undefined, true, runtime?.masterVariant ? { names: [runtime.masterVariant], replace: true } : undefined),
  )
}

/**
 * Pohon input untuk "detach": salinan isi komponen dengan override diterapkan.
 * Instance bersarang tetap instance. Root memakai id instance agar identitasnya tetap.
 */
export function instanceToInput(instance: NodeRow, def: ComponentDef): NodeInput[] {
  const sel = instanceSelection(instance, def)
  const toInput = (n: TreeNode): NodeInput => {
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
    const { text, attrs } = applyOverride(n, instance.overrides)
    const eff = variantEffect(n, sel)
    const variantText = eff.text !== undefined ? eff.text.value : text
    const variantAttrs = { ...attrs, ...eff.attrs, ...(eff.hidden ? { hidden: '' } : {}) }
    return {
      tag: n.tag,
      ...(n.name ? { name: n.name } : {}),
      class: eff.class,
      ...(variantText !== null ? { text: variantText } : {}),
      attrs: variantAttrs,
      ...link,
      ...local,
      children: n.children.map(toInput),
    }
  }
  return buildTree(def.nodes).map((root, i) => {
    const input = toInput(root)
    if (i > 0) return input
    return {
      ...input,
      id: instance.id,
      name: instance.name ?? input.name,
      class: joinClass(input.class, instance.class),
      ...(instance.linkScreenId ? { link: instance.linkScreenId } : {}),
      ...(instance.prototypeAction ? { prototypeAction: instance.prototypeAction } : {}),
      ...(instance.visibleWhen ? { visibleWhen: instance.visibleWhen } : {}),
      ...(instance.isOverlay ? { isOverlay: true } : {}),
    }
  })
}

/** Komponen yang dipakai (langsung maupun bersarang) oleh sekumpulan node, urut dependensi dulu. */
export function usedComponents(nodes: NodeRow[], components: ComponentMap): string[] {
  const order: string[] = []
  const seen = new Set<string>()
  const visit = (list: NodeRow[], depth: number) => {
    for (const n of list) {
      if (!n.componentId || seen.has(n.componentId) || depth > MAX_INSTANCE_DEPTH) continue
      const def = components[n.componentId]
      if (!def) continue
      seen.add(n.componentId)
      visit(def.nodes, depth + 1)
      order.push(n.componentId)
    }
  }
  visit(nodes, 0)
  return order
}
