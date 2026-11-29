import { useEffect, useRef, type RefObject } from 'react'
import type { ProjectMode } from '../models/portal.model'
import type { ProjectSubTab } from '../utils/project-issues.utils'
import { isEditableElement, resolveGoShortcut } from '../utils/project-shortcuts.utils'

interface ProjectShortcutOptions {
  activeMode: ProjectMode
  modalOpen: boolean
  commandBarOpen: boolean
  canEdit: boolean
  searchInputRef: RefObject<HTMLInputElement | null>
  onToggleCommandBar: () => void
  onNavigateTab: (tab: ProjectSubTab) => void
  onCreateIssue: () => void
}

// External system sync: registers global window keyboard shortcuts (`Cmd/Ctrl+K`, `g+...`, `c`, `/`).
export function useProjectShortcuts(options: ProjectShortcutOptions) {
  const pendingGoRef = useRef(false)
  const latestRef = useRef(options)
  latestRef.current = options

  useEffect(() => {
    let timer: number | null = null

    const clearPendingGo = () => {
      pendingGoRef.current = false
      if (timer !== null) {
        window.clearTimeout(timer)
        timer = null
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const current = latestRef.current
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        clearPendingGo()
        current.onToggleCommandBar()
        return
      }

      if (current.commandBarOpen || current.modalOpen) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isEditableElement(event.target)) return

      if (pendingGoRef.current) {
        const targetTab = resolveGoShortcut(event.key, current.activeMode)
        clearPendingGo()
        if (targetTab) {
          event.preventDefault()
          current.onNavigateTab(targetTab)
        }
        return
      }

      const lower = event.key.toLowerCase()
      if (lower === 'g') {
        pendingGoRef.current = true
        timer = window.setTimeout(() => {
          pendingGoRef.current = false
          timer = null
        }, 800)
        return
      }

      if (lower === 'c' && current.canEdit) {
        event.preventDefault()
        current.onCreateIssue()
        return
      }

      if (event.key === '/') {
        event.preventDefault()
        current.searchInputRef.current?.focus()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      clearPendingGo()
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])
}
