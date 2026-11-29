import { eq } from 'drizzle-orm'
import { useDb } from '../../../server/db/client'
import { users } from '../../../server/db/schema'
import type { ActorContext } from '../../../server/permissions/actor'

let counter = 0

/** Creates a user directly in the database and returns an actor for it. */
export async function createActor(
  name: string,
  opts: { role?: 'admin' | 'user'; scopes?: string[] } = {},
): Promise<ActorContext & { email: string; displayName: string }> {
  counter++
  const email = `${name.toLowerCase()}${counter}@mise.test`
  const [user] = await useDb()
    .insert(users)
    .values({ email, displayName: name, role: opts.role ?? 'user', username: `${name}${counter}` })
    .returning({ id: users.id })
  return {
    userId: user!.id,
    role: opts.role ?? 'user',
    via: opts.scopes ? 'api_token' : 'session',
    scopes: new Set(
      (opts.scopes ?? ['*']) as ActorContext['scopes'] extends ReadonlySet<infer T> ? T[] : never,
    ),
    requestId: `req-${counter}`,
    email,
    displayName: name,
  }
}

export async function disableUser(userId: string) {
  await useDb().update(users).set({ status: 'disabled' }).where(eq(users.id, userId))
}
