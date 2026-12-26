import { type QueryClient, skipToken, useQuery, useQueryClient } from '@tanstack/react-query'
import type { EpicDocument } from '../models/portal.model'
import { portalKeys } from './portal.keys'

// What the PM typed and did not save. base is the document they started from, so a save cannot overwrite a newer one.
export interface UnsavedSpec {
  base: EpicDocument | undefined
  title: string
  body: string
}

let watched: QueryClient | undefined
const warnBeforeLeaving = (event: BeforeUnloadEvent) => {
  if (watched?.getQueriesData({ queryKey: portalKeys.unsavedSpecs }).some(([, unsaved]) => unsaved)) event.preventDefault()
}

// Kept in the query cache, so the text survives a visit to another tab or page of the portal and goes away on sign-out.
export function useUnsavedSpec(epicId: string) {
  const client = useQueryClient()
  const queryKey = portalKeys.unsavedSpec(epicId)
  const { data } = useQuery<UnsavedSpec | null>({ queryKey, queryFn: skipToken, gcTime: Number.POSITIVE_INFINITY })
  const setUnsaved = (update: (current: UnsavedSpec | null) => UnsavedSpec | null) => {
    client.setQueryData<UnsavedSpec | null>(queryKey, (current) => update(current ?? null))
    watched = client
    window.addEventListener('beforeunload', warnBeforeLeaving)
  }
  return { unsaved: data ?? null, setUnsaved }
}
