import { and, eq, gt, isNull } from 'drizzle-orm'
import { useMiseConfig } from '../../config'
import { useDb, type DbOrTx } from '../../db/client'
import { passwordCredentials, sessions, users } from '../../db/schema'
import { generateToken, hashToken } from './tokens'

const DAY = 24 * 60 * 60 * 1000
/** last_seen / idle expiry are refreshed at most this often to avoid a write per request. */
const TOUCH_INTERVAL_MS = 5 * 60 * 1000

export interface SessionUser {
  sessionId: string
  userId: string
  role: 'admin' | 'user'
  displayName: string
  email: string | null
  username: string | null
  /** Set after an administrative password reset: only the password change is allowed. */
  mustChangePassword: boolean
  hasPassword: boolean
}

export async function createSession(
  userId: string,
  meta: { authMethod: 'password' | 'oidc'; userAgent?: string | null; ipPrefix?: string | null },
  db: DbOrTx = useDb(),
) {
  const config = useMiseConfig()
  const token = generateToken()
  const now = Date.now()
  const expiresAt = new Date(now + config.sessionMaxAgeDays * DAY)
  await db.insert(sessions).values({
    id: hashToken(token),
    userId,
    authMethod: meta.authMethod,
    expiresAt,
    idleExpiresAt: new Date(Math.min(now + config.sessionIdleDays * DAY, expiresAt.getTime())),
    userAgent: meta.userAgent?.slice(0, 300) ?? null,
    ipPrefix: meta.ipPrefix ?? null,
  })
  return { token, expiresAt }
}

/** Resolves a raw session token to an active user, sliding the idle expiry. */
export async function validateSession(token: string): Promise<SessionUser | null> {
  if (!token || token.length > 200) return null
  const db = useDb()
  const id = hashToken(token)
  const now = new Date()
  const [row] = await db
    .select({
      sessionId: sessions.id,
      userId: users.id,
      role: users.role,
      displayName: users.displayName,
      email: users.email,
      username: users.username,
      lastSeenAt: sessions.lastSeenAt,
      expiresAt: sessions.expiresAt,
      mustChange: passwordCredentials.mustChange,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(passwordCredentials, eq(passwordCredentials.userId, users.id))
    .where(
      and(
        eq(sessions.id, id),
        isNull(sessions.revokedAt),
        gt(sessions.expiresAt, now),
        gt(sessions.idleExpiresAt, now),
        eq(users.status, 'active'),
        isNull(users.deletedAt),
      ),
    )
    .limit(1)
  if (!row) return null

  if (now.getTime() - row.lastSeenAt.getTime() > TOUCH_INTERVAL_MS) {
    const idleDays = useMiseConfig().sessionIdleDays
    await db
      .update(sessions)
      .set({
        lastSeenAt: now,
        idleExpiresAt: new Date(Math.min(now.getTime() + idleDays * DAY, row.expiresAt.getTime())),
      })
      .where(eq(sessions.id, id))
  }

  return {
    sessionId: row.sessionId,
    userId: row.userId,
    role: row.role,
    displayName: row.displayName,
    email: row.email,
    username: row.username,
    mustChangePassword: row.mustChange === true,
    hasPassword: row.mustChange !== null,
  }
}

export async function revokeSession(sessionId: string, db: DbOrTx = useDb()) {
  await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.id, sessionId))
}

export async function revokeAllSessions(userId: string, db: DbOrTx = useDb()) {
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)))
}
