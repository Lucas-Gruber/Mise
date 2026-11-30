import { and, eq, sql } from 'drizzle-orm'
import { generateKeyBetween } from 'fractional-indexing'
import type { ChapterPatch, CookbookChapter, CookbookRecipeMove } from '#shared/schemas/cookbook'
import { useDb, withTx, type Tx } from '../../db/client'
import { cookbookChapters, cookbookRecipes, cookbooks } from '../../db/schema'
import { requireScope, type ActorContext } from '../../permissions/actor'
import {
  canEditCookbook,
  canViewCookbook,
  loadCookbookAccess,
  type CookbookAccess,
} from '../../permissions/cookbook'
import { forbidden, notFound, validationError } from '../errors'

/**
 * Chapters structure a cookbook ("Vorspeisen", "Weihnachten"); recipes are ordered manually.
 * Both use fractional sort keys, so a move rewrites a single row.
 */
async function requireCookbook(
  db: Tx | ReturnType<typeof useDb>,
  actor: ActorContext,
  cookbookId: string,
  edit: boolean,
): Promise<CookbookAccess> {
  const access = await loadCookbookAccess(db, actor, cookbookId)
  if (!access || !canViewCookbook(access)) throw notFound('Cookbook')
  if (edit && !canEditCookbook(access)) throw forbidden()
  return access
}

const byKey = (column: typeof cookbookChapters.sortKey | typeof cookbookRecipes.sortKey) =>
  sql`${column} collate "C"`

/** Sort key between the neighbours given by `before`/`after` within an ordered list of keys. */
function keyFor(
  ordered: { id: string; sortKey: string }[],
  placement: { before?: string; after?: string | null },
  field: string,
): string | undefined {
  const others = ordered
  if (placement.before) {
    const i = others.findIndex((x) => x.id === placement.before)
    if (i < 0)
      throw validationError([{ path: ['before'], code: 'not_found', message: `Unknown ${field}` }])
    return generateKeyBetween(others[i - 1]?.sortKey ?? null, others[i]!.sortKey)
  }
  if (placement.after === null) return generateKeyBetween(null, others[0]?.sortKey ?? null)
  if (placement.after) {
    const i = others.findIndex((x) => x.id === placement.after)
    if (i < 0)
      throw validationError([{ path: ['after'], code: 'not_found', message: `Unknown ${field}` }])
    return generateKeyBetween(others[i]!.sortKey, others[i + 1]?.sortKey ?? null)
  }
  return undefined
}

async function touch(tx: Tx, cookbookId: string) {
  await tx.update(cookbooks).set({ updatedAt: new Date() }).where(eq(cookbooks.id, cookbookId))
}

export async function listChapters(
  actor: ActorContext,
  cookbookId: string,
): Promise<CookbookChapter[]> {
  requireScope(actor, 'cookbooks:read')
  const db = useDb()
  await requireCookbook(db, actor, cookbookId, false)
  return db
    .select({
      id: cookbookChapters.id,
      title: cookbookChapters.title,
      description: cookbookChapters.description,
      recipeCount: sql<number>`(select count(*)::int from ${cookbookRecipes} cr where cr.chapter_id = ${cookbookChapters.id})`,
    })
    .from(cookbookChapters)
    .where(eq(cookbookChapters.cookbookId, cookbookId))
    .orderBy(byKey(cookbookChapters.sortKey))
}

export async function createChapter(
  actor: ActorContext,
  cookbookId: string,
  input: { title: string; description?: string | null },
): Promise<CookbookChapter> {
  requireScope(actor, 'cookbooks:write')
  const id = await withTx(async (tx) => {
    await requireCookbook(tx, actor, cookbookId, true)
    const [last] = await tx
      .select({ sortKey: cookbookChapters.sortKey })
      .from(cookbookChapters)
      .where(eq(cookbookChapters.cookbookId, cookbookId))
      .orderBy(sql`${cookbookChapters.sortKey} collate "C" desc`)
      .limit(1)
    const [row] = await tx
      .insert(cookbookChapters)
      .values({
        cookbookId,
        title: input.title,
        description: input.description ?? null,
        sortKey: generateKeyBetween(last?.sortKey ?? null, null),
      })
      .returning({ id: cookbookChapters.id })
    await touch(tx, cookbookId)
    return row!.id
  })
  return (await listChapters(actor, cookbookId)).find((c) => c.id === id)!
}

