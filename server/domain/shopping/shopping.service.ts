import { and, asc, desc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm'
import { generateKeyBetween } from 'fractional-indexing'
import { uuidv7 } from 'uuidv7'
import {
  parseQuantity,
  addQuantities,
  mergeGroup,
  normalizeNameKey,
  scaleQuantity,
  scalingFactor,
  type ScaledQuantity,
} from '#shared/quantity'
import type { Quantity } from '#shared/schemas/quantity'
import type {
  AddRecipesResult,
  ShoppingItem,
  ShoppingListState,
  ShoppingListSummary,
  ShoppingOp,
} from '#shared/schemas/shopping'
import { categorize } from '#shared/shopping/categories'
import { useDb, withTx, type Tx } from '../../db/client'
import {
  shoppingListItems,
  shoppingListItemSources,
  shoppingListMembers,
  shoppingLists,
  users,
} from '../../db/schema'
import { requireScope, type ActorContext } from '../../permissions/actor'
import { recordAudit } from '../audit/audit'
import { conflict, forbidden, notFound, validationError } from '../errors'
import { getRecipe } from '../recipes/recipe.service'

type ItemRow = typeof shoppingListItems.$inferSelect

// ---------------------------------------------------------------- helpers

function toColumns(q: Quantity | null | undefined) {
  if (!q) {
    return {
      qKind: 'unspecified',
      qValue: null,
      qMin: null,
      qMax: null,
      unit: null,
      unitText: null,
      displayText: null,
    }
  }
  return {
    qKind: q.kind,
    qValue: q.kind === 'exact' ? q.value : null,
    qMin: q.kind === 'range' ? q.min : null,
    qMax: q.kind === 'range' ? q.max : null,
    unit: q.unit ?? null,
    unitText: q.unitText ?? null,
    displayText: q.text ?? null,
  }
}

function fromColumns(
  r: Pick<ItemRow, 'qKind' | 'qValue' | 'qMin' | 'qMax' | 'unit' | 'unitText' | 'displayText'>,
): Quantity | null {
  const common = {
    unit: (r.unit ?? null) as Quantity['unit'],
    ...(r.unitText ? { unitText: r.unitText } : {}),
    ...(r.displayText ? { text: r.displayText } : {}),
  }
  switch (r.qKind) {
    case 'exact':
      return { kind: 'exact', value: r.qValue ?? 0, ...common }
    case 'range':
      return { kind: 'range', min: r.qMin ?? 0, max: r.qMax ?? 0, ...common }
    case 'to_taste':
      return { kind: 'to_taste', ...common }
    case 'as_needed':
      return { kind: 'as_needed', ...common }
    default:
      return r.unit || r.unitText ? { kind: 'unspecified', ...common } : null
  }
}

function scaledToQuantity(s: ScaledQuantity): Quantity {
  const common = { unit: s.unit, ...(s.unitText ? { unitText: s.unitText } : {}) }
  if (s.kind === 'exact') return { kind: 'exact', value: s.value ?? 0, ...common }
  if (s.kind === 'range') return { kind: 'range', min: s.min ?? 0, max: s.max ?? 0, ...common }
  return { kind: s.kind, ...common } as Quantity
}

async function requireMembership(
  tx: Tx | ReturnType<typeof useDb>,
  actor: ActorContext,
  listId: string,
) {
  const [row] = await tx
    .select({ role: shoppingListMembers.role, archivedAt: shoppingLists.archivedAt })
    .from(shoppingListMembers)
    .innerJoin(shoppingLists, eq(shoppingLists.id, shoppingListMembers.listId))
    .where(
      and(eq(shoppingListMembers.listId, listId), eq(shoppingListMembers.userId, actor.userId)),
    )
  if (!row || row.archivedAt) throw notFound('Shopping list')
  return row.role
}

/** Increments the list's change sequence inside the transaction and returns the new value. */
async function bumpSeq(tx: Tx, listId: string): Promise<number> {
  const [row] = await tx
    .update(shoppingLists)
    .set({ changeSeq: sql`${shoppingLists.changeSeq} + 1`, updatedAt: new Date() })
    .where(eq(shoppingLists.id, listId))
    .returning({ seq: shoppingLists.changeSeq })
  return row!.seq
}

async function lastSortKey(tx: Tx, listId: string) {
  const [row] = await tx
    .select({ sortKey: shoppingListItems.sortKey })
    .from(shoppingListItems)
    .where(eq(shoppingListItems.listId, listId))
    .orderBy(desc(sql`${shoppingListItems.sortKey} collate "C"`))
    .limit(1)
  return row?.sortKey ?? null
}

// ------------------------------------------------------------------- lists

async function summaries(actor: ActorContext, listIds?: string[]): Promise<ShoppingListSummary[]> {
  const rows = await useDb()
    .select({
      id: shoppingLists.id,
      name: shoppingLists.name,
      role: shoppingListMembers.role,
      changeSeq: shoppingLists.changeSeq,
      memberCount: sql<number>`(select count(*)::int from shopping_list_members m where m.list_id = "shopping_lists"."id")`,
      openCount: sql<number>`(select count(*)::int from shopping_list_items i where i.list_id = "shopping_lists"."id" and not i.checked and i.deleted_at is null)`,
    })
    .from(shoppingLists)
    .innerJoin(
      shoppingListMembers,
      and(
        eq(shoppingListMembers.listId, shoppingLists.id),
        eq(shoppingListMembers.userId, actor.userId),
      ),
    )
    .where(
      and(
        isNull(shoppingLists.archivedAt),
        listIds ? inArray(shoppingLists.id, listIds) : undefined,
      ),
    )
    .orderBy(asc(shoppingLists.createdAt))
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    role: r.role,
    shared: r.memberCount > 1,
    openCount: r.openCount,
    changeSeq: r.changeSeq,
  }))
}

