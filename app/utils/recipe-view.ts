import { formatQuantity, scaleQuantity, scalingFactor, type ScaledQuantity } from '#shared/quantity'
import { isStepInVariant, resolveStepIngredientAmount } from '#shared/recipe'
import type { RecipeDocument } from '#shared/schemas/recipe'

/**
 * Pure view model for the recipe detail page and cooking mode: applies the selected variant,
 * step overrides and portion scaling. Times, temperatures and appliance settings are never
 * scaled (they live in step settings, which this module passes through untouched).
 */
type Doc = Pick<
  RecipeDocument,
  'yield' | 'variants' | 'ingredientGroups' | 'phases' | 'steps' | 'alerts'
>
type Step = RecipeDocument['steps'][number]
type Ingredient = RecipeDocument['ingredientGroups'][number]['ingredients'][number]
export type Locale = 'de' | 'en'

export interface FormattedAmount {
  amount: string
  unit: string
  approximate: boolean
}

export interface ViewIngredient {
  id: string
  name: string
  preparation?: string
  note?: string
  optional: boolean
  amount: FormattedAmount
  alternatives: ViewIngredient[]
}

export interface ViewStepIngredient {
  ingredientId: string
  name: string
  amount: FormattedAmount | null
  note?: string
}

export interface ViewStep {
  id: string
  number: number
  title?: string
  body: string
  settings?: Step['settings']
  ingredients: ViewStepIngredient[]
  alerts: Step['alerts']
  images: NonNullable<Step['images']>
}

export interface ViewSection {
  id: string
  title?: string
  description?: string
  alerts: NonNullable<RecipeDocument['phases'][number]['alerts']>
  steps: ViewStep[]
}

export function defaultVariantId(doc: Pick<Doc, 'variants'>): string | null {
  if (!doc.variants.length) return null
  return (doc.variants.find((v) => v.isBase) ?? doc.variants[0]!).id
}

export function scaleFactorFor(doc: Pick<Doc, 'yield'>, servings: number | null): number {
  if (!doc.yield || doc.yield.scalable === false || !servings) return 1
  return scalingFactor(servings, doc.yield.amount)
}

export function formatAmount(q: ScaledQuantity, locale: Locale): FormattedAmount {
  const f = formatQuantity(q, { locale })
  return { amount: f.amount, unit: f.unit, approximate: q.approximate }
}

const inVariant = (variantId: string | undefined, selected: string | null) =>
  !variantId || !selected || variantId === selected

export function viewIngredientGroups(
  doc: Doc,
  factor: number,
  variantId: string | null,
  locale: Locale,
) {
  const toView = (i: Ingredient): ViewIngredient => ({
    id: i.id,
    name: i.name,
    preparation: i.preparation,
    note: i.note,
    optional: i.optional ?? false,
    amount: formatAmount(scaleQuantity(i.quantity, factor), locale),
    alternatives: [],
  })
  return doc.ingredientGroups
    .map((g) => {
      const visible = g.ingredients.filter((i) => inVariant(i.variantId, variantId))
      const primaries = visible.filter((i) => !i.alternativeOf).map(toView)
      for (const alt of visible.filter((i) => i.alternativeOf)) {
        const primary = primaries.find((p) => p.id === alt.alternativeOf)
        if (primary) primary.alternatives.push(toView(alt))
        else primaries.push(toView(alt))
      }
      return { id: g.id, title: g.title, note: g.note, ingredients: primaries }
    })
    .filter((g) => g.ingredients.length)
}

/** Steps grouped by phase (or a single untitled section) for the selected variant. */
export function viewSections(
  doc: Doc,
  factor: number,
  variantId: string | null,
  locale: Locale,
): ViewSection[] {
  const names = new Map(
    doc.ingredientGroups.flatMap((g) => g.ingredients.map((i) => [i.id, i.name] as const)),
  )
  let number = 0

  const viewStep = (step: Step): ViewStep | null => {
    if (!isStepInVariant(step, variantId)) return null
    const override = variantId ? step.overrides.find((o) => o.variantId === variantId) : undefined
    if (override?.omit) return null
    return {
      id: step.id,
      number: ++number,
      title: override?.title ?? step.title,
      body: override?.body ?? step.body,
      settings: override?.settings ?? step.settings,
      ingredients: step.ingredients.map((ref) => {
        const scaled = resolveStepIngredientAmount(doc, step.id, ref, factor, {
          variantId: variantId ?? undefined,
        })
        return {
          ingredientId: ref.ingredientId,
          name: names.get(ref.ingredientId) ?? '',
          amount: scaled ? formatAmount(scaled, locale) : null,
          note: ref.note,
        }
      }),
      alerts: (step.alerts ?? []).filter((a) => inVariant(a.variantId, variantId)),
      images: step.images ?? [],
    }
  }

  if (doc.phases.length) {
    return doc.phases
      .map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        alerts: (p.alerts ?? []).filter((a) => inVariant(a.variantId, variantId)),
        steps: p.steps.map(viewStep).filter((s): s is ViewStep => s !== null),
      }))
      .filter((s) => s.steps.length || s.alerts.length)
  }
  return [
    {
      id: 'steps',
      alerts: [],
      steps: doc.steps.map(viewStep).filter((s): s is ViewStep => s !== null),
    },
  ]
}

export function recipeAlerts(doc: Pick<Doc, 'alerts'>, variantId: string | null) {
  return doc.alerts.filter((a) => inVariant(a.variantId, variantId))
}
