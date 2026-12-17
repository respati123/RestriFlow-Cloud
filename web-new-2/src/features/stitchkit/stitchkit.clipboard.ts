import type { NodeInput, NodeRow } from './model/node'
import { selectionRoots, subtreeToInput } from './model/tree'

const KEY = 'stitchkit.clipboard'

interface Clip {
  projectId: string
  screenId: string
  nodes: NodeInput[]
}

// The copied nodes and their children, kept in localStorage so they can be pasted in another tab.
export function copyNodes(projectId: string, docNodes: NodeRow[], ids: string[]): number {
  const roots = selectionRoots(docNodes, ids)
  const first = roots[0]
  if (!first) return 0
  const clip: Clip = { projectId, screenId: first.screenId, nodes: roots.map((r) => subtreeToInput(r, docNodes)) }
  localStorage.setItem(KEY, JSON.stringify(clip))
  return roots.length
}

const stripExternalReferences = (n: NodeInput, crossProject: boolean): NodeInput => {
  const { link: _link, prototypeAction, ...rest } = n
  let localAction = prototypeAction
  if (localAction?.type === 'open_overlay') localAction = undefined
  else if (crossProject && localAction?.type === 'submit' && localAction.successScreenId)
    localAction = { ...localAction, successScreenId: undefined }
  return {
    ...rest,
    ...(crossProject ? {} : n.link ? { link: n.link } : {}),
    ...(localAction ? { prototypeAction: localAction } : {}),
    ...(n.children ? { children: n.children.map((child) => stripExternalReferences(child, crossProject)) } : {}),
  }
}

// Overlay references are dropped when pasting into another screen, and project references when pasting into another project.
export function readClipboard(projectId: string, targetScreenId?: string): NodeInput[] | null {
  try {
    const clip = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Clip | null
    if (!clip?.nodes?.length) return null
    const crossProject = clip.projectId !== projectId
    const crossScreen = !!targetScreenId && clip.screenId !== targetScreenId
    return crossProject || crossScreen ? clip.nodes.map((node) => stripExternalReferences(node, crossProject)) : clip.nodes
  } catch {
    return null
  }
}

// Copies plain text (HTML, React, tokens) to the clipboard. False when the browser refuses.
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
