import { describe, expect, test } from 'bun:test'
import {
  assignReleaseIssuesBody,
  createReleaseBody,
  generateReleaseNotesMarkdown,
  publishReleaseBody,
  STARTER_RELEASE_CHECKLIST,
} from './release'

describe('release models', () => {
  test('validates create/assign/publish payloads and starter checklist', () => {
    const created = createReleaseBody.parse({ name: 'v1.4.0', targetDate: '2026-12-01' })
    expect(created.withStarterChecklist).toBe(true)
    expect(STARTER_RELEASE_CHECKLIST).toHaveLength(3)

    expect(() => createReleaseBody.parse({ name: 'v1.4.0', targetDate: 'not-a-date' })).toThrow()

    const assigned = assignReleaseIssuesBody.parse({ addFromSprintId: 's-1', removeIssueIds: ['i-9'] })
    expect(assigned.addFromSprintId).toBe('s-1')
    expect(assigned.removeIssueIds).toEqual(['i-9'])

    const published = publishReleaseBody.parse({ incompleteAction: 'move', targetReleaseId: 'rel-2' })
    expect(published.incompleteAction).toBe('move')
    expect(published.targetReleaseId).toBe('rel-2')
  })

  test('generates grouped Markdown release notes from done issues only', () => {
    const md = generateReleaseNotesMarkdown(
      { name: 'v1.4.0', targetDate: '2026-12-01', releasedAt: null, description: 'Autumn launch' },
      [
        { id: '1', key: 'PARI-1', ticketCode: null, title: 'OAuth login', type: 'story', status: 'done' },
        { id: '2', key: 'PARI-2', ticketCode: 'AUTH-001-BE-1', title: 'Add session endpoint', type: 'task', status: 'done' },
        { id: '3', key: 'PARI-3', ticketCode: null, title: 'Fix token expiry', type: 'bug', status: 'done' },
        { id: '4', key: 'PARI-4', ticketCode: null, title: 'Incomplete work', type: 'task', status: 'in_progress' },
      ],
    )
    expect(md).toContain('# v1.4.0 (2026-12-01)')
    expect(md).toContain('### Features')
    expect(md).toContain('- **PARI-1** OAuth login')
    expect(md).toContain('### Improvements & Tasks')
    expect(md).toContain('- **AUTH-001-BE-1** Add session endpoint')
    expect(md).toContain('### Bug Fixes')
    expect(md).toContain('- **PARI-3** Fix token expiry')
    expect(md).not.toContain('Incomplete work')
  })
})
