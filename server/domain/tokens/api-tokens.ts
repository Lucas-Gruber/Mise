import { and, desc, eq, gt, isNull, or } from 'drizzle-orm'
import { useDb } from '../../db/client'
import { apiTokens, users } from '../../db/schema'
import { SCOPES, type ActorContext, type Scope } from '../../permissions/actor'
import { recordAudit } from '../audit/audit'
import { generateToken, hashToken } from '../auth/tokens'
import { forbidden, notFound } from '../errors'

export const API_TOKEN_PREFIX = 'mise_pat_'

export interface ApiTokenInfo {
  id: string
  name: string
  tokenPrefix: string
  scopes: Scope[]
  expiresAt: string | null
  lastUsedAt: string | null
  createdAt: string
}

const toInfo = (r: typeof apiTokens.$inferSelect): ApiTokenInfo => ({
  id: r.id,
  name: r.name,
  tokenPrefix: r.tokenPrefix,
  scopes: r.scopes as Scope[],
  expiresAt: r.expiresAt?.toISOString() ?? null,
  lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
  createdAt: r.createdAt.toISOString(),
})

/** Personal access tokens can only be managed from a browser session, never by another token. */
function requireSession(actor: ActorContext) {
  if (actor.via !== 'session') throw forbidden('Tokens can only be managed when signed in')
}

/** Creates a token; the secret is returned exactly once and only its hash is stored. */
export async function createApiToken(
  actor: ActorContext,
  input: { name: string; scopes: Scope[]; expiresInDays?: number | null },
) {
  requireSession(actor)
  const scopes = [...new Set(input.scopes)].filter((s) => SCOPES.includes(s))
  const secret = `${API_TOKEN_PREFIX}${generateToken(32)}`
  const [row] = await useDb()
    .insert(apiTokens)
    .values({
      userId: actor.userId,
      name: input.name.trim(),
      tokenPrefix: secret.slice(0, API_TOKEN_PREFIX.length + 6),
      tokenHash: hashToken(secret),
      scopes,
      expiresAt: input.expiresInDays
        ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000)
        : null,
    })
    .returning()
  await recordAudit({
    action: 'token.create',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'api_token',
    targetId: row!.id,
    requestId: actor.requestId,
    metadata: { scopes: scopes.join(' ') },
  })
  return { token: secret, info: toInfo(row!) }
}

export async function listApiTokens(actor: ActorContext): Promise<ApiTokenInfo[]> {
  requireSession(actor)
  const rows = await useDb()
    .select()
    .from(apiTokens)
    .where(and(eq(apiTokens.userId, actor.userId), isNull(apiTokens.revokedAt)))
    .orderBy(desc(apiTokens.createdAt))
  return rows.map(toInfo)
}

export async function revokeApiToken(actor: ActorContext, tokenId: string) {
  requireSession(actor)
  const revoked = await useDb()
    .update(apiTokens)
    .set({ revokedAt: new Date() })
    .where(
      and(
        eq(apiTokens.id, tokenId),
        eq(apiTokens.userId, actor.userId),
        isNull(apiTokens.revokedAt),
      ),
    )
    .returning({ id: apiTokens.id })
  if (!revoked.length) throw notFound('Token')
  await recordAudit({
    action: 'token.revoke',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'api_token',
    targetId: tokenId,
    requestId: actor.requestId,
  })
}

const TOUCH_INTERVAL_MS = 5 * 60 * 1000

/** Resolves a bearer token to an actor (or null). Updates `last_used_at` at most every 5 min. */
export async function authenticateApiToken(
  secret: string,
  requestId: string,
): Promise<ActorContext | null> {
  if (!secret.startsWith(API_TOKEN_PREFIX) || secret.length > 200) return null
  const now = new Date()
  const [row] = await useDb()
    .select({
      id: apiTokens.id,
      userId: apiTokens.userId,
      scopes: apiTokens.scopes,
      lastUsedAt: apiTokens.lastUsedAt,
      role: users.role,
    })
    .from(apiTokens)
    .innerJoin(users, eq(users.id, apiTokens.userId))
    .where(
      and(
        eq(apiTokens.tokenHash, hashToken(secret)),
        isNull(apiTokens.revokedAt),
        or(isNull(apiTokens.expiresAt), gt(apiTokens.expiresAt, now)),
        eq(users.status, 'active'),
        isNull(users.deletedAt),
      ),
    )
    .limit(1)
  if (!row) return null
  if (!row.lastUsedAt || now.getTime() - row.lastUsedAt.getTime() > TOUCH_INTERVAL_MS) {
    await useDb().update(apiTokens).set({ lastUsedAt: now }).where(eq(apiTokens.id, row.id))
  }
  return {
    userId: row.userId,
    role: row.role,
    via: 'api_token',
    scopes: new Set(row.scopes as Scope[]),
    credentialId: row.id,
    requestId,
  }
}
