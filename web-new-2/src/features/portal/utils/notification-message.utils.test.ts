import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import type { AppNotification } from '../models/portal.model'
import { notificationMessage } from './notification-message.utils'

const t = ((key: string, values?: Record<string, unknown>) => (values ? `${key} ${JSON.stringify(values)}` : key)) as unknown as TFunction
const notification = (kind: AppNotification['kind'], data: Record<string, unknown>): AppNotification => ({
  id: 'n',
  kind,
  link: '/w/ws/projects',
  data,
  readAt: null,
  createdAt: '2026-11-30T10:00:00Z',
})

describe('notificationMessage', () => {
  it('names a status move on its own and lists other changed fields', () => {
    expect(
      notificationMessage(
        t,
        notification('issue_updated', { actor: 'Ana', key: 'AD-12', title: 'Badge', fields: ['status'], status: 'in_review' }),
      ),
    ).toBe('notif.issueMoved {"actor":"Ana","key":"AD-12","title":"Badge","status":"projects.status.in_review"}')
    expect(
      notificationMessage(
        t,
        notification('issue_updated', { actor: 'Ana', key: 'AD-12', title: 'Badge', fields: ['priority', 'dueDate'] }),
      ),
    ).toContain('notif.issueUpdated')
    expect(notificationMessage(t, notification('issue_assigned', { actor: 'Ana', key: 'AD-12', title: 'Badge' }))).toBe(
      'notif.issueAssigned {"actor":"Ana","key":"AD-12","title":"Badge"}',
    )
  })

  it('words the handovers between roles', () => {
    const data = { actor: 'Ana', key: 'AD-12', title: 'Badge', changed: ['errors', 'apiSurface'] }
    expect(notificationMessage(t, notification('contract_changed', data))).toBe(
      'notif.contractChanged {"actor":"Ana","key":"AD-12","title":"Badge","sections":"errors, apiSurface"}',
    )
    const kinds = [
      'spec_published',
      'contract_published',
      'ticket_unassigned',
      'ready_for_review',
      'epic_ready_for_qa',
      'ticket_unblocked',
    ] as const
    for (const kind of kinds) expect(notificationMessage(t, notification(kind, data))).not.toBe('notif.fallback')
  })
})
