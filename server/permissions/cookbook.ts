import { and, eq, isNull } from 'drizzle-orm'
import type { DbOrTx } from '../db/client'
import { cookbookMembers, cookbooks } from '../db/schema'
import type { ActorContext } from './actor'

export type CookbookRole = 'owner' | 'editor' | 'viewer'

export interface CookbookAccess {
  cookbookId: string
  ownerId: string
  visibility: 'members' | 'instance'
  role: CookbookRole | null
}

/** Loads the actor's relationship to a live cookbook, or null if it does not exist. */
export async function loadCookbookAccess(
  db: DbOrTx,
  actor: ActorContext,
  cookbookId: string,
): Promise<CookbookAccess | null> {
  const [row] = await db
    .select({
      cookbookId: cookbooks.id,
      ownerId: cookbooks.ownerId,
      visibility: cookbooks.visibility,
      role: cookbookMembers.role,
    })
    .from(cookbooks)
    .leftJoin(
      cookbookMembers,
      and(eq(cookbookMembers.cookbookId, cookbooks.id), eq(cookbookMembers.userId, actor.userId)),
    )
    .where(and(eq(cookbooks.id, cookbookId), isNull(cookbooks.deletedAt)))
    .limit(1)
  return row ?? null
}

// Pure rules – unit tested. Admins get no implicit access to private content.
export const canViewCookbook = (a: CookbookAccess) => a.role !== null || a.visibility === 'instance'
export const canEditCookbook = (a: CookbookAccess) => a.role === 'owner' || a.role === 'editor'
export const canManageCookbookMembers = (a: CookbookAccess) => a.role === 'owner'
export const canChangeCookbookVisibility = (a: CookbookAccess) => a.role === 'owner'
export const canDeleteCookbook = (a: CookbookAccess) => a.role === 'owner'
export const canLeaveCookbook = (a: CookbookAccess) => a.role === 'editor' || a.role === 'viewer'

export function cookbookPermissions(a: CookbookAccess) {
  return {
    edit: canEditCookbook(a),
    manageMembers: canManageCookbookMembers(a),
    delete: canDeleteCookbook(a),
    leave: canLeaveCookbook(a),
  }
}