/** All lists of the actor; creates a personal default list on first use. */
export async function listShoppingLists(actor: ActorContext, defaultName = 'Einkaufsliste') {
  requireScope(actor, 'shopping:write')
  const lists = await summaries(actor)
  if (lists.length) return lists
  await createShoppingList(actor, defaultName)
  return summaries(actor)
}

export async function createShoppingList(actor: ActorContext, name: string) {
  requireScope(actor, 'shopping:write')
  const id = await withTx(async (tx) => {
    const [list] = await tx
      .insert(shoppingLists)
      .values({ ownerId: actor.userId, name: name.trim().slice(0, 80) })
      .returning({ id: shoppingLists.id })
    await tx
      .insert(shoppingListMembers)
      .values({ listId: list!.id, userId: actor.userId, role: 'owner' })
    return list!.id
  })
  return (await summaries(actor, [id]))[0]!
}

export async function renameShoppingList(actor: ActorContext, listId: string, name: string) {
  requireScope(actor, 'shopping:write')
  await withTx(async (tx) => {
    await requireMembership(tx, actor, listId)
    await tx
      .update(shoppingLists)
      .set({ name: name.trim().slice(0, 80) })
      .where(eq(shoppingLists.id, listId))
    await bumpSeq(tx, listId)
  })
  return (await summaries(actor, [listId]))[0]!
}

export async function deleteShoppingList(actor: ActorContext, listId: string) {
  requireScope(actor, 'shopping:write')
  const role = await requireMembership(useDb(), actor, listId)
  if (role !== 'owner') throw forbidden('Only the owner can delete this list')
  await useDb()
    .update(shoppingLists)
    .set({ archivedAt: new Date() })
    .where(eq(shoppingLists.id, listId))
}

export async function listShoppingListMembers(actor: ActorContext, listId: string) {
  requireScope(actor, 'shopping:write')
  await requireMembership(useDb(), actor, listId)
  return useDb()
    .select({ userId: users.id, displayName: users.displayName, role: shoppingListMembers.role })
    .from(shoppingListMembers)
    .innerJoin(users, eq(users.id, shoppingListMembers.userId))
    .where(eq(shoppingListMembers.listId, listId))
    .orderBy(asc(users.displayName))
}

