// Copied from restri-ui/src/model/node.ts (types only, without the zod schemas). Keep the two in step.
import type { PropDefs, PropValues } from './props'

export const HTML_TAGS = [
  'div',
  'section',
  'header',
  'footer',
  'nav',
  'main',
  'aside',
  'article',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'p',
  'span',
  'strong',
  'em',
  'small',
  'a',
  'button',
  'img',
  'input',
  'textarea',
  'select',
  'option',
  'label',
  'form',
  'ul',
  'ol',
  'li',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'hr',
  'br',
  'figure',
  'figcaption',
  'blockquote',
  'video',
] as const
export const SVG_TAGS = [
  'svg',
  'path',
  'circle',
  'rect',
  'line',
  'polyline',
  'polygon',
  'ellipse',
  'g',
  'defs',
  'linearGradient',
  'radialGradient',
  'stop',
] as const
export const ALLOWED_TAGS = [...HTML_TAGS, ...SVG_TAGS] as const
export type Tag = (typeof ALLOWED_TAGS)[number]

export const DEVICES = {
  mobile: { width: 390, height: 844 },
  tablet: { width: 820, height: 1180 },
  desktop: { width: 1440, height: 900 },
} as const
export type DevicePreset = keyof typeof DEVICES
export type Device = DevicePreset | 'custom'
export type ScreenKind = 'screen' | 'component'
export type ComponentGroup = 'base' | 'pattern'

export type Overrides = Record<string, { text?: string | null; attrs?: Record<string, string> }>

export type PrototypeAction =
  | { type: 'set_state'; key: string; value: string }
  | { type: 'toggle_state'; key: string }
  | { type: 'open_overlay'; targetId: string }
  | { type: 'close_overlay' }
  | { type: 'set_variant'; variant: string }
  | {
      type: 'submit'
      stateKey: string
      result: 'success' | 'error'
      delayMs: number
      saveAs?: string
      message?: string
      successScreenId?: string
    }

export interface StateVariantPatch {
  class?: string
  text?: string | null
  attrs?: Record<string, string>
  hidden?: boolean
}
export type StateVariants = Record<string, StateVariantPatch>
export interface VisibleWhen {
  key: string
  value: string
}

export interface NodeInput {
  id?: string
  tag?: Tag
  component?: string
  overrides?: Overrides
  componentVariant?: string | null
  props?: PropValues | null
  link?: string
  prototypeAction?: PrototypeAction
  stateVariants?: StateVariants
  visibleWhen?: VisibleWhen | null
  isOverlay?: boolean
  name?: string
  class?: string
  text?: string
  attrs?: Record<string, string>
  children?: NodeInput[]
}

export interface NodePatch {
  tag?: Tag
  name?: string | null
  class?: string
  text?: string | null
  attrs?: Record<string, string>
  overrides?: Overrides
  componentVariant?: string | null
  props?: PropValues | null
  link?: string | null
  prototypeAction?: PrototypeAction | null
  stateVariants?: StateVariants
  visibleWhen?: VisibleWhen | null
  isOverlay?: boolean
}

export interface TypographyToken {
  size: string
  lineHeight?: string
  weight?: string | number
}

export interface Tokens {
  colors?: Record<string, string>
  fonts?: Record<string, string>
  radius?: Record<string, string>
  spacing?: Record<string, string>
  shadow?: Record<string, string>
  typography?: Record<string, TypographyToken>
  modes?: { dark?: { colors?: Record<string, string> } }
  defaultMode?: 'light' | 'dark'
}

export interface NodeRow {
  id: string
  screenId: string
  parentId: string | null
  position: number
  tag: Tag
  name: string | null
  class: string
  text: string | null
  attrs: Record<string, string>
  componentId: string | null
  componentVariant?: string | null
  componentProps?: PropValues | null
  overrides: Overrides
  rev: number
  linkScreenId: string | null
  prototypeAction?: PrototypeAction | null
  stateVariants?: StateVariants
  visibleWhen?: VisibleWhen | null
  isOverlay?: boolean
}

export interface Project {
  id: string
  name: string
  description: string | null
  tokens: Tokens
  designMd: string
  componentRulesMd: string
  /** 0 = variants off, 3 = the agent makes three variants for every new screen. */
  variantCount: 0 | 3
  createdAt: string
  updatedAt: string
}

export interface Page {
  id: string
  projectId: string
  name: string
  position: number
  /** The original screen when this page holds its variants. */
  variantOf: string | null
  createdAt: string
  updatedAt: string
}

export interface ScreenVariant {
  of: string
  round: number
  index: number
  axis: string
  wins: string
  cost: string
  basedOn: string | null
}

export interface Screen {
  id: string
  projectId: string
  propDefs?: PropDefs
  pageId: string
  kind: ScreenKind
  group: ComponentGroup | null
  name: string
  device: Device
  width: number
  height: number
  x: number
  y: number
  version: number
  canUndo: boolean
  canRedo: boolean
  variant: ScreenVariant | null
  updatedAt: string
}

export interface ActorInfo {
  kind: 'user' | 'token' | 'system'
  name: string
  owner: string | null
}

export interface HistoryEntry {
  id: number
  label: string
  source: string
  actor: ActorInfo
  createdAt: string
  nodeCount: number
  isHead: boolean
}

export interface ScreenDoc {
  screen: Screen
  nodes: NodeRow[]
}

export interface TreeNode extends NodeRow {
  children: TreeNode[]
}

export function buildTree(nodes: NodeRow[]): TreeNode[] {
  const byId = new Map<string, TreeNode>()
  for (const n of nodes) byId.set(n.id, { ...n, children: [] })
  const roots: TreeNode[] = []
  for (const n of byId.values()) {
    const parent = n.parentId ? byId.get(n.parentId) : undefined
    if (parent) parent.children.push(n)
    else roots.push(n)
  }
  const sort = (list: TreeNode[]) => {
    list.sort((a, b) => a.position - b.position)
    for (const n of list) sort(n.children)
  }
  sort(roots)
  return roots
}
