import { and, eq, isNull, or, sql } from 'drizzle-orm'
import type { LoginInput, RegisterInput } from '#shared/schemas/auth'
import { useMiseConfig } from '../../config'
import { useDb, withTx } from '../../db/client'
import { passwordCredentials, userPreferences, users } from '../../db/schema'
import { recordAudit } from '../audit/audit'
import { conflict, DomainError } from '../errors'
import { recordRedemption, redeemInvitation } from './invitations'
import { burnPasswordCheck, hashPassword, verifyPassword } from './passwords'
import { createSession, revokeAllSessions } from './sessions'

export interface RequestMeta {
  requestId: string
  ipPrefix: string | null
  userAgent: string | null
}

export const SETUP_LOCK = 0x4d495355 // serialises first-user bootstrap

export async function isSetupRequired(): Promise<boolean> {
  const [row] = await useDb()
    .select({ exists: sql<boolean>`exists(select 1 from ${users})` })
    .from(sql`(select 1) as _`)
  return !row?.exists
}

/**
 * Registers a local account. The very first account becomes server administrator, regardless
 * of the registration mode, so a fresh installation can always be set up.
 */
export async function register(input: RegisterInput, meta: RequestMeta) {
  const config = useMiseConfig()
  if (!config.localAuthEnabled) {
    throw new DomainError('REGISTRATION_CLOSED', 'Local accounts are disabled on this server')
  }

  const passwordHash = await hashPassword(input.password)
  const email = input.email.trim().toLowerCase()
  const username = input.username?.trim() || null

  const user = await withTx(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(${SETUP_LOCK})`)
    const [existing] = await tx
      .select({ any: sql<boolean>`exists(select 1 from ${users})` })
      .from(sql`(select 1) as _`)
    const firstUser = !existing?.any

    // Invitations work in "open" and "invite" mode; "closed" disables registration entirely.
    const useInvitation =
      !firstUser && Boolean(input.invitationToken) && config.registration !== 'closed'
    if (!firstUser && !useInvitation && config.registration !== 'open') {
      throw new DomainError(
        'REGISTRATION_CLOSED',
        config.registration === 'invite'
          ? 'Registration requires an invitation'
          : 'Registration is closed on this server',
      )
    }

    const [clash] = await tx
      .select({ id: users.id })
      .from(users)
      .where(
        or(
          eq(sql`lower(${users.email})`, email),
          username ? eq(sql`lower(${users.username})`, username.toLowerCase()) : sql`false`,
        ),
      )
      .limit(1)
    if (clash) throw conflict('An account with this e-mail or username already exists', 'taken')

    const invitation = useInvitation
      ? await redeemInvitation(tx, input.invitationToken!, email)
      : null

    const [created] = await tx
      .insert(users)
      .values({
        email,
        username,
        displayName: input.displayName.trim(),
        role: firstUser ? 'admin' : (invitation?.role ?? 'user'),
      })
      .returning({ id: users.id, role: users.role, displayName: users.displayName })
    await tx.insert(passwordCredentials).values({ userId: created!.id, passwordHash })
    await tx.insert(userPreferences).values({ userId: created!.id })
    if (invitation) await recordRedemption(tx, invitation.id, created!.id)
    return created!
  })

  await recordAudit({
    action: 'auth.register',
    result: 'success',
    actorUserId: user.id,
    targetType: 'user',
    targetId: user.id,
    requestId: meta.requestId,
    ipPrefix: meta.ipPrefix,
    userAgent: meta.userAgent,
    metadata: { role: user.role },
  })

  const session = await createSession(user.id, { authMethod: 'password', ...meta })
  return { user, session }
}

export async function login(input: LoginInput, meta: RequestMeta) {
  const config = useMiseConfig()
  if (!config.localAuthEnabled) {
    throw new DomainError('INVALID_CREDENTIALS', 'Local sign-in is disabled on this server')
  }
  const identifier = input.identifier.trim().toLowerCase()
  const [row] = await useDb()
    .select({
      id: users.id,
      status: users.status,
      passwordHash: passwordCredentials.passwordHash,
    })
    .from(users)
    .innerJoin(passwordCredentials, eq(passwordCredentials.userId, users.id))
    .where(
      and(
        isNull(users.deletedAt),
        or(
          eq(sql`lower(${users.email})`, identifier),
          eq(sql`lower(${users.username})`, identifier),
        ),
      ),
    )
    .limit(1)

  const valid = row ? await verifyPassword(row.passwordHash, input.password) : false
  if (!row) await burnPasswordCheck(input.password)

  if (!row || !valid || row.status !== 'active') {
    await recordAudit({
      action: 'auth.login',
      result: 'denied',
      actorUserId: row?.id ?? null,
      requestId: meta.requestId,
      ipPrefix: meta.ipPrefix,
      userAgent: meta.userAgent,
      metadata: { reason: !row || !valid ? 'invalid_credentials' : 'inactive' },
    })
    // Same message for every failure: no hint whether the account exists.
    throw new DomainError('INVALID_CREDENTIALS', 'E-mail/username or password is incorrect')
  }

  await useDb().update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, row.id))
  const session = await createSession(row.id, { authMethod: 'password', ...meta })
  await recordAudit({
    action: 'auth.login',
    result: 'success',
    actorUserId: row.id,
    requestId: meta.requestId,
    ipPrefix: meta.ipPrefix,
    userAgent: meta.userAgent,
  })
  return { userId: row.id, session }
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  meta: RequestMeta,
) {
  const [cred] = await useDb()
    .select({ passwordHash: passwordCredentials.passwordHash })
    .from(passwordCredentials)
    .where(eq(passwordCredentials.userId, userId))
  if (!cred || !(await verifyPassword(cred.passwordHash, currentPassword))) {
    throw new DomainError('INVALID_CREDENTIALS', 'Current password is incorrect')
  }
  const passwordHash = await hashPassword(newPassword)
  await withTx(async (tx) => {
    await tx
      .update(passwordCredentials)
      .set({ passwordHash, changedAt: new Date(), mustChange: false })
      .where(eq(passwordCredentials.userId, userId))
    await revokeAllSessions(userId, tx)
  })
  await recordAudit({
    action: 'auth.password.change',
    result: 'success',
    actorUserId: userId,
    requestId: meta.requestId,
    ipPrefix: meta.ipPrefix,
    userAgent: meta.userAgent,
  })
  return createSession(userId, { authMethod: 'password', ...meta })
}
