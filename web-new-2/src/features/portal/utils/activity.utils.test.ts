import { describe, expect, it } from 'vitest'
import type { IssueActivityEvent } from '../models/portal.model'
import { type ActivityLookups, describeActivity } from './activity.utils'

const look: ActivityLookups = {
  member: (id) => (id === 'u1' ? 'ana@corp.test' : null),
  epic: (id) => (id === 'e1' ? 'AUTH-001' : null),
  sprint: (id) => (id === 's1' ? 'Sprint 2' : null),
  status: (status) => `[${status}]`,
  priority: (priority) => `<${priority}>`,
  field: (field) => field.toUpperCase(),
  issueId: (key) => (key === 'AD-2' ? 'i2' : null),
}

const event = (action: string, details: IssueActivityEvent['details'] = {}): IssueActivityEvent => ({
  id: 'ev',
  action,
  details,
  createdAt: '2026-11-30T10:00:00Z',
  actor: { id: 'u1', email: 'ana@corp.test', name: 'Ana' },
  agentKeyName: null,
})

describe('describeActivity', () => {
  it('turns each changed field into its own line with names instead of ids', () => {
    const lines = describeActivity(
      event('issue.updated', {
        fields: ['status', 'assigneeId', 'parentId', 'description', 'dueDate'],
        changes: {
          status: { from: 'todo', to: 'in_progress' },
          assigneeId: { from: null, to: 'u1' },
          parentId: { from: 'e1', to: null },
          description: { changed: true },
          dueDate: { from: null, to: '2026-12-10' },
        },
      }),
      look,
    )
    expect(lines).toEqual([
      { key: 'projects.activity.status', values: { from: '[todo]', to: '[in_progress]' } },
      { key: 'projects.activity.assigned', values: { to: 'ana@corp.test' } },
      { key: 'projects.activity.epicRemoved' },
      { key: 'projects.activity.description' },
      { key: 'projects.activity.dueDate', values: { from: '–', to: '2026-12-10' } },
    ])
  })

  it('falls back to field names for updates recorded before values were kept', () => {
    expect(describeActivity(event('issue.updated', { fields: ['title', 'priority'] }), look)).toEqual([
      { key: 'projects.activity.updatedFields', values: { fields: 'TITLE, PRIORITY' } },
    ])
  })

  it('describes sprint, dependency and unknown events', () => {
    expect(describeActivity(event('issue.sprint_added', { sprintId: 's1' }), look)).toEqual([
      {
        key: 'projects.activity.sprintAdded',
        values: { sprint: 'Sprint 2' },
        links: [{ label: 'Sprint 2', target: { kind: 'sprint', id: 's1' } }],
      },
    ])
    expect(describeActivity(event('issue.sprint_removed', { sprintId: 'gone' }), look)[0].values).toEqual({ sprint: '–' })
    expect(describeActivity(event('issue.dependencies_set', { dependsOn: [] }), look)).toEqual([
      { key: 'projects.activity.dependenciesCleared' },
    ])
    expect(describeActivity(event('issue.dependencies_set', { dependsOn: ['AD-2', 'AD-9'] }), look)[0].links).toEqual([
      { label: 'AD-2', target: { kind: 'issue', id: 'i2' } },
    ])
    expect(describeActivity(event('issue.mystery'), look)).toEqual([
      { key: 'projects.activity.other', values: { action: 'issue.mystery' } },
    ])
  })
})