export async function addShoppingListMember(
  actor: ActorContext,
  listId: string,
  identifier: string,
) {
  requireScope(actor, 'shopping:write')
  const role = await requireMembership(useDb(), actor, listId)
  if (role !== 'owner') throw forbidden('Only the owner can share this list')
  const id = identifier.trim().toLowerCase()
  const [target] = await useDb()
    .select({ id: users.id })
    .from(users)
    .where(
      and(
        isNull(users.deletedAt),
        eq(users.status, 'active'),
        or(eq(sql`lower(${users.email})`, id), eq(sql`lower(${users.username})`, id)),
      ),
    )
  if (!target) throw notFound('User')
  const inserted = await useDb()
    .insert(shoppingListMembers)
    .values({ listId, userId: target.id, role: 'editor' })
    .onConflictDoNothing()
    .returning({ userId: shoppingListMembers.userId })
  if (!inserted.length) throw conflict('This person is already a member', 'already_member')
  await recordAudit({
    action: 'shopping.member.add',
    result: 'success',
    actorUserId: actor.userId,
    targetType: 'user',
    targetId: target.id,
    requestId: actor.requestId,
  })
  return listShoppingListMembers(actor, listId)
}

/** Owners remove members; members may leave. */
export async function removeShoppingListMember(
  actor: ActorContext,
  listId: string,
  userId: string,
) {
  requireScope(actor, 'shopping:write')
  const role = await requireMembership(useDb(), actor, listId)
  if (userId !== actor.userId && role !== 'owner') throw forbidden()
  const removed = await useDb()
    .delete(shoppingListMembers)
    .where(
      and(
        eq(shoppingListMembers.listId, listId),
        eq(shoppingListMembers.userId, userId),
        eq(shoppingListMembers.role, 'editor'),
      ),
    )
    .returning({ userId: shoppingListMembers.userId })
  if (!removed.length) throw notFound('Member')
}

// ------------------------------------------------------------------- items

function toItem(
  r: ItemRow,
  sources: Map<string, { recipeId: string | null; title: string }[]>,
): ShoppingItem {
  return {
    id: r.id,
    name: r.name,
    quantity: fromColumns(r),
    category: r.category,
    note: r.note,
    checked: r.checked,
    sortKey: r.sortKey,
    sources: sources.get(r.id) ?? [],
    deleted: r.deletedAt !== null,
    changeSeq: r.changeSeq,
  }
}

/**
 * Current list state. With `sinceSeq` only items changed afterwards are returned – including
 * deletions (tombstones) – so offline clients can catch up incrementally.
 */
export async function getShoppingListState(
  actor: ActorContext,
  listId: string,
  sinceSeq?: number,
): Promise<ShoppingListState> {
  requireScope(actor, 'shopping:write')
  const db = useDb()
  await requireMembership(db, actor, listId)
  const [list] = await summaries(actor, [listId])
  const full = sinceSeq === undefined || sinceSeq < 0
  const rows = await db
    .select()
    .from(shoppingListItems)
    .where(
      and(
        eq(shoppingListItems.listId, listId),
        full ? isNull(shoppingListItems.deletedAt) : gt(shoppingListItems.changeSeq, sinceSeq!),
      ),
    )
    .orderBy(sql`${shoppingListItems.sortKey} collate "C"`)
  const sourceRows = rows.length
    ? await db
        .select({
          itemId: shoppingListItemSources.itemId,
          recipeId: shoppingListItemSources.recipeId,
          title: shoppingListItemSources.recipeTitleSnapshot,
        })
        .from(shoppingListItemSources)
        .where(
          inArray(
            shoppingListItemSources.itemId,
            rows.map((r) => r.id),
          ),
        )
    : []
  const sources = new Map<string, { recipeId: string | null; title: string }[]>()
  for (const s of sourceRows) {
    const list = sources.get(s.itemId) ?? []
    if (!list.some((x) => x.recipeId === s.recipeId))
      list.push({ recipeId: s.recipeId, title: s.title })
    sources.set(s.itemId, list)
  }
  return {
    list: list!,
    items: rows.map((r) => toItem(r, sources)),
    changeSeq: list!.changeSeq,
    full,
  }
}

