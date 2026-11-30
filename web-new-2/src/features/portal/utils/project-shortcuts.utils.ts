import type { ProjectMode } from '../models/portal.model'
import type { ProjectSubTab } from './project-issues.utils'

export function isEditableElement(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false
  const el = target as { tagName?: string; isContentEditable?: boolean }
  if (el.isContentEditable) return true
  const tag = (el.tagName ?? '').toUpperCase()
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

export function resolveGoShortcut(key: string, mode: ProjectMode): ProjectSubTab | null {
  const lower = key.toLowerCase()
  if (lower === 'i') return 'issues'
  if (lower === 'b') return 'board'
  if (lower === 'l') return mode === 'scrum' ? 'backlog' : null
  if (lower === 'e') return 'specs'
  if (lower === 'f') return 'productFlow'
  if (lower === 't') return 'timeline'
  if (lower === 'r') return 'reports'
  if (lower === 'v') return 'releases'
  if (lower === 's') return 'settings'
  return null
}
