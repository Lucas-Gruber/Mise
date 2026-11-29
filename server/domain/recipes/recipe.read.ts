import { asc, eq, inArray } from 'drizzle-orm'
import type { RecipeDocument } from '#shared/schemas/recipe'
import type { DbOrTx } from '../../db/client'
import {
  categories,
  recipeAlerts,
  recipeCategories,
  recipeIngredientGroups,
  recipeIngredients,
  recipeMedia,
  recipePhases,
  recipes,
  recipeStepIngredients,
  recipeSteps,
  recipeStepVariantOverrides,
  recipeVariants,
} from '../../db/schema'

type Row<T extends { $inferSelect: unknown }> = T['$inferSelect']
type Doc = RecipeDocument
type Step = Doc['steps'][number]
type Alert = Doc['alerts'][number]

const opt = <T>(v: T | null | undefined): T | undefined => (v === null ? undefined : v)

function quantityFrom(r: {
  qKind: string | null
  qValue: number | null
  qMin: number | null
  qMax: number | null
  unit: string | null
  unitText: string | null
  displayText: string | null
}) {
  const common = {
    unit: (r.unit ?? null) as never,
    ...(r.unitText ? { unitText: r.unitText } : {}),
    ...(r.displayText ? { text: r.displayText } : {}),
  }
  switch (r.qKind) {
    case 'exact':
      return { kind: 'exact' as const, value: r.qValue ?? 0, ...common }
    case 'range':
      return { kind: 'range' as const, min: r.qMin ?? 0, max: r.qMax ?? 0, ...common }
    case 'to_taste':
      return { kind: 'to_taste' as const, ...common }
    case 'as_needed':
      return { kind: 'as_needed' as const, ...common }
    default:
      return { kind: 'unspecified' as const, ...common }
  }
}

function alertOut(a: Row<typeof recipeAlerts>): Alert {
  return {
    id: a.id,
    kind: a.kind,
    ...(a.title ? { title: a.title } : {}),
    body: a.body,
    ...(a.variantId ? { variantId: a.variantId } : {}),
  }
}

