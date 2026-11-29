import type { IssueActivityEvent } from '../models/portal.model'

export interface ActivityLine {
  key: string
  values?: Record<string, string>
}

// Names the view knows and the event only holds ids or codes for.
export interface ActivityLookups {
  member: (id: string) => string | null
  epic: (id: string) => string | null
  sprint: (id: string) => string | null
  status: (status: string) => string
  priority: (priority: string) => string
  field: (field: string) => string
}

const DASH = '–'
const text = (value: unknown) => (value === null || value === undefined || value === '' ? DASH : String(value))

function changeLines(changes: NonNullable<IssueActivityEvent['details']['changes']>, look: ActivityLookups): ActivityLine[] {
  const lines: ActivityLine[] = []
  for (const [field, change] of Object.entries(changes)) {
    if ('changed' in change) {
      lines.push({ key: field === 'description' ? 'projects.activity.description' : 'projects.activity.acceptanceCriteria' })
      continue
    }
    const { from, to } = change
    switch (field) {
      case 'status':
        lines.push({ key: 'projects.activity.status', values: { from: look.status(text(from)), to: look.status(text(to)) } })
        break
      case 'priority':
        lines.push({ key: 'projects.activity.priority', values: { from: look.priority(text(from)), to: look.priority(text(to)) } })
        break
      case 'points':
        lines.push({ key: 'projects.activity.points', values: { from: text(from), to: text(to) } })
        break
      case 'assigneeId':
        lines.push(
          to ? { key: 'projects.activity.assigned', values: { to: look.member(String(to)) ?? DASH } } : { key: 'projects.activity.unassigned' },
        )
        break
      case 'parentId':
        lines.push(to ? { key: 'projects.activity.epicSet', values: { to: look.epic(String(to)) ?? DASH } } : { key: 'projects.activity.epicRemoved' })
        break
      case 'title':
        lines.push({ key: 'projects.activity.renamed', values: { to: text(to) } })
        break
      case 'startDate':
      case 'dueDate':
        lines.push({ key: `projects.activity.${field}`, values: { from: text(from), to: text(to) } })
        break
      default:
        lines.push({ key: 'projects.activity.updatedFields', values: { fields: look.field(field) } })
    }
  }
  return lines
}

// What one event says, as one or more sentences. An update lists each changed field. Older updates that only kept the
// field names say which fields changed.
export function describeActivity(event: IssueActivityEvent, look: ActivityLookups): ActivityLine[] {
  const details = event.details ?? {}
  switch (event.action) {
    case 'issue.created':
      return [{ key: 'projects.activity.created' }]
    case 'issue.updated': {
      const lines = details.changes ? changeLines(details.changes, look) : []
      if (lines.length > 0) return lines
      const fields = (details.fields ?? []).map(look.field)
      return fields.length > 0 ? [{ key: 'projects.activity.updatedFields', values: { fields: fields.join(', ') } }] : []
    }
    case 'issue.published':
      return [{ key: 'projects.activity.published' }]
    case 'issue.sprint_added':
      return [{ key: 'projects.activity.sprintAdded', values: { sprint: (details.sprintId && look.sprint(details.sprintId)) || DASH } }]
    case 'issue.sprint_removed':
      return [{ key: 'projects.activity.sprintRemoved', values: { sprint: (details.sprintId && look.sprint(details.sprintId)) || DASH } }]
    case 'issue.ticket_saved':
      return [{ key: 'projects.activity.ticketSaved' }]
    case 'issue.readiness_override_set':
      return [{ key: 'projects.activity.overrideSet', values: { reason: text(details.reason) } }]
    case 'issue.readiness_override_cleared':
      return [{ key: 'projects.activity.overrideCleared' }]
    case 'issue.dependencies_set':
      return details.dependsOn?.length
        ? [{ key: 'projects.activity.dependenciesSet', values: { list: details.dependsOn.join(', ') } }]
        : [{ key: 'projects.activity.dependenciesCleared' }]
    case 'issue.acceptance_criteria_set':
      return details.numbers?.length
        ? [{ key: 'projects.activity.criteriaSet', values: { list: details.numbers.map(number => `AC${number}`).join(', ') } }]
        : [{ key: 'projects.activity.criteriaCleared' }]
    case 'issue.checklist_added':
      return [{ key: 'projects.activity.checklistAdded' }]
    case 'issue.link_added':
      return [{ key: 'projects.activity.linkAdded', values: { to: text(details.to) } }]
    case 'issue.ranked':
      return [{ key: 'projects.activity.ranked' }]
    case 'issue.source_reviewed':
      return [{ key: 'projects.activity.sourceReviewed' }]
    default:
      return [{ key: 'projects.activity.other', values: { action: event.action } }]
  }
}