/** Applies offline-capable operations in order (last writer wins per item). */
export async function applyShoppingOps(
  actor: ActorContext,
  listId: string,
  ops: ShoppingOp[],
  sinceSeq?: number,
) {
  requireScope(actor, 'shopping:write')
  if (ops.length) {
    await withTx(async (tx) => {
      await requireMembership(tx, actor, listId)
      const seq = await bumpSeq(tx, listId)
      let sortKey = await lastSortKey(tx, listId)
      const now = new Date()
      for (const op of ops) {
        if (op.type === 'upsert') {
          const item = op.item
          const [existing] = await tx
            .select({ listId: shoppingListItems.listId })
            .from(shoppingListItems)
            .where(eq(shoppingListItems.id, item.id))
          // Ids are client-generated: never let an op touch an item of another list.
          if (existing && existing.listId !== listId) continue
          let name = item.name
          let quantity = item.quantity as Quantity | undefined
          if (item.parse && !quantity) {
            const parsed = parseQuantity(item.name, 'de')
            const found = !(parsed.quantity.kind === 'unspecified' && !parsed.quantity.unit)
            if (found && parsed.rest.trim()) {
              quantity = parsed.quantity as Quantity
              name = parsed.rest.trim()
            }
          }
          const values = {
            name,
            nameKey: normalizeNameKey(name),
            ...toColumns(quantity),
            mergeGroup: quantity ? mergeGroup(quantity) : 'free:none',
            category: item.category ?? categorize(name),
            note: item.note ?? null,
            checked: item.checked ?? false,
            checkedAt: item.checked ? now : null,
            checkedBy: item.checked ? actor.userId : null,
            changeSeq: seq,
            updatedAt: now,
            deletedAt: null,
          }
          if (existing) {
            await tx.update(shoppingListItems).set(values).where(eq(shoppingListItems.id, item.id))
          } else {
            sortKey = item.sortKey ?? generateKeyBetween(sortKey, null)
            await tx
              .insert(shoppingListItems)
              .values({ id: item.id, listId, sortKey, createdBy: actor.userId, ...values })
          }
        } else if (op.type === 'check') {
          await tx
            .update(shoppingListItems)
            .set({
              checked: op.checked,
              checkedAt: op.checked ? now : null,
              checkedBy: op.checked ? actor.userId : null,
              changeSeq: seq,
              updatedAt: now,
            })
            .where(and(eq(shoppingListItems.id, op.id), eq(shoppingListItems.listId, listId)))
        } else if (op.type === 'delete') {
          await tx
            .update(shoppingListItems)
            .set({ deletedAt: now, changeSeq: seq, updatedAt: now })
            .where(and(eq(shoppingListItems.id, op.id), eq(shoppingListItems.listId, listId)))
        } else if (op.type === 'clearChecked') {
          await tx
            .update(shoppingListItems)
            .set({ deletedAt: now, changeSeq: seq, updatedAt: now })
            .where(
              and(
                eq(shoppingListItems.listId, listId),
                eq(shoppingListItems.checked, true),
                isNull(shoppingListItems.deletedAt),
              ),
            )
        }
      }
    })
  }
  return getShoppingListState(actor, listId, sinceSeq)
}

/**
 * Adds a recipe's ingredients, scaled to `servings`. Optional ingredients and alternatives are
 * skipped by default; compatible amounts of the same ingredient are merged (e.g. 200 g + 0.3 kg).
 * Mass and volume are never merged with each other.
 */
export interface AddRecipeInput {
  recipeId: string
  /** Target yield (servings or pieces, depending on the recipe); default: the recipe's yield. */
  servings?: number
  variantId?: string | null
  includeOptional?: boolean
}

async function prepareRecipe(actor: ActorContext, input: AddRecipeInput) {
  const recipe = await getRecipe(actor, input.recipeId)
  const factor =
    recipe.yield && recipe.yield.scalable !== false && input.servings
      ? scalingFactor(input.servings, recipe.yield.amount)
      : 1
  const variantId =
    input.variantId ?? recipe.variants.find((v) => v.isBase)?.id ?? recipe.variants[0]?.id ?? null
  const all = recipe.ingredientGroups.flatMap((g) => g.ingredients)
  const ingredients = all.filter(
    (i) =>
      !i.alternativeOf &&
      (input.includeOptional || !i.optional) &&
      (!i.variantId || !variantId || i.variantId === variantId),
  )
  return { input, recipe, factor, ingredients, skipped: all.length - ingredients.length }
}

/** Adds one recipe; see {@link addRecipesToShoppingList}. */
export type { AddRecipesResult }