/** Loads a recipe with all content as a canonical document. No permission checks here. */
export async function loadRecipeDocument(db: DbOrTx, recipeId: string): Promise<Doc | null> {
  const [recipe] = await db.select().from(recipes).where(eq(recipes.id, recipeId))
  if (!recipe) return null

  const byPos = <T extends { position: number }>(rows: T[]) =>
    rows.sort((a, b) => a.position - b.position)

  const [groups, ingredients, variants, phases, steps, refs, overrides, alerts, media, cats] =
    await Promise.all([
      db.select().from(recipeIngredientGroups).where(eq(recipeIngredientGroups.recipeId, recipeId)),
      db.select().from(recipeIngredients).where(eq(recipeIngredients.recipeId, recipeId)),
      db.select().from(recipeVariants).where(eq(recipeVariants.recipeId, recipeId)),
      db.select().from(recipePhases).where(eq(recipePhases.recipeId, recipeId)),
      db.select().from(recipeSteps).where(eq(recipeSteps.recipeId, recipeId)),
      db.select().from(recipeStepIngredients).where(eq(recipeStepIngredients.recipeId, recipeId)),
      db
        .select()
        .from(recipeStepVariantOverrides)
        .where(eq(recipeStepVariantOverrides.recipeId, recipeId)),
      db.select().from(recipeAlerts).where(eq(recipeAlerts.recipeId, recipeId)),
      db.select().from(recipeMedia).where(eq(recipeMedia.recipeId, recipeId)),
      db
        .select({ id: categories.id, name: categories.name })
        .from(recipeCategories)
        .innerJoin(categories, eq(categories.id, recipeCategories.categoryId))
        .where(eq(recipeCategories.recipeId, recipeId))
        .orderBy(asc(categories.name)),
    ])

  const alertsFor = (pred: (a: Row<typeof recipeAlerts>) => boolean) =>
    byPos(alerts.filter(pred)).map(alertOut)

  const stepOut = (s: Row<typeof recipeSteps>): Step => {
    const stepAlerts = alertsFor((a) => a.stepId === s.id)
    const stepImages = byPos(media.filter((m) => m.role === 'step' && m.stepId === s.id))
    return {
      id: s.id,
      ...(s.title ? { title: s.title } : {}),
      body: s.body,
      ...(s.variantId ? { variantId: s.variantId } : {}),
      ...(s.settings ? { settings: s.settings as Step['settings'] } : {}),
      ingredients: byPos(refs.filter((r) => r.stepId === s.id)).map((r) => ({
        ingredientId: r.ingredientId,
        amount:
          r.amountMode === 'fraction'
            ? { mode: 'fraction' as const, fraction: r.fraction ?? 1 }
            : r.amountMode === 'quantity'
              ? { mode: 'quantity' as const, quantity: quantityFrom(r) }
              : r.amountMode === 'remaining'
                ? { mode: 'remaining' as const }
                : { mode: 'full' as const },
        ...(r.note ? { note: r.note } : {}),
      })),
      overrides: overrides
        .filter((o) => o.stepId === s.id)
        .map((o) => ({
          variantId: o.variantId,
          ...(o.title ? { title: o.title } : {}),
          ...(o.body ? { body: o.body } : {}),
          ...(o.settings ? { settings: o.settings as Step['settings'] } : {}),
          omit: o.omit,
        })),
      ...(stepImages.length
        ? {
            images: stepImages.map((m) => ({
              mediaId: m.mediaId,
              ...(m.caption ? { caption: m.caption } : {}),
              ...(m.altText ? { alt: m.altText } : {}),
            })),
          }
        : {}),
      ...(stepAlerts.length ? { alerts: stepAlerts } : {}),
      ...(s.provenance ? { provenance: s.provenance } : {}),
    }
  }

  const orderedSteps = byPos(steps)
  const orderedPhases = byPos(phases)

  return {
    id: recipe.id,
    ownerId: recipe.ownerId,
    revision: recipe.revision,
    title: recipe.title,
    description: recipe.description,
    language: recipe.language,
    status: recipe.status,
    needsReview: recipe.needsReview,
    yield:
      recipe.yieldAmount !== null
        ? {
            amount: recipe.yieldAmount,
            unit: (recipe.yieldUnit ?? 'servings') as 'servings',
            ...(recipe.yieldLabel ? { label: recipe.yieldLabel } : {}),
            scalable: recipe.yieldScalable,
          }
        : null,
    scalingNote: recipe.scalingNote,
    difficulty: recipe.difficulty as Doc['difficulty'],
    times: (recipe.times as Doc['times']) ?? null,
    totalTimeMinutes: recipe.totalTimeMinutes,
    categories: cats,
    tags: recipe.tags,
    tools: (recipe.tools as Doc['tools']) ?? [],
    source:
      recipe.sourceType || recipe.sourceName || recipe.sourceUrl || recipe.sourceAuthor
        ? {
            type: opt(recipe.sourceType) as never,
            name: opt(recipe.sourceName),
            url: opt(recipe.sourceUrl),
            author: opt(recipe.sourceAuthor),
            note: opt(recipe.sourceNote),
          }
        : null,
    authorName: recipe.authorName,
    origin: recipe.origin,
    storage:
      recipe.storageInstructions || recipe.shelfLifeText || recipe.shelfLifeDays !== null
        ? {
            instructions: opt(recipe.storageInstructions),
            shelfLifeText: opt(recipe.shelfLifeText),
            shelfLifeDays: opt(recipe.shelfLifeDays),
          }
        : null,
    nutrition: (recipe.nutrition as Doc['nutrition']) ?? null,
    images: byPos(media.filter((m) => m.role !== 'step')).map((m) => ({
      mediaId: m.mediaId,
      role: m.role as 'cover' | 'gallery',
      ...(m.caption ? { caption: m.caption } : {}),
      ...(m.altText ? { alt: m.altText } : {}),
    })),
    variants: byPos(variants).map((v) => ({
      id: v.id,
      kind: v.kind as never,
      ...(v.equipmentKey ? { equipmentKey: v.equipmentKey as never } : {}),
      ...(v.label ? { label: v.label } : {}),
      ...(v.description ? { description: v.description } : {}),
      isBase: v.isBase,
      ...(v.provenance ? { provenance: v.provenance } : {}),
    })),
    ingredientGroups: byPos(groups).map((g) => ({
      id: g.id,
      ...(g.title ? { title: g.title } : {}),
      ...(g.note ? { note: g.note } : {}),
      ingredients: byPos(ingredients.filter((i) => i.groupId === g.id)).map((i) => ({
        id: i.id,
        name: i.name,
        ...(i.preparation ? { preparation: i.preparation } : {}),
        ...(i.note ? { note: i.note } : {}),
        quantity: { ...quantityFrom(i), scaling: i.scaling as 'linear' },
        optional: i.optional,
        ...(i.alternativeOfId ? { alternativeOf: i.alternativeOfId } : {}),
        ...(i.variantId ? { variantId: i.variantId } : {}),
        ...(i.shoppingCategory ? { shoppingCategory: i.shoppingCategory } : {}),
        ...(i.provenance ? { provenance: i.provenance } : {}),
      })),
    })),
    phases: orderedPhases.map((p) => {
      const phaseAlerts = alertsFor((a) => a.phaseId === p.id)
      return {
        id: p.id,
        ...(p.kind ? { kind: p.kind as never } : {}),
        title: p.title,
        ...(p.description ? { description: p.description } : {}),
        steps: orderedSteps.filter((s) => s.phaseId === p.id).map(stepOut),
        ...(phaseAlerts.length ? { alerts: phaseAlerts } : {}),
        ...(p.provenance ? { provenance: p.provenance } : {}),
      }
    }),
    steps: orderedPhases.length ? [] : orderedSteps.filter((s) => !s.phaseId).map(stepOut),
    alerts: alertsFor((a) => !a.phaseId && !a.stepId),
    provenance: recipe.provenance ?? null,
    duplicatedFromRecipeId: recipe.duplicatedFromRecipeId,
    createdAt: recipe.createdAt.toISOString(),
    updatedAt: recipe.updatedAt.toISOString(),
  }
}

/** Ids of all child rows of a recipe, used to keep stable ids on update. */
export async function existingChildIds(db: DbOrTx, recipeId: string): Promise<Set<string>> {
  const tables = [
    recipeIngredientGroups,
    recipeIngredients,
    recipeVariants,
    recipePhases,
    recipeSteps,
    recipeAlerts,
  ] as const
  const results = await Promise.all(
    tables.map((t) => db.select({ id: t.id }).from(t).where(eq(t.recipeId, recipeId))),
  )
  return new Set(results.flat().map((r) => r.id))
}

export async function loadCategoryNames(db: DbOrTx, ids: string[]) {
  if (!ids.length) return []
  return db
    .select({ id: categories.id, name: categories.name, ownerId: categories.ownerId })
    .from(categories)
    .where(inArray(categories.id, ids))
}
