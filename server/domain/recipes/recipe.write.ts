import { createHash } from 'node:crypto'
import { eq, sql } from 'drizzle-orm'
import { uuidv7 } from 'uuidv7'
import { normalizeNameKey } from '#shared/quantity'
import { totalMinutes } from '#shared/recipe'
import type { RecipeDocumentInput } from '#shared/schemas/recipe'
import type { Tx } from '../../db/client'
import {
  recipeAlerts,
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

type Doc = RecipeDocumentInput
type Step = NonNullable<Doc['steps']>[number]
type Quantity = NonNullable<Doc['ingredientGroups']>[number]['ingredients'][number]['quantity']
type Alert = NonNullable<Doc['alerts']>[number]

/**
 * Maps document references (UUIDs or agent-local keys like "flour") to row ids.
 * Ids that already belong to this recipe are kept stable; everything else gets a fresh UUIDv7,
 * so a client can never point at rows of another recipe.
 */
export class IdMapper {
  private readonly map = new Map<string, string>()
  constructor(private readonly keep: ReadonlySet<string>) {}
  id(kind: string, ref: string): string {
    const key = `${kind}:${ref}`
    let value = this.map.get(key)
    if (!value) {
      value = this.keep.has(ref.toLowerCase()) ? ref.toLowerCase() : uuidv7()
      this.map.set(key, value)
    }
    return value
  }
  ref(kind: string, ref: string | undefined | null): string | null {
    return ref ? this.id(kind, ref) : null
  }
}

function quantityColumns(q: Quantity | undefined) {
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

const DEFAULT_SCALING = (q: Quantity): 'linear' | 'discrete' | 'fixed' =>
  q.scaling ?? (q.unit === null || q.unit === undefined ? 'discrete' : 'linear')

export function allSteps(doc: Doc): { step: Step; phaseRef: string | null }[] {
  if (doc.phases?.length) {
    return doc.phases.flatMap((p) => p.steps.map((step) => ({ step, phaseRef: p.id })))
  }
  return (doc.steps ?? []).map((step) => ({ step, phaseRef: null }))
}

/** Derived columns stored alongside the recipe for filtering, search and duplicate checks. */
export function derivedColumns(doc: Doc) {
  const tags = [
    ...new Set((doc.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean)),
  ].slice(0, 50)
  const equipment = new Set<string>()
  for (const v of doc.variants ?? []) if (v.equipmentKey) equipment.add(v.equipmentKey)
  for (const { step } of allSteps(doc)) {
    const key = step.settings?.appliance?.equipmentKey
    if (key) equipment.add(key)
    for (const o of step.overrides ?? []) {
      if (o.settings?.appliance?.equipmentKey) equipment.add(o.settings.appliance.equipmentKey)
    }
  }
  const ingredientNames = (doc.ingredientGroups ?? [])
    .flatMap((g) => g.ingredients.map((i) => i.name))
    .map(normalizeNameKey)
  const fingerprint = createHash('sha256')
    .update(normalizeNameKey(doc.title))
    .update('\u0000')
    .update([...new Set(ingredientNames)].sort().join('|'))
    .digest('hex')
  const searchText = [doc.title, ...ingredientNames, ...tags].map(normalizeNameKey).join(' ')
  return {
    tags,
    equipmentKeys: [...equipment],
    totalTimeMinutes: doc.times ? totalMinutes(doc.times) : null,
    contentFingerprint: fingerprint,
    searchText,
    sourceUrlNormalized: normalizeUrl(doc.source?.url),
  }
}

export function normalizeUrl(url: string | undefined | null): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    u.hash = ''
    for (const p of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|igshid|si$)/i.test(p)) u.searchParams.delete(p)
    }
    return `${u.host.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}${u.search}`.toLowerCase()
  } catch {
    return null
  }
}