export async function updateChapter(
  actor: ActorContext,
  cookbookId: string,
  chapterId: string,
  patch: ChapterPatch,
): Promise<CookbookChapter> {
  requireScope(actor, 'cookbooks:write')
  await withTx(async (tx) => {
    await requireCookbook(tx, actor, cookbookId, true)
    const siblings = await tx
      .select({ id: cookbookChapters.id, sortKey: cookbookChapters.sortKey })
      .from(cookbookChapters)
      .where(eq(cookbookChapters.cookbookId, cookbookId))
      .orderBy(byKey(cookbookChapters.sortKey))
    if (!siblings.some((c) => c.id === chapterId)) throw notFound('Chapter')
    const sortKey = keyFor(
      siblings.filter((c) => c.id !== chapterId),
      patch,
      'chapter',
    )
    const values: Partial<typeof cookbookChapters.$inferInsert> = {}
    if (patch.title !== undefined) values.title = patch.title
    if (patch.description !== undefined) values.description = patch.description ?? null
    if (sortKey) values.sortKey = sortKey
    if (Object.keys(values).length) {
      await tx
        .update(cookbookChapters)
        .set({ ...values, updatedAt: new Date() })
        .where(eq(cookbookChapters.id, chapterId))
      await touch(tx, cookbookId)
    }
  })
  return (await listChapters(actor, cookbookId)).find((c) => c.id === chapterId)!
}

/** Deletes a chapter; its recipes stay in the cookbook without a chapter. */
export async function deleteChapter(actor: ActorContext, cookbookId: string, chapterId: string) {
  requireScope(actor, 'cookbooks:write')
  await withTx(async (tx) => {
    await requireCookbook(tx, actor, cookbookId, true)
    await tx
      .update(cookbookRecipes)
      .set({ chapterId: null })
      .where(
        and(eq(cookbookRecipes.cookbookId, cookbookId), eq(cookbookRecipes.chapterId, chapterId)),
      )
    const removed = await tx
      .delete(cookbookChapters)
      .where(and(eq(cookbookChapters.id, chapterId), eq(cookbookChapters.cookbookId, cookbookId)))
      .returning({ id: cookbookChapters.id })
    if (!removed.length) throw notFound('Chapter')
    await touch(tx, cookbookId)
  })
}

/** Moves a recipe to another chapter and/or position within the cookbook. */
export async function moveCookbookRecipe(
  actor: ActorContext,
  cookbookId: string,
  recipeId: string,
  move: CookbookRecipeMove,
) {
  requireScope(actor, 'cookbooks:write')
  await withTx(async (tx) => {
    await requireCookbook(tx, actor, cookbookId, true)
    const entries = await tx
      .select({
        id: cookbookRecipes.recipeId,
        sortKey: cookbookRecipes.sortKey,
        chapterId: cookbookRecipes.chapterId,
      })
      .from(cookbookRecipes)
      .where(eq(cookbookRecipes.cookbookId, cookbookId))
      .orderBy(byKey(cookbookRecipes.sortKey))
    const current = entries.find((e) => e.id === recipeId)
    if (!current) throw notFound('Recipe')
    const values: Partial<typeof cookbookRecipes.$inferInsert> = {}
    if (move.chapterId !== undefined) {
      if (move.chapterId) {
        const [chapter] = await tx
          .select({ id: cookbookChapters.id })
          .from(cookbookChapters)
          .where(
            and(
              eq(cookbookChapters.id, move.chapterId),
              eq(cookbookChapters.cookbookId, cookbookId),
            ),
          )
        if (!chapter) throw notFound('Chapter')
      }
      values.chapterId = move.chapterId ?? null
    }
    // Positions are relative to the recipes of the target chapter.
    const targetChapter =
      move.chapterId !== undefined ? (move.chapterId ?? null) : current.chapterId
    const siblings = entries.filter((e) => e.id !== recipeId && e.chapterId === targetChapter)
    let sortKey = keyFor(siblings, move, 'recipe')
    if (!sortKey && move.chapterId !== undefined) {
      // Moved to another chapter without a position: append at its end.
      sortKey = generateKeyBetween(siblings.at(-1)?.sortKey ?? null, null)
    }
    if (sortKey) values.sortKey = sortKey
    if (!Object.keys(values).length) return
    await tx
      .update(cookbookRecipes)
      .set(values)
      .where(
        and(eq(cookbookRecipes.cookbookId, cookbookId), eq(cookbookRecipes.recipeId, recipeId)),
      )
    await touch(tx, cookbookId)
  })
}
