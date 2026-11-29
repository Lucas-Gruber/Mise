import { eq } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb, useDb } from '../../server/db/client'
import { auditEvents, passwordCredentials, sessions, users } from '../../server/db/schema'
import {
  changePassword,
  isSetupRequired,
  login,
  register,
} from '../../server/domain/auth/auth.service'
import { revokeSession, validateSession } from '../../server/domain/auth/sessions'
import { hashToken } from '../../server/domain/auth/tokens'
import { meta, setupTestDatabase } from './helpers/app'

describe('local authentication', () => {
  beforeAll(async () => {
    await setupTestDatabase({ MISE_REGISTRATION: 'invite' })
  })
  afterAll(async () => {
    await closeDb()
  })

  it('requires setup on an empty instance', async () => {
    expect(await isSetupRequired()).toBe(true)
  })

  it('makes the first registered user an administrator even if registration is invite-only', async () => {
    const { user, session } = await register(
      { displayName: 'Ada', email: 'Ada@Example.com', password: 'correct horse battery' },
      meta,
    )
    expect(user.role).toBe('admin')
    expect(session.token).toMatch(/^[\w-]{40,}$/)
    expect(await isSetupRequired()).toBe(false)

    // Only the hash is stored – never the raw token or password.
    const [row] = await useDb().select().from(sessions).where(eq(sessions.userId, user.id))
    expect(row!.id).toBe(hashToken(session.token))
    const [cred] = await useDb()
      .select()
      .from(passwordCredentials)
      .where(eq(passwordCredentials.userId, user.id))
    expect(cred!.passwordHash).toMatch(/^\$argon2id\$/)
    expect(cred!.passwordHash).not.toContain('correct horse')
  })

  it('rejects further registrations without invitation', async () => {
    await expect(
      register(
        { displayName: 'Bob', email: 'bob@example.com', password: 'another long secret' },
        meta,
      ),
    ).rejects.toMatchObject({ code: 'REGISTRATION_CLOSED' })
  })

  it('logs in by e-mail (case-insensitive) and validates the session', async () => {
    const { session, userId } = await login(
      { identifier: 'ADA@example.com', password: 'correct horse battery' },
      meta,
    )
    const resolved = await validateSession(session.token)
    expect(resolved).toMatchObject({ userId, role: 'admin', displayName: 'Ada' })
  })

  it('returns the same error for unknown users and wrong passwords', async () => {
    const wrong = login({ identifier: 'ada@example.com', password: 'nope nope nope' }, meta)
    const unknown = login({ identifier: 'ghost@example.com', password: 'nope nope nope' }, meta)
    const [a, b] = await Promise.allSettled([wrong, unknown])
    expect(a.status).toBe('rejected')
    expect(b.status).toBe('rejected')
    const ea = (a as PromiseRejectedResult).reason
    const eb = (b as PromiseRejectedResult).reason
    expect(ea.code).toBe('INVALID_CREDENTIALS')
    expect(eb.code).toBe(ea.code)
    expect(eb.message).toBe(ea.message)
  })

  it('records audit events without secrets', async () => {
    const events = await useDb().select().from(auditEvents)
    expect(events.map((e) => e.action)).toEqual(
      expect.arrayContaining(['auth.register', 'auth.login']),
    )
    expect(JSON.stringify(events)).not.toContain('correct horse')
  })

  it('rejects revoked sessions and sessions of disabled users', async () => {
    const { session } = await login(
      { identifier: 'ada@example.com', password: 'correct horse battery' },
      meta,
    )
    const resolved = await validateSession(session.token)
    await revokeSession(resolved!.sessionId)
    expect(await validateSession(session.token)).toBeNull()

    const second = await login(
      { identifier: 'ada@example.com', password: 'correct horse battery' },
      meta,
    )
    await useDb().update(users).set({ status: 'disabled' }).where(eq(users.id, second.userId))
    expect(await validateSession(second.session.token)).toBeNull()
    await useDb().update(users).set({ status: 'active' }).where(eq(users.id, second.userId))
    expect(await validateSession('garbage')).toBeNull()
  })

  it('changing the password revokes all other sessions', async () => {
    const a = await login(
      { identifier: 'ada@example.com', password: 'correct horse battery' },
      meta,
    )
    const fresh = await changePassword(
      a.userId,
      'correct horse battery',
      'a brand new passphrase',
      meta,
    )
    expect(await validateSession(a.session.token)).toBeNull()
    expect(await validateSession(fresh.token)).not.toBeNull()
    await expect(
      login({ identifier: 'ada@example.com', password: 'correct horse battery' }, meta),
    ).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' })
  })
})