/** Recipe columns from the document (everything except ownership and bookkeeping). */
export function recipeColumns(doc: Doc) {
  return {
    title: doc.title,
    description: doc.description ?? null,
    language: doc.language ?? 'de',
    yieldAmount: doc.yield?.amount ?? null,
    yieldUnit: doc.yield?.unit ?? null,
    yieldLabel: doc.yield?.label ?? null,
    yieldScalable: doc.yield?.scalable ?? true,
    scalingNote: doc.scalingNote ?? null,
    difficulty: doc.difficulty ?? null,
    times: doc.times ?? null,
    tools: doc.tools?.length ? doc.tools : null,
    nutrition: doc.nutrition ?? null,
    storageInstructions: doc.storage?.instructions ?? null,
    shelfLifeText: doc.storage?.shelfLifeText ?? null,
    shelfLifeDays: doc.storage?.shelfLifeDays ?? null,
    sourceType: doc.source?.type ?? null,
    sourceName: doc.source?.name ?? null,
    sourceUrl: doc.source?.url ?? null,
    sourceAuthor: doc.source?.author ?? null,
    sourceNote: doc.source?.note ?? null,
    authorName: doc.authorName ?? null,
    origin: doc.origin ?? null,
    ...derivedColumns(doc),
  }
}

/** Replaces all content rows of a recipe inside the given transaction. */
export async function replaceRecipeContent(
  tx: Tx,
  recipeId: string,
  doc: Doc,
  ids: IdMapper,
  mediaIds: {
    recipe: { mediaId: string; role: 'cover' | 'gallery'; caption?: string; alt?: string }[]
  },
) {
  // Children cascade from these parents; delete leaf tables explicitly for clarity.
  for (const table of [
    recipeMedia,
    recipeAlerts,
    recipeStepVariantOverrides,
    recipeStepIngredients,
    recipeSteps,
    recipeIngredients,
    recipeIngredientGroups,
    recipePhases,
    recipeVariants,
  ] as const) {
    await tx.delete(table).where(eq(table.recipeId, recipeId))
  }

  const variants = (doc.variants ?? []).map((v, position) => ({
    id: ids.id('variant', v.id),
    recipeId,
    position,
    kind: v.kind,
    equipmentKey: v.equipmentKey ?? null,
    label: v.label ?? null,
    description: v.description ?? null,
    isBase: v.isBase ?? false,
    provenance: v.provenance ?? null,
  }))
  if (variants.length) await tx.insert(recipeVariants).values(variants)

  const phases = (doc.phases ?? []).map((p, position) => ({
    id: ids.id('phase', p.id),
    recipeId,
    position,
    kind: p.kind ?? null,
    title: p.title,
    description: p.description ?? null,
    provenance: p.provenance ?? null,
  }))
  if (phases.length) await tx.insert(recipePhases).values(phases)

  const groups = (doc.ingredientGroups ?? []).map((g, position) => ({
    id: ids.id('group', g.id),
    recipeId,
    position,
    title: g.title ?? null,
    note: g.note ?? null,
  }))
  if (groups.length) await tx.insert(recipeIngredientGroups).values(groups)

  let ingredientPosition = 0
  const ingredients = (doc.ingredientGroups ?? []).flatMap((g) =>
    g.ingredients.map((i) => ({
      id: ids.id('ingredient', i.id),
      recipeId,
      position: ingredientPosition++,
      groupId: ids.id('group', g.id),
      variantId: ids.ref('variant', i.variantId),
      name: i.name,
      nameKey: normalizeNameKey(i.name),
      preparation: i.preparation ?? null,
      note: i.note ?? null,
      ...quantityColumns(i.quantity),
      scaling: DEFAULT_SCALING(i.quantity),
      optional: i.optional ?? false,
      alternativeOfId: null as string | null,
      shoppingCategory: i.shoppingCategory ?? null,
      provenance: i.provenance ?? null,
      _alt: i.alternativeOf,
    })),
  )
  if (ingredients.length) {
    // Insert primaries first so the self-referencing FK of alternatives resolves.
    await tx.insert(recipeIngredients).values(ingredients.map(({ _alt: _, ...row }) => row))
    for (const ing of ingredients) {
      if (ing._alt) {
        await tx
          .update(recipeIngredients)
          .set({ alternativeOfId: ids.id('ingredient', ing._alt) })
          .where(eq(recipeIngredients.id, ing.id))
      }
    }
  }

  const steps = allSteps(doc)
  const stepRows = steps.map(({ step, phaseRef }, position) => ({
    id: ids.id('step', step.id),
    recipeId,
    position,
    phaseId: phaseRef ? ids.id('phase', phaseRef) : null,
    variantId: ids.ref('variant', step.variantId),
    title: step.title ?? null,
    body: step.body,
    settings: step.settings ?? null,
    provenance: step.provenance ?? null,
  }))
  if (stepRows.length) await tx.insert(recipeSteps).values(stepRows)

  const refRows = steps.flatMap(({ step }) =>
    (step.ingredients ?? []).map((r, position) => ({
      id: uuidv7(),
      recipeId,
      stepId: ids.id('step', step.id),
      ingredientId: ids.id('ingredient', r.ingredientId),
      position,
      amountMode: r.amount.mode,
      fraction: r.amount.mode === 'fraction' ? r.amount.fraction : null,
      ...(r.amount.mode === 'quantity'
        ? quantityColumns(r.amount.quantity)
        : {
            qKind: null,
            qValue: null,
            qMin: null,
            qMax: null,
            unit: null,
            unitText: null,
            displayText: null,
          }),
      note: r.note ?? null,
    })),
  )
  if (refRows.length) await tx.insert(recipeStepIngredients).values(refRows)

  const overrideRows = steps.flatMap(({ step }) =>
    (step.overrides ?? []).map((o) => ({
      recipeId,
      stepId: ids.id('step', step.id),
      variantId: ids.id('variant', o.variantId),
      title: o.title ?? null,
      body: o.body ?? null,
      settings: o.settings ?? null,
      omit: o.omit ?? false,
    })),
  )
  if (overrideRows.length) await tx.insert(recipeStepVariantOverrides).values(overrideRows)

  let alertPosition = 0
  const alertRow = (a: Alert, level: { phaseId?: string; stepId?: string }) => ({
    id: a.id ? ids.id('alert', a.id) : uuidv7(),
    recipeId,
    phaseId: level.phaseId ?? null,
    stepId: level.stepId ?? null,
    variantId: ids.ref('variant', a.variantId),
    position: alertPosition++,
    kind: a.kind,
    title: a.title ?? null,
    body: a.body,
  })
  const alertRows = [
    ...(doc.alerts ?? []).map((a) => alertRow(a, {})),
    ...(doc.phases ?? []).flatMap((p) =>
      (p.alerts ?? []).map((a) => alertRow(a, { phaseId: ids.id('phase', p.id) })),
    ),
    ...steps.flatMap(({ step }) =>
      (step.alerts ?? []).map((a) => alertRow(a, { stepId: ids.id('step', step.id) })),
    ),
  ]
  if (alertRows.length) await tx.insert(recipeAlerts).values(alertRows)

  let mediaPosition = 0
  const mediaRows = [
    ...mediaIds.recipe.map((m) => ({
      id: uuidv7(),
      recipeId,
      mediaId: m.mediaId,
      stepId: null,
      role: m.role,
      position: mediaPosition++,
      caption: m.caption ?? null,
      altText: m.alt ?? null,
    })),
    ...steps.flatMap(({ step }) =>
      (step.images ?? [])
        .filter((img) => img.mediaId)
        .map((img) => ({
          id: uuidv7(),
          recipeId,
          mediaId: img.mediaId!,
          stepId: ids.id('step', step.id),
          role: 'step',
          position: mediaPosition++,
          caption: img.caption ?? null,
          altText: img.alt ?? null,
        })),
    ),
  ]
  if (mediaRows.length) await tx.insert(recipeMedia).values(mediaRows)
}

const SEARCH_CONFIG: Record<string, string> = { de: 'german', en: 'english' }

/** Recomputes the weighted full-text vector in the same transaction as the save. */
export async function recomputeRecipeSearch(tx: Tx, recipeId: string, language: string) {
  const cfg = SEARCH_CONFIG[language.slice(0, 2)] ?? 'simple'
  await tx.execute(sql`
    update ${recipes} r set search_vector =
        setweight(to_tsvector('simple', coalesce(r.title, '')), 'A')
     || setweight(to_tsvector(${cfg}::regconfig, coalesce(r.title, '')), 'A')
     || setweight(to_tsvector('simple', array_to_string(r.tags, ' ')), 'B')
     || setweight(to_tsvector(${cfg}::regconfig, coalesce(
          (select string_agg(name, ' ') from ${recipeIngredients} i where i.recipe_id = r.id), '')), 'B')
     || setweight(to_tsvector(${cfg}::regconfig, coalesce(r.description, '')), 'C')
    where r.id = ${recipeId}`)
}
