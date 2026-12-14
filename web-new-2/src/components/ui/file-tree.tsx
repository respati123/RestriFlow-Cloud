import { cn } from 'cn'
import { ChevronRight, ChevronsDownUp, ChevronsUpDown } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react'
import { Button } from './button'
import { type FileTreeRow, folderPaths } from './file-tree-rows'

interface Props {
  rows: FileTreeRow[]
  open: ReadonlySet<string>
  onToggle: (path: string) => void
  // Opens a folder and every folder under it.
  onExpandSubtree: (path: string) => void
  // Closes every folder under a folder and leaves the folder itself open.
  onCollapseChildren: (path: string) => void
  selected: string | null
  onSelect: (path: string) => void
  label: string
  renderMeta?: (path: string) => ReactNode
  labels: {
    expand: (name: string) => string
    collapse: (name: string, count: number) => string
  }
  testId?: string
}

// A tree with one tab stop. Up and Down move between rows, Right and Left open and close folders, Enter and Space select or toggle.
// * opens a folder with everything under it, - closes the folders under it. A folder's own button does the same for the mouse.
export function FileTree({
  rows,
  open,
  onToggle,
  onExpandSubtree,
  onCollapseChildren,
  selected,
  onSelect,
  label,
  renderMeta,
  labels,
  testId,
}: Props) {
  const treeRef = useRef<HTMLDivElement>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const current = focused !== null && rows.some((row) => row.node.path === focused) ? focused : (rows[0]?.node.path ?? null)

  function focusRow(path: string) {
    setFocused(path)
    treeRef.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`)?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>, index: number) {
    // The folder's own button is inside the row; its keys belong to the button.
    if (event.target !== event.currentTarget) return
    const row = rows[index]
    const folder = row.node.children !== undefined
    const isOpen = open.has(row.node.path)
    if (event.key === 'ArrowDown') focusRow(rows[Math.min(index + 1, rows.length - 1)].node.path)
    else if (event.key === 'ArrowUp') focusRow(rows[Math.max(index - 1, 0)].node.path)
    else if (event.key === 'ArrowRight') {
      if (folder && !isOpen) onToggle(row.node.path)
      else if (folder && rows[index + 1]) focusRow(rows[index + 1].node.path)
    } else if (event.key === 'ArrowLeft') {
      if (folder && isOpen) onToggle(row.node.path)
      else if (row.parent) focusRow(row.parent)
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (folder) onToggle(row.node.path)
      else onSelect(row.node.path)
    } else if (event.key === '*' && folder) onExpandSubtree(row.node.path)
    else if (event.key === '-' && folder) onCollapseChildren(row.node.path)
    else return
    event.preventDefault()
  }

  return (
    <div ref={treeRef} role="tree" aria-label={label} data-testid={testId} className="flex flex-col py-1">
      {rows.map((row, index) => {
        const folder = row.node.children !== undefined
        const expanded = open.has(row.node.path)
        const chosen = !folder && row.node.path === selected
        // Folders under this one. The button closes them while any is open, and opens them all once none is.
        const subfolders = folder ? folderPaths(row.node.children ?? []) : []
        const openChildren = subfolders.filter((path) => open.has(path)).length
        return (
          <div
            key={row.node.path}
            role="treeitem"
            data-path={row.node.path}
            aria-level={row.depth}
            aria-expanded={folder ? expanded : undefined}
            aria-selected={chosen}
            tabIndex={row.node.path === current ? 0 : -1}
            style={{ paddingLeft: 8 + (row.depth - 1) * 16 }}
            onClick={() => {
              setFocused(row.node.path)
              if (folder) onToggle(row.node.path)
              else onSelect(row.node.path)
            }}
            onFocus={() => setFocused(row.node.path)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              'group flex h-7 cursor-pointer items-center gap-1.5 pr-1 text-sm/5 select-none outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50',
              chosen && 'bg-selected text-selected-foreground',
            )}
          >
            {folder ? (
              <ChevronRight
                aria-hidden="true"
                className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform duration-150', expanded && 'rotate-90')}
              />
            ) : (
              <span aria-hidden="true" className="w-3.5 shrink-0" />
            )}
            <span className={cn('min-w-0 truncate', folder && 'font-medium')}>{row.node.name}</span>
            {folder
              ? subfolders.length > 0 && (
                  // Hidden until the row is hovered or focused. A touch screen has no hover, so it always shows.
                  <span className="ml-auto flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                    {openChildren > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        tabIndex={-1}
                        aria-label={labels.collapse(row.node.name, openChildren)}
                        title={labels.collapse(row.node.name, openChildren)}
                        className="text-muted-foreground"
                        onClick={(event) => {
                          event.stopPropagation()
                          onCollapseChildren(row.node.path)
                        }}
                      >
                        <ChevronsDownUp />
                      </Button>
                    )}
                    {openChildren < subfolders.length && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        tabIndex={-1}
                        aria-label={labels.expand(row.node.name)}
                        title={labels.expand(row.node.name)}
                        className="text-muted-foreground"
                        onClick={(event) => {
                          event.stopPropagation()
                          onExpandSubtree(row.node.path)
                        }}
                      >
                        <ChevronsUpDown />
                      </Button>
                    )}
                  </span>
                )
              : renderMeta?.(row.node.path)}
          </div>
        )
      })}
    </div>
  )
}
