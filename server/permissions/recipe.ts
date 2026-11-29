import { and, eq, isNull, or, sql, type SQL } from 'drizzle-orm'
import type { DbOrTx } from '../db/client'
import { cookbookMembers, cookbookRecipes, cookbooks, recipes } from '../db/schema'
import type { ActorContext } from './actor'
import type { CookbookRole } from './cookbook'

/**
 * A recipe is reachable through ownership or through cookbooks that contain it.
 * The actor's best cookbook role decides what they may do with someone else's recipe.
 */
export interface RecipeAccess {
  recipeId: string
  ownerId: string
  status: 'draft' | 'published'
  deleted: boolean
  bestCookbookRole: CookbookRole | null
  instanceVisible: boolean
  isOwner: boolean
}

const ROLE_RANK = { viewer: 1, editor: 2, owner: 3 } as const

export async function loadRecipeAccess(
  db: DbOrTx,
  actor: ActorContext,
  recipeId: string,
): Promise<RecipeAccess | null> {
  const [row] = await db
    .select({
      recipeId: recipes.id,
      ownerId: recipes.ownerId,
      status: recipes.status,
      deletedAt: recipes.deletedAt,
      bestRank: sql<number | null>`(
        select max(case ${cookbookMembers.role} when 'owner' then 3 when 'editor' then 2 else 1 end)
        from ${cookbookRecipes}
        join ${cookbooks} on ${cookbooks.id} = ${cookbookRecipes.cookbookId} and ${cookbooks.deletedAt} is null
        join ${cookbookMembers} on ${cookbookMembers.cookbookId} = ${cookbooks.id}
          and ${cookbookMembers.userId} = ${actor.userId}
        where ${cookbookRecipes.recipeId} = ${recipes.id}
      )`,
      instanceVisible: sql<boolean>`exists(
        select 1 from ${cookbookRecipes}
        join ${cookbooks} on ${cookbooks.id} = ${cookbookRecipes.cookbookId}
        where ${cookbookRecipes.recipeId} = ${recipes.id}
          and ${cookbooks.deletedAt} is null and ${cookbooks.visibility} = 'instance'
      )`,
    })
    .from(recipes)
    .where(eq(recipes.id, recipeId))
    .limit(1)
  if (!row) return null
  const rank = row.bestRank ?? 0
  const bestCookbookRole =
    rank === 3 ? 'owner' : rank === 2 ? 'editor' : rank === 1 ? 'viewer' : null
  return {
    recipeId: row.recipeId,
    ownerId: row.ownerId,
    status: row.status,
    deleted: row.deletedAt !== null,
    bestCookbookRole,
    instanceVisible: row.instanceVisible,
    isOwner: row.ownerId === actor.userId,
  }
}

const canCollaborate = (a: RecipeAccess) =>
  a.bestCookbookRole !== null && ROLE_RANK[a.bestCookbookRole] >= ROLE_RANK.editor

// Pure rules – unit tested.
/** Drafts are visible only to the owner and to owners/editors of a containing cookbook. */
export function canViewRecipe(a: RecipeAccess): boolean {
  if (a.deleted) return false
  if (a.isOwner || canCollaborate(a)) return true
  return a.status === 'published' && (a.bestCookbookRole === 'viewer' || a.instanceVisible)
}
export const canEditRecipe = (a: RecipeAccess) => !a.deleted && (a.isOwner || canCollaborate(a))
export const canDeleteRecipe = (a: RecipeAccess) => !a.deleted && a.isOwner
export const canDuplicateRecipe = canViewRecipe
export const canWriteRecipeUserData = canViewRecipe

export function recipePermissions(a: RecipeAccess) {
  return {
    edit: canEditRecipe(a),
    delete: canDeleteRecipe(a),
    duplicate: canDuplicateRecipe(a),
  }
}

/**
 * SQL predicate for recipe lists and search: exactly the recipes `canViewRecipe` allows.
 * Every list query must include it.
 */
export function visibleRecipesSql(actor: ActorContext): SQL {
  return and(
    isNull(recipes.deletedAt),
    or(
      eq(recipes.ownerId, actor.userId),
      sql`exists(
        select 1 from ${cookbookRecipes}
        join ${cookbooks} on ${cookbooks.id} = ${cookbookRecipes.cookbookId} and ${cookbooks.deletedAt} is null
        left join ${cookbookMembers} on ${cookbookMembers.cookbookId} = ${cookbooks.id}
          and ${cookbookMembers.userId} = ${actor.userId}
        where ${cookbookRecipes.recipeId} = ${recipes.id}
          and (
            ${cookbookMembers.role} in ('owner', 'editor')
            or (${recipes.status} = 'published'
                and (${cookbookMembers.role} = 'viewer' or ${cookbooks.visibility} = 'instance'))
          )
      )`,
    ),
  )!
}
