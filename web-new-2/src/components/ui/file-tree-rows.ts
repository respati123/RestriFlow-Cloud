// The shape a file tree shows: folders and files built from slash paths, sorted folders first, then by name.
export interface FileTreeNode {
  name: string
  path: string
  children?: FileTreeNode[]
}

export interface FileTreeRow {
  node: FileTreeNode
  depth: number
  parent: string | null
}

export function buildFileTree(paths: string[]): FileTreeNode[] {
  const root: FileTreeNode = { name: '', path: '', children: [] }
  for (const full of [...paths].sort()) {
    const parts = full.split('/')
    let node = root
    parts.forEach((part, index) => {
      const path = parts.slice(0, index + 1).join('/')
      const siblings = node.children ?? []
      let child = siblings.find((item) => item.name === part)
      if (!child) {
        child = index === parts.length - 1 ? { name: part, path } : { name: part, path, children: [] }
        siblings.push(child)
        node.children = siblings
      }
      node = child
    })
  }
  return sortNodes(root.children ?? [])
}

function sortNodes(nodes: FileTreeNode[]): FileTreeNode[] {
  return nodes
    .map((node) => (node.children ? { ...node, children: sortNodes(node.children) } : node))
    .sort((a, b) => (Boolean(a.children) === Boolean(b.children) ? a.name.localeCompare(b.name) : a.children ? -1 : 1))
}

export function folderPaths(nodes: FileTreeNode[]): string[] {
  return nodes.flatMap((node) => (node.children ? [node.path, ...folderPaths(node.children)] : []))
}

// The folder at path and every folder under it. Empty when path is not a folder in the tree.
export function subtreeFolderPaths(nodes: FileTreeNode[], path: string): string[] {
  for (const node of nodes) {
    if (node.path === path) return node.children ? [node.path, ...folderPaths(node.children)] : []
    const found = node.children ? subtreeFolderPaths(node.children, path) : []
    if (found.length > 0) return found
  }
  return []
}

// The rows on screen: a folder's children appear only while the folder is open.
export function visibleRows(nodes: FileTreeNode[], open: ReadonlySet<string>, depth = 1, parent: string | null = null): FileTreeRow[] {
  return nodes.flatMap((node) => [
    { node, depth, parent },
    ...(node.children && open.has(node.path) ? visibleRows(node.children, open, depth + 1, node.path) : []),
  ])
}
