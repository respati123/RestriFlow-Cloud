import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import type { SQL } from 'bun'
import { findUserByEmail, findUserById, insertUser, isAdminUser, setPasswordHash, updateUserName, upsertAdminUser } from '@/repositories/users.repository'
import { databaseEnabled, openTestDatabase } from '@/testing/database'

describe.skipIf(!databaseEnabled)('users repository', () => {
  let db: SQL

  beforeAll(async () => {
    db = await openTestDatabase()
  })

  afterAll(async () => {
    await db.close()
  })

  test('insertUser reports true for a new email and false when the email is taken', async () => {
    const email = `users-${randomUUID()}@test.dev`

    expect(await insertUser(db, { id: randomUUID(), email, passwordHash: 'first' })).toBe(true)
    expect(await insertUser(db, { id: randomUUID(), email, passwordHash: 'second' })).toBe(false)
  })

  test('findUserByEmail returns the id and stored hash for a known email', async () => {
    const id = randomUUID()
    const email = `users-${randomUUID()}@test.dev`
    await insertUser(db, { id, email, passwordHash: 'stored-hash' })

    expect(await findUserByEmail(db, email)).toEqual({ id, email, name: null, passwordHash: 'stored-hash' })
  })

  test('findUserByEmail returns undefined for an unknown email', async () => {
    expect(await findUserByEmail(db, `missing-${randomUUID()}@test.dev`)).toBeUndefined()
  })

  test('insertUser stores the name when one is given, and updateUserName changes it', async () => {
    const id = randomUUID()
    await insertUser(db, { id, email: `named-${randomUUID()}@test.dev`, passwordHash: 'hash', name: 'Rina Putri' })
    expect((await findUserById(db, id))?.name).toBe('Rina Putri')

    await updateUserName(db, id, 'Rina P.')
    expect((await findUserById(db, id))?.name).toBe('Rina P.')
  })

  test('findUserById returns the id, email and name', async () => {
    const id = randomUUID()
    const email = `users-${randomUUID()}@test.dev`
    await insertUser(db, { id, email, passwordHash: 'stored-hash' })

    expect(await findUserById(db, id)).toEqual({ id, email, name: null })
    expect(await findUserById(db, randomUUID())).toBeUndefined()
  })

  test('setPasswordHash replaces the stored hash', async () => {
    const id = randomUUID()
    const email = `users-${randomUUID()}@test.dev`
    await insertUser(db, { id, email, passwordHash: 'old-hash' })

    await setPasswordHash(db, id, 'new-hash')

    expect((await findUserByEmail(db, email))?.passwordHash).toBe('new-hash')
  })

  test('upsertAdminUser creates an admin account for a new email', async () => {
    const email = `admin-${randomUUID()}@test.dev`

    const id = await upsertAdminUser(db, { id: randomUUID(), email, passwordHash: 'admin-hash' })

    expect(await isAdminUser(db, id)).toBe(true)
    expect((await findUserByEmail(db, email))?.passwordHash).toBe('admin-hash')
  })

  test('upsertAdminUser promotes an existing account and replaces its password hash', async () => {
    const existingId = randomUUID()
    const email = `promote-${randomUUID()}@test.dev`
    await insertUser(db, { id: existingId, email, passwordHash: 'member-hash' })

    const id = await upsertAdminUser(db, { id: randomUUID(), email, passwordHash: 'admin-hash' })

    expect(id).toBe(existingId)
    expect(await isAdminUser(db, existingId)).toBe(true)
    expect((await findUserByEmail(db, email))?.passwordHash).toBe('admin-hash')
  })

  test('isAdminUser is false for an ordinary account and for an unknown id', async () => {
    const id = randomUUID()
    await insertUser(db, { id, email: `member-${randomUUID()}@test.dev`, passwordHash: 'hash' })

    expect(await isAdminUser(db, id)).toBe(false)
    expect(await isAdminUser(db, randomUUID())).toBe(false)
  })
})
