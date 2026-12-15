import { useEffect } from 'react'

// External system sync: keeps browser history URL query string aligned with active project navigation state.
export function useSyncUrlSearch(enabled: boolean, search: string, onSync?: (url: string) => void) {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    const targetUrl = `${window.location.pathname}${search}`
    if (`${window.location.pathname}${window.location.search}` !== targetUrl) {
      window.history.replaceState({}, '', targetUrl)
      onSync?.(targetUrl)
    }
  }, [enabled, search, onSync])
}
