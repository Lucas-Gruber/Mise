import { and, eq, isNull, or, sql } from 'drizzle-orm'
import { generateKeyBetween } from 'fractional-indexing'
import type { CategoryInfo } from '#shared/schemas/recipe-api'
import { useDb } from '../../db/client'
import { categories } from '../../db/schema'
import { requireScope, type ActorContext } from '../../permissions/actor'
import { conflict, notFound } from '../errors'

/** Built-in categories (owner NULL) plus the actor's own; own ones only see their owner. */
export async function listCategories(actor: ActorContext): Promise<CategoryInfo[]> {
  requireScope(actor, 'recipes:read')
  const rows = await useDb()
    .select({
      id: categories.id,
      name: categories.name,
      slug: categories.slug,
      icon: categories.icon,
      ownerId: categories.ownerId,
    })
    .from(categories)
    .where(or(isNull(categories.ownerId), eq(categories.ownerId, actor.userId)))
    .orderBy(sql`${categories.ownerId} nulls first`, sql`${categories.sortKey} collate "C"`)
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    slug: r.ownerId ? null : r.slug,
    icon: r.icon,
    own: r.ownerId !== null,
  }))
}

const slugify = (name: string) =>
  name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80) || 'kategorie'

async function nameTaken(actor: ActorContext, name: string, exceptId?: string) {
  const [row] = await useDb()
    .select({ id: categories.id })
    .from(categories)
    .where(
      and(
        or(isNull(categories.ownerId), eq(categories.ownerId, actor.userId)),
        eq(sql`lower(${categories.name})`, name.toLowerCase()),
        exceptId ? sql`${categories.id} <> ${exceptId}` : sql`true`,
      ),
    )
    .limit(1)
  return Boolean(row)
}

export async function createCategory(
  actor: ActorContext,
  input: { name: string; icon?: string | null },
): Promise<CategoryInfo> {
  requireScope(actor, 'recipes:write')
  if (await nameTaken(actor, input.name)) throw conflict('This category already exists', 'taken')
  const [last] = await useDb()
    .select({ sortKey: categories.sortKey })
    .from(categories)
    .where(eq(categories.ownerId, actor.userId))
    .orderBy(sql`${categories.sortKey} collate "C" desc`)
    .limit(1)
  const [row] = await useDb()
    .insert(categories)
    .values({
      ownerId: actor.userId,
      name: input.name,
      slug: `${slugify(input.name)}-${Date.now().toString(36)}`,
      icon: input.icon ?? null,
      sortKey: generateKeyBetween(last?.sortKey ?? null, null),
    })
    .returning()
  return { id: row!.id, name: row!.name, slug: null, icon: row!.icon, own: true }
}

async function requireOwn(actor: ActorContext, id: string) {
  const [row] = await useDb()
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.id, id), eq(categories.ownerId, actor.userId)))
  if (!row) throw notFound('Category')
}

export async function updateCategory(
  actor: ActorContext,
  id: string,
  patch: { name?: string; icon?: string | null },
): Promise<CategoryInfo> {
  requireScope(actor, 'recipes:write')
  await requireOwn(actor, id)
  if (patch.name && (await nameTaken(actor, patch.name, id))) {
    throw conflict('This category already exists', 'taken')
  }
  const [row] = await useDb()
    .update(categories)
    .set({
      ...(patch.name ? { name: patch.name } : {}),
      ...(patch.icon !== undefined ? { icon: patch.icon ?? null } : {}),
    })
    .where(eq(categories.id, id))
    .returning()
  return { id: row!.id, name: row!.name, slug: null, icon: row!.icon, own: true }
}

/** Deletes an own category; recipes keep everything else. */
export async function deleteCategory(actor: ActorContext, id: string) {
  requireScope(actor, 'recipes:write')
  await requireOwn(actor, id)
  await useDb().delete(categories).where(eq(categories.id, id))
}
