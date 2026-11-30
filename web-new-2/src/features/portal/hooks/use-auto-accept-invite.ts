import { useEffect, useRef } from 'react'

// External system sync: automatically claims a workspace invitation token once authenticated.
export function useAutoAcceptInvite(
  authenticated: boolean,
  token: string,
  onAccept: (token: string) => void,
) {
  const attemptedTokenRef = useRef<string>('')
  const latestAcceptRef = useRef(onAccept)
  latestAcceptRef.current = onAccept

  useEffect(() => {
    // Signing out forgets the attempt, so the next account that signs in claims the invite again.
    if (!authenticated || !token) {
      attemptedTokenRef.current = ''
      return
    }
    if (attemptedTokenRef.current === token) return
    attemptedTokenRef.current = token
    latestAcceptRef.current(token)
  }, [authenticated, token])
}
