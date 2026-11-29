import { createHash } from 'node:crypto'
import { and, eq, lt } from 'drizzle-orm'
import { useDb } from '../../db/client'
import { idempotencyKeys } from '../../db/schema'
import type { ActorContext } from '../../permissions/actor'
import { conflict } from '../errors'

const TTL_MS = 24 * 60 * 60 * 1000

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(value ?? null)
}

/**
 * Runs `fn` at most once per (user, scope, key). A retry with the same key and the same request
 * returns the stored result; the same key with a different request is a conflict.
 */
export async function withIdempotency<T>(
  actor: ActorContext,
  scope: string,
  key: string | undefined,
  request: unknown,
  fn: () => Promise<T>,
): Promise<T> {
  if (!key) return fn()
  const db = useDb()
  const requestHash = createHash('sha256').update(canonical(request)).digest('hex')
  await db.delete(idempotencyKeys).where(lt(idempotencyKeys.expiresAt, new Date()))

  const claimed = await db
    .insert(idempotencyKeys)
    .values({
      userId: actor.userId,
      credentialId: actor.credentialId ?? null,
      scope,
      key,
      requestHash,
      state: 'in_progress',
      expiresAt: new Date(Date.now() + TTL_MS),
    })
    .onConflictDoNothing()
    .returning({ id: idempotencyKeys.id })

  if (!claimed.length) {
    const [existing] = await db
      .select()
      .from(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.userId, actor.userId),
          eq(idempotencyKeys.scope, scope),
          eq(idempotencyKeys.key, key),
        ),
      )
    if (!existing) return fn()
    if (existing.requestHash !== requestHash) {
      throw conflict(
        'This idempotency key was used for a different request',
        'idempotency_key_reused',
      )
    }
    if (existing.state !== 'completed') {
      throw conflict('A request with this idempotency key is still in progress', 'in_progress')
    }
    return existing.responseBody as T
  }

  try {
    const result = await fn()
    await db
      .update(idempotencyKeys)
      .set({ state: 'completed', responseBody: result as never, responseStatus: 200 })
      .where(eq(idempotencyKeys.id, claimed[0]!.id))
    return result
  } catch (error) {
    // Failed requests may be retried with the same key.
    await db.delete(idempotencyKeys).where(eq(idempotencyKeys.id, claimed[0]!.id))
    throw error
  }
}