export async function addRecipeToShoppingList(
  actor: ActorContext,
  listId: string,
  input: AddRecipeInput,
): Promise<AddRecipesResult> {
  return addRecipesToShoppingList(actor, listId, [input])
}

/**
 * Adds the scaled ingredients of several recipes in one transaction. Equal ingredients (same
 * normalized name and compatible unit, e.g. g and kg) are added up – across the recipes and with
 * open entries already on the list; every entry keeps its recipe sources.
 */
export async function addRecipesToShoppingList(
  actor: ActorContext,
  listId: string,
  inputs: AddRecipeInput[],
): Promise<AddRecipesResult> {
  requireScope(actor, 'shopping:write')
  if (!inputs.length) {
    throw validationError([{ path: ['recipes'], code: 'empty', message: 'No recipes given' }])
  }
  // Load (and permission-check) every recipe before writing anything.
  const prepared: Awaited<ReturnType<typeof prepareRecipe>>[] = []
  for (const input of inputs) prepared.push(await prepareRecipe(actor, input))

  let added = 0
  let merged = 0
  await withTx(async (tx) => {
    await requireMembership(tx, actor, listId)
    const seq = await bumpSeq(tx, listId)
    let sortKey = await lastSortKey(tx, listId)
    const now = new Date()
    for (const { input, recipe, factor, ingredients } of prepared) {
      for (const ing of ingredients) {
        const quantity = scaledToQuantity(scaleQuantity(ing.quantity, factor))
        const nameKey = normalizeNameKey(ing.name)
        const group = mergeGroup(quantity)
        const [existing] = await tx
          .select()
          .from(shoppingListItems)
          .where(
            and(
              eq(shoppingListItems.listId, listId),
              eq(shoppingListItems.nameKey, nameKey),
              eq(shoppingListItems.mergeGroup, group),
              eq(shoppingListItems.checked, false),
              isNull(shoppingListItems.deletedAt),
            ),
          )
          .limit(1)
        let itemId: string
        if (existing) {
          const current = fromColumns(existing)
          const sum = current ? addQuantities(current, quantity) : null
          if (sum)
            await tx
              .update(shoppingListItems)
              .set({ ...toColumns(sum), displayText: null, changeSeq: seq, updatedAt: now })
              .where(eq(shoppingListItems.id, existing.id))
          else
            await tx
              .update(shoppingListItems)
              .set({ changeSeq: seq, updatedAt: now })
              .where(eq(shoppingListItems.id, existing.id))
          itemId = existing.id
          merged++
        } else {
          itemId = uuidv7()
          sortKey = generateKeyBetween(sortKey, null)
          await tx.insert(shoppingListItems).values({
            id: itemId,
            listId,
            sortKey,
            name: ing.name,
            nameKey,
            ...toColumns(quantity),
            mergeGroup: group,
            category: categorize(ing.name, ing.shoppingCategory),
            createdBy: actor.userId,
            changeSeq: seq,
          })
          added++
        }
        await tx.insert(shoppingListItemSources).values({
          itemId,
          recipeId: recipe.id,
          ingredientId: ing.id,
          recipeTitleSnapshot: recipe.title,
          servings: input.servings ?? recipe.yield?.amount ?? null,
          scaleFactor: factor,
          qKind: quantity.kind,
          qValue: quantity.kind === 'exact' ? quantity.value : null,
          qMin: quantity.kind === 'range' ? quantity.min : null,
          qMax: quantity.kind === 'range' ? quantity.max : null,
          unit: quantity.unit ?? null,
          addedBy: actor.userId,
        })
      }
    }
  })
  for (const { recipe } of prepared) {
    await recordAudit({
      action: 'shopping.recipe.add',
      result: 'success',
      actorUserId: actor.userId,
      targetType: 'recipe',
      targetId: recipe.id,
      requestId: actor.requestId,
      metadata: { listId },
    })
  }
  return {
    added,
    merged,
    skipped: prepared.reduce((n, p) => n + p.skipped, 0),
    recipes: prepared.map(({ input, recipe }) => ({
      recipeId: recipe.id,
      title: recipe.title,
      servings: input.servings ?? recipe.yield?.amount ?? null,
    })),
  }
}
