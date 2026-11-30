import { describe, expect, it } from 'vitest'
import { isEditableElement, resolveGoShortcut } from './project-shortcuts.utils'

describe('project-shortcuts.utils', () => {
  it('detects editable form elements', () => {
    expect(isEditableElement({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true)
    expect(isEditableElement({ tagName: 'textarea' } as unknown as EventTarget)).toBe(true)
    expect(isEditableElement({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true)
    expect(isEditableElement({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget)).toBe(true)
    expect(isEditableElement({ tagName: 'BUTTON' } as unknown as EventTarget)).toBe(false)
    expect(isEditableElement(null)).toBe(false)
  })

  it('resolves g+<key> navigation shortcuts across scrum and kanban', () => {
    expect(resolveGoShortcut('i', 'scrum')).toBe('issues')
    expect(resolveGoShortcut('B', 'kanban')).toBe('board')
    expect(resolveGoShortcut('l', 'scrum')).toBe('backlog')
    expect(resolveGoShortcut('l', 'kanban')).toBeNull()
    expect(resolveGoShortcut('e', 'scrum')).toBe('specs')
    expect(resolveGoShortcut('f', 'scrum')).toBe('productFlow')
    expect(resolveGoShortcut('t', 'scrum')).toBe('timeline')
    expect(resolveGoShortcut('r', 'scrum')).toBe('reports')
    expect(resolveGoShortcut('R', 'kanban')).toBe('reports')
    expect(resolveGoShortcut('v', 'scrum')).toBe('releases')
    expect(resolveGoShortcut('V', 'kanban')).toBe('releases')
    expect(resolveGoShortcut('s', 'scrum')).toBe('settings')
    expect(resolveGoShortcut('z', 'scrum')).toBeNull()
  })
})
