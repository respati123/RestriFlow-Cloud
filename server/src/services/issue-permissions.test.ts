import { describe, expect, test } from 'bun:test'
import type { IssueRow } from '@/models/issue'
import { checkPermissions } from '@/services/issues'
import type { ProjectRoles } from '@/services/project-roles'

const roles = (workspaceRole: ProjectRoles['workspaceRole'], disciplines: string[]): ProjectRoles => {
  const owner = workspaceRole === 'owner'
  const isPm = owner || (workspaceRole === 'editor' && disciplines.includes('pm'))
  const isTechLead = owner || (workspaceRole === 'editor' && disciplines.includes('tech_lead'))
  return { workspaceRole, viaAdmin: false, disciplines, isPm, isTechLead, isApprover: isPm || isTechLead }
}
const issue = (fields: Partial<IssueRow>) => ({ type: 'task', status: 'todo', assigneeId: null, role: null, ...fields }) as IssueRow
const person = { userId: 'u-1' }
const moves = (who: ProjectRoles, what: IssueRow, status: string) => () => checkPermissions(what, who, person, { status } as never)

// Who may move an issue, without the database: the rules of one function.
describe('checkPermissions', () => {
  test('QA moves a story to done, the PM too, a developer never', () => {
    const story = issue({ type: 'story', status: 'in_qa' })
    expect(moves(roles('editor', ['qa']), story, 'done')).not.toThrow()
    expect(moves(roles('editor', ['pm']), story, 'done')).not.toThrow()
    expect(moves(roles('editor', ['backend']), story, 'done')).toThrow()
  })

  test('the tech lead moves a story but does not finish it', () => {
    const story = issue({ type: 'story', status: 'in_progress' })
    expect(moves(roles('editor', ['tech_lead']), story, 'in_qa')).not.toThrow()
    expect(moves(roles('editor', ['tech_lead']), story, 'done')).toThrow()
  })

  test('a viewer holds no role, whatever disciplines they were given', () => {
    const story = issue({ type: 'story', status: 'in_qa' })
    expect(moves(roles('viewer', ['qa']), story, 'done')).toThrow()
    const step = issue({ type: 'subtask', role: 'backend' })
    expect(moves(roles('viewer', ['backend']), step, 'in_progress')).toThrow()
  })

  test('a sub-task moves for its assignee and for members of its role, not for others', () => {
    const step = issue({ type: 'subtask', role: 'backend', assigneeId: 'u-2' })
    expect(moves(roles('editor', ['backend']), step, 'in_progress')).not.toThrow()
    expect(moves(roles('editor', ['frontend']), step, 'in_progress')).toThrow()
    expect(moves(roles('editor', ['frontend']), issue({ ...step, assigneeId: 'u-1' }), 'in_progress')).not.toThrow()
  })

  test('the owner holds every role', () => {
    expect(moves(roles('owner', []), issue({ type: 'story', status: 'in_qa' }), 'done')).not.toThrow()
  })
})
