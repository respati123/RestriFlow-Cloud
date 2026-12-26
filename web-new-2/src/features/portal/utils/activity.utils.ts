import type { IssueActivityEvent } from '../models/portal.model'

// Where a name in the sentence leads when clicked.
export type ActivityTarget = { kind: 'issue' | 'epic' | 'sprint'; id: string }

// A name shown in the sentence that opens its target. The label is text already present in `values`.
export interface ActivityLink {
  label: string
  target: ActivityTarget
}

export interface ActivityLine {
  key: string
  values?: Record<string, string>
  links?: ActivityLink[]
}

// Names the view knows and the event only holds ids or codes for.
export interface ActivityLookups {
  member: (id: string) => string | null
  epic: (id: string) => string | null
  sprint: (id: string) => string | null
  status: (status: string) => string
  priority: (priority: string) => string
  field: (field: string) => string
  issueId: (key: string) => string | null
}

const DASH = '–'
const text = (value: unknown) => (value === null || value === undefined || value === '' ? DASH : String(value))

// Adds a link only when the name resolved, so an unknown id stays plain text.
function linked(line: ActivityLine, label: string | null, target: ActivityTarget): ActivityLine {
  return label ? { ...line, links: [{ label, target }] } : line
}

function sprintLine(key: string, details: IssueActivityEvent['details'], look: ActivityLookups): ActivityLine {
  const id = details.sprintId ?? ''
  const name = id ? look.sprint(id) : null
  return linked({ key, values: { sprint: name ?? DASH } }, name, { kind: 'sprint', id })
}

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
          to
            ? { key: 'projects.activity.assigned', values: { to: look.member(String(to)) ?? DASH } }
            : { key: 'projects.activity.unassigned' },
        )
        break
      case 'parentId': {
        if (!to) {
          lines.push({ key: 'projects.activity.epicRemoved' })
          break
        }
        const epic = look.epic(String(to))
        lines.push(linked({ key: 'projects.activity.epicSet', values: { to: epic ?? DASH } }, epic, { kind: 'epic', id: String(to) }))
        break
      }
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
      return [sprintLine('projects.activity.sprintAdded', details, look)]
    case 'issue.sprint_removed':
      return [sprintLine('projects.activity.sprintRemoved', details, look)]
    case 'issue.ticket_saved':
      return [{ key: 'projects.activity.ticketSaved' }]
    case 'issue.readiness_override_set':
      return [{ key: 'projects.activity.overrideSet', values: { reason: text(details.reason) } }]
    case 'issue.readiness_override_cleared':
      return [{ key: 'projects.activity.overrideCleared' }]
    case 'issue.dependencies_set': {
      if (!details.dependsOn?.length) return [{ key: 'projects.activity.dependenciesCleared' }]
      const links = details.dependsOn.flatMap((key) => {
        const id = look.issueId(key)
        return id ? [{ label: key, target: { kind: 'issue' as const, id } }] : []
      })
      return [
        {
          key: 'projects.activity.dependenciesSet',
          values: { list: details.dependsOn.join(', ') },
          links: links.length ? links : undefined,
        },
      ]
    }
    case 'issue.acceptance_criteria_set':
      return details.numbers?.length
        ? [{ key: 'projects.activity.criteriaSet', values: { list: details.numbers.map((number) => `AC${number}`).join(', ') } }]
        : [{ key: 'projects.activity.criteriaCleared' }]
    case 'issue.checklist_added':
      return [{ key: 'projects.activity.checklistAdded' }]
    case 'issue.link_added':
      return [{ key: 'projects.activity.linkAdded', values: { to: text(details.to) } }]
    case 'issue.attachment_added':
      return [{ key: 'projects.activity.attachmentAdded', values: { fileName: text(details.fileName) } }]
    case 'issue.attachment_deleted':
      return [{ key: 'projects.activity.attachmentDeleted', values: { fileName: text(details.fileName) } }]
    case 'issue.ranked':
      return [{ key: 'projects.activity.ranked' }]
    case 'issue.source_reviewed':
      return [{ key: 'projects.activity.sourceReviewed' }]
    default:
      return [{ key: 'projects.activity.other', values: { action: event.action } }]
  }
}
