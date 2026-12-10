import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { SQL } from 'bun'
import { databaseEnabled, openScratchDatabase, type ScratchDatabase } from '@/testing/database'

// Migration 0041 labels test cases positive or negative, records the tech lead's approval of a ticket,
// and lets an epic hold UI designs.
describe.skipIf(!databaseEnabled)('epic hub schema (migration 0041)', () => {
  let scratch: ScratchDatabase
  let db: SQL

  const rejects = async (run: () => PromiseLike<unknown>) => {
    await expect(Promise.resolve().then(run)).rejects.toThrow()
  }

  beforeAll(async () => {
    scratch = await openScratchDatabase()
    db = scratch.db
    await scratch.migrate(40)
    await db`INSERT INTO users (id, email, password_hash) VALUES ('u1', 'owner@test.dev', 'x')`
    await db`INSERT INTO workspaces (id, name, owner_id) VALUES ('w1', 'Expenses', 'u1')`
    await db`INSERT INTO projects (id, workspace_id, name, created_by, key) VALUES ('p1', 'w1', 'Expenses', 'u1', 'EXP')`
    await db`INSERT INTO issues (id, project_id, number, type, title, created_by, feature_prefix, feature_number) VALUES ('e1', 'p1', 1, 'epic', 'Sign in', 'u1', 'AUTH', 1)`
    await db`INSERT INTO issues (id, project_id, number, type, parent_id, title, status, role, created_by) VALUES ('t1', 'p1', 2, 'task', 'e1', 'Endpoint', 'todo', 'backend', 'u1')`
    await db`INSERT INTO issue_ticket_details (issue_id, epic_id, role_code, ticket_seq) VALUES ('t1', 'e1', 'BE', 1)`
    await db`INSERT INTO story_test_cases (id, story_id, number, title, created_by) VALUES ('tc-old', 'e1', 1, 'Old case', 'u1')`
    await scratch.migrate(41)
  })

  afterAll(async () => {
    await scratch.drop()
  })

  test('an old test case has no kind, and a new one is positive or negative', async () => {
    expect((await db`SELECT kind FROM story_test_cases WHERE id = 'tc-old'`)[0].kind).toBeNull()
    await db`INSERT INTO story_test_cases (id, story_id, number, title, created_by, kind) VALUES ('tc-neg', 'e1', 2, 'Wrong password', 'u1', 'negative')`
    await rejects(() => db`INSERT INTO story_test_cases (id, story_id, number, title, created_by, kind) VALUES ('tc-bad', 'e1', 3, 'Bad', 'u1', 'maybe')`)
  })

  test('an existing ticket starts without approval, and an approval names who and when', async () => {
    expect((await db`SELECT approved_by, approved_at FROM issue_ticket_details WHERE issue_id = 't1'`)[0]).toEqual({ approved_by: null, approved_at: null })
    await db`UPDATE issue_ticket_details SET approved_by = 'u1', approved_at = now() WHERE issue_id = 't1'`
    expect((await db`SELECT approved_by FROM issue_ticket_details WHERE issue_id = 't1'`)[0].approved_by).toBe('u1')
  })

  test('an epic holds a UI design and its approval', async () => {
    await db`INSERT INTO story_designs (id, story_id, title, url, created_by) VALUES ('d1', 'e1', 'Login screen', 'https://stitch.example/s/1', 'u1')`
    await db`UPDATE issues SET design_approved_by = 'u1', design_approved_at = now() WHERE id = 'e1'`
    expect((await db`SELECT design_approved_by FROM issues WHERE id = 'e1'`)[0].design_approved_by).toBe('u1')
  })
})
