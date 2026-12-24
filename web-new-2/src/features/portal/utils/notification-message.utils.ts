import type { TFunction } from 'i18next'
import type { AppNotification } from '../models/portal.model'

// The sentence a notification reads as, shared by the bell menu and the pop-up toast so both say the same thing.
export function notificationMessage(t: TFunction, notification: AppNotification): string {
  const actor = value(notification, 'actor') || t('notif.actorFallback')
  const title = value(notification, 'title') || t('notif.taskFallback')
  const preview = value(notification, 'preview')

  switch (notification.kind) {
    case 'mcp_key_ready':
      return t('notif.keyReady', { keyName: value(notification, 'keyName') || t('notif.untitledKey') })
    case 'comment_mention':
      return preview ? t('notif.mentionedPreview', { actor, preview }) : t('notif.mentioned', { actor })
    case 'comment_reply':
      return preview ? t('notif.repliedPreview', { actor, preview }) : t('notif.replied', { actor })
    case 'task_comment':
      return preview ? t('notif.taskCommentedPreview', { actor, preview }) : t('notif.taskCommented', { actor })
    case 'task_assigned':
      return t('notif.assigned', { actor, title })
    case 'design_approved':
      return t('notif.designApproved', { actor, title })
    case 'issue_assigned':
      return t('notif.issueAssigned', { actor, key: value(notification, 'key'), title })
    case 'issue_updated': {
      const key = value(notification, 'key')
      const fields = Array.isArray(notification.data?.fields) ? (notification.data.fields as unknown[]).map(String) : []
      // A status move is the change people act on, so it is named on its own.
      if (fields.includes('status') && value(notification, 'status')) {
        return t('notif.issueMoved', { actor, key, title, status: t(`projects.status.${value(notification, 'status')}`) })
      }
      const changed = fields.map((field) => t(`projects.activity.field.${field}`, { defaultValue: field })).join(', ')
      return t('notif.issueUpdated', { actor, key, title, fields: changed })
    }
    case 'spec_published':
      return t('notif.specPublished', { actor, key: value(notification, 'key'), title })
    case 'contract_published':
      return t('notif.contractPublished', { actor, key: value(notification, 'key'), title })
    case 'contract_changed': {
      const changed = Array.isArray(notification.data?.changed) ? notification.data.changed.map(String).join(', ') : ''
      return t('notif.contractChanged', { actor, key: value(notification, 'key'), title, sections: changed })
    }
    case 'ticket_unassigned':
      return t('notif.ticketUnassigned', { actor, key: value(notification, 'key'), title })
    case 'ready_for_review':
      return t('notif.readyForReview', { actor, key: value(notification, 'key'), title })
    case 'ticket_unblocked':
      return t('notif.ticketUnblocked', { key: value(notification, 'key'), title, blocker: value(notification, 'blocker') })
    case 'epic_ready_for_qa':
      return t('notif.epicReadyForQa', { key: value(notification, 'key'), title })
    default:
      return t('notif.fallback')
  }
}

function value(notification: AppNotification, key: string): string {
  const result = notification.data?.[key]
  return typeof result === 'string' ? result.trim() : ''
}
