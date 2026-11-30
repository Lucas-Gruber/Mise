import { and, desc, eq, gt, isNull, lt, sql } from 'drizzle-orm'
import type { DbOrTx, Tx } from '../../db/client'
import { useDb } from '../../db/client'
import { invitationRedemptions, invitations, users } from '../../db/schema'
import type { ActorContext } from '../../permissions/actor'
import { recordAudit } from '../audit/audit'
import { DomainError, forbidden, notFound } from '../errors'
import { generateToken, hashToken } from './tokens'

const DAY = 24 * 60 * 60 * 1000

export interface InvitationInfo {
  id: string
  email: string | null
  role: 'admin' | 'user'
  maxUses: number
  useCount: number
  expiresAt: string
  createdAt: string
  invitedBy: string
}

function requireAdminSession(actor: ActorContext) {
  if (actor.via !== 'session') throw forbidden('Invitations can only be managed when signed in')
  if (actor.role !== 'admin')
    throw forbidden('Only administrators can invite people to this server')
}

/** Server invitations (admins only). Returns the link token exactly once. */
export async function createInvitation(
  actor: ActorContext,
  input: {
    email?: string | null
    role?: 'admin' | 'user'
    maxUses?: number
    expiresInDays?: number
  },
) {
  requireAdminSession(actor)
  const token = generateToken(24)
  const [row] = await useDb()
    .insert(invitations)
    .values({
      tokenHash: hashToken(token),
      type: 'server',
      email: input.email?.trim().toLowerCase() || null,
      serverRole: input.role ?? 'user',
      invitedBy: actor.userId,
      maxUses: input.maxUses ?? 1,
      expiresAt: new Date(Date.now() + (input.expiresInDays ?? 7) * DAY),
    })
    .returning({ id: invitations.id })
  await recordAudit({
    action: 'invitation.create',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'invitation',
    targetId: row!.id,
    requestId: actor.requestId,
    metadata: { role: input.role ?? 'user', maxUses: input.maxUses ?? 1 },
  })
  return { token, id: row!.id }
}

export async function listInvitations(actor: ActorContext): Promise<InvitationInfo[]> {
  requireAdminSession(actor)
  const rows = await useDb()
    .select({
      id: invitations.id,
      email: invitations.email,
      role: invitations.serverRole,
      maxUses: invitations.maxUses,
      useCount: invitations.useCount,
      expiresAt: invitations.expiresAt,
      createdAt: invitations.createdAt,
      invitedBy: users.displayName,
    })
    .from(invitations)
    .innerJoin(users, eq(users.id, invitations.invitedBy))
    .where(
      and(
        eq(invitations.type, 'server'),
        isNull(invitations.revokedAt),
        gt(invitations.expiresAt, new Date()),
        lt(invitations.useCount, invitations.maxUses),
      ),
    )
    .orderBy(desc(invitations.createdAt))
  return rows.map((r) => ({
    ...r,
    expiresAt: r.expiresAt.toISOString(),
    createdAt: r.createdAt.toISOString(),
  }))
}

export async function revokeInvitation(actor: ActorContext, id: string) {
  requireAdminSession(actor)
  const revoked = await useDb()
    .update(invitations)
    .set({ revokedAt: new Date() })
    .where(and(eq(invitations.id, id), isNull(invitations.revokedAt)))
    .returning({ id: invitations.id })
  if (!revoked.length) throw notFound('Invitation')
}

/** Public check for the registration screen (does not reveal who invited). */
export async function checkInvitation(token: string, db: DbOrTx = useDb()) {
  const [row] = await db
    .select({ email: invitations.email })
    .from(invitations)
    .where(validInvitation(token))
  return row ? { valid: true as const, email: row.email } : { valid: false as const }
}

const validInvitation = (token: string) =>
  and(
    eq(invitations.tokenHash, hashToken(token)),
    eq(invitations.type, 'server'),
    isNull(invitations.revokedAt),
    gt(invitations.expiresAt, new Date()),
    lt(invitations.useCount, invitations.maxUses),
  )

/**
 * Consumes an invitation inside the registration transaction. The row is locked so a
 * single-use invitation cannot be redeemed twice concurrently.
 */
export async function redeemInvitation(tx: Tx, token: string, email: string) {
  const [row] = await tx.select().from(invitations).where(validInvitation(token)).for('update')
  if (!row)
    throw new DomainError('REGISTRATION_CLOSED', 'This invitation is invalid or has expired')
  if (row.email && row.email !== email.toLowerCase()) {
    throw new DomainError(
      'REGISTRATION_CLOSED',
      'This invitation is for a different e-mail address',
    )
  }
  await tx
    .update(invitations)
    .set({ useCount: sql`${invitations.useCount} + 1` })
    .where(eq(invitations.id, row.id))
  return { id: row.id, role: row.serverRole }
}

export async function recordRedemption(tx: Tx, invitationId: string, userId: string) {
  await tx.insert(invitationRedemptions).values({ invitationId, userId })
}
