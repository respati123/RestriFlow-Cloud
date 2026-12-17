import { useEffect, useRef } from 'react'

export interface EditorKey {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
}

// External system sync: the editor's keyboard shortcuts on the window. Keys typed inside a field are left alone, and
// the sandboxed canvas frames forward theirs through `handle` as well, because a key pressed there never reaches the window.
export function useEditorShortcuts(handle: (key: EditorKey) => void, enabled: boolean) {
  const latest = useRef(handle)
  latest.current = handle
  useEffect(() => {
    if (!enabled) return
    const on = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (target && (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target.isContentEditable)) return
      const mod = event.ctrlKey || event.metaKey
      if (event.key === 'Delete' || event.key === 'Backspace' || (mod && ['d', 'z', 'y', 'g'].includes(event.key.toLowerCase())))
        event.preventDefault()
      latest.current(event)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [enabled])
}
