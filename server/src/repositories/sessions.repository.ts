import type { SQL } from 'bun'
import type { AuthUser } from '@/models/workspace'

export type SessionClient = 'web' | 'desktop' | 'cli'

export interface SessionRecord {
  id: string
  client: SessionClient
  device: string
  createdAt: Date
  lastUsedAt: Date
}

export async function insertSession(
  db: SQL,
  session: { id: string; tokenHash: string; userId: string; expiresAt: Date; client: SessionClient; device: string },
): Promise<void> {
  await db`INSERT INTO sessions (id, token_hash, user_id, expires_at, client, device) VALUES (${session.id}, ${session.tokenHash}, ${session.userId}, ${session.expiresAt}, ${session.client}, ${session.device})`
}

// A command line or desktop session as MCP sees it (the two share one stored sign-in): the user, and the playbook read that a key keeps on its own row.
export interface CliSessionAuth {
  sessionId: string
  userId: string
  guideVersion: string | null
  guideReadAt: Date | null
}

export async function findCliSession(db: SQL, tokenHash: string): Promise<CliSessionAuth | undefined> {
  const [row] = await db`SELECT id AS "sessionId", user_id AS "userId", guide_version AS "guideVersion", guide_read_at AS "guideReadAt" FROM sessions WHERE token_hash = ${tokenHash} AND client IN ('cli', 'desktop') AND expires_at > now()`
  return row
}

export async function markSessionGuideRead(db: SQL, sessionId: string, version: string): Promise<void> {
  await db`UPDATE sessions SET guide_version = ${version}, guide_read_at = now() WHERE id = ${sessionId}`
}

// Only live sessions count. An expired row is treated the same as a missing one.
export async function findSession(db: SQL, tokenHash: string): Promise<{ sessionId: string; user: AuthUser } | undefined> {
  const [row] = await db`SELECT s.id AS "sessionId", u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ${tokenHash} AND s.expires_at > now()`
  if (!row) return undefined
  return { sessionId: String(row.sessionId), user: { id: String(row.id), email: String(row.email), name: row.name ? String(row.name) : null } }
}

export async function deleteSession(db: SQL, tokenHash: string): Promise<void> {
  await db`DELETE FROM sessions WHERE token_hash = ${tokenHash}`
}

export async function deleteSessionsForUser(db: SQL, userId: string): Promise<void> {
  await db`DELETE FROM sessions WHERE user_id = ${userId}`
}

export async function listLiveSessions(db: SQL, userId: string): Promise<SessionRecord[]> {
  const rows = await db`SELECT id, client, device, created_at AS "createdAt", last_used_at AS "lastUsedAt" FROM sessions WHERE user_id = ${userId} AND expires_at > now() ORDER BY created_at DESC`
  return rows.map((row: { id: unknown; client: unknown; device: unknown; createdAt: Date; lastUsedAt: Date }) => ({ id: String(row.id), client: row.client as SessionClient, device: String(row.device), createdAt: row.createdAt, lastUsedAt: row.lastUsedAt }))
}

// Removes one session, but only one that belongs to this user. Returns false when no such session exists for them.
export async function deleteSessionById(db: SQL, userId: string, sessionId: string): Promise<boolean> {
  const rows = await db`DELETE FROM sessions WHERE id = ${sessionId} AND user_id = ${userId} RETURNING id`
  return rows.length > 0
}
