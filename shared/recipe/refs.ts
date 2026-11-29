import type { Quantity } from '../schemas/quantity'
import {
  effectiveScaling,
  roundLinear,
  scaleQuantity,
  snapDiscrete,
  type ScalableQuantity,
  type ScaledQuantity,
} from '../quantity/scale'
import { convert } from '../units/convert'

/**
 * Step ↔ ingredient references with partial amounts (ARCHITECTURE.md, "Skalierung und
 * Einkaufsliste": full, fraction × amount, own amount (scaled), remaining).
 *
 * The functions accept structural "doc-ish" shapes so that both the parsed input document and the
 * server's output document (and editor drafts) can be used.
 */

export type AmountLike =
  | { mode: 'full' }
  | { mode: 'fraction'; fraction: number }
  | { mode: 'quantity'; quantity: Quantity }
  | { mode: 'remaining' }

export type StepIngredientRefLike = {
  ingredientId: string
  amount?: AmountLike
}

export type StepLike = {
  id: string
  variantId?: string | null
  ingredients?: readonly StepIngredientRefLike[]
  overrides?: readonly { variantId: string; omit?: boolean }[]
}

export type IngredientLike = { id: string; quantity: Quantity }

export type RecipeLike = {
  ingredientGroups?: readonly { ingredients: readonly IngredientLike[] }[] | null
  phases?: readonly { steps: readonly StepLike[] }[] | null
  steps?: readonly StepLike[] | null
}

export type FlatStep<S extends StepLike = StepLike> = {
  step: S
  /** Position across all phases, starting at 0. */
  index: number
  /** Index of the containing phase, `null` for top-level steps. */
  phaseIndex: number | null
  /** Path of the step inside the document, e.g. `['phases', 0, 'steps', 2]`. */
  path: (string | number)[]
}

/** All steps in reading order: phase steps when phases exist, top-level steps otherwise (both). */
export function flattenSteps<S extends StepLike>(doc: {
  phases?: readonly { steps: readonly S[] }[] | null
  steps?: readonly S[] | null
}): FlatStep<S>[] {
  const result: FlatStep<S>[] = []
  doc.phases?.forEach((phase, phaseIndex) => {
    phase.steps.forEach((step, i) => {
      result.push({
        step,
        index: result.length,
        phaseIndex,
        path: ['phases', phaseIndex, 'steps', i],
      })
    })
  })
  doc.steps?.forEach((step, i) => {
    result.push({ step, index: result.length, phaseIndex: null, path: ['steps', i] })
  })
  return result
}

/** Map of ingredient id → ingredient over all groups. */
export function indexIngredients<I extends IngredientLike>(doc: {
  ingredientGroups?: readonly { ingredients: readonly I[] }[] | null
}): Map<string, I> {
  const map = new Map<string, I>()
  for (const group of doc.ingredientGroups ?? []) {
    for (const ingredient of group.ingredients) map.set(ingredient.id, ingredient)
  }
  return map
}

/**
 * Whether a step is part of the preparation for `variantId`: steps without variant apply to all
 * variants, variant steps only to their own; an override with `omit` removes a step.
 * With `variantId` null only steps without variant count.
 */
export function isStepInVariant(step: StepLike, variantId: string | null): boolean {
  if (step.variantId && step.variantId !== variantId) return false
  if (variantId && step.overrides?.some((o) => o.variantId === variantId && o.omit)) return false
  return true
}

type Bounds = [number, number]

function boundsOf(q: Quantity): Bounds | null {
  if (q.kind === 'exact') return [q.value, q.value]
  if (q.kind === 'range') return [q.min, q.max]
  return null
}

/**
 * Bounds of `q` expressed in the unit of `target`; null when not comparable
 * (non-numeric, different free units, or incompatible dimensions).
 */
export function boundsInUnitOf(q: Quantity, target: Quantity): Bounds | null {
  const b = boundsOf(q)
  if (!b || !boundsOf(target)) return null
  if (q.unit === target.unit) {
    if (q.unit === null && (q.unitText ?? '') !== (target.unitText ?? '')) return null
    return b
  }
  if (q.unit === null || target.unit === null) return null
  const lo = convert(b[0], q.unit, target.unit)
  const hi = convert(b[1], q.unit, target.unit)
  return lo === null || hi === null ? null : [lo, hi]
}

/** Amount used by a reference in the unit of the ingredient; 'all' for remaining. */
function usedBounds(amount: AmountLike, ingredient: Quantity): Bounds | 'all' | null {
  const total = boundsOf(ingredient)
  switch (amount.mode) {
    case 'full':
      return total
    case 'fraction':
      return total ? [total[0] * amount.fraction, total[1] * amount.fraction] : null
    case 'quantity':
      return boundsInUnitOf(amount.quantity, ingredient)
    case 'remaining':
      return 'all'
  }
}

/** Removes binary float noise (0.1 + 0.2 → 0.3). */
const clean = (value: number) => Number(value.toPrecision(12))

function withBounds(base: Quantity, lo: number, hi: number): ScalableQuantity {
  const min = clean(Math.max(0, Math.min(lo, hi)))
  const max = clean(Math.max(0, lo, hi))
  const shared = { unit: base.unit, unitText: base.unitText, scaling: base.scaling }
  return min === max
    ? { kind: 'exact', value: min, ...shared }
    : { kind: 'range', min, max, ...shared }
}

/**
 * Scales a derived (fraction / remaining) amount. Unlike `scaleQuantity`, the result is always
 * rounded, because derived values carry fractions such as 33.333 g even at factor 1.
 */
function scaleDerived(q: ScalableQuantity, factor: number): ScaledQuantity {
  const scaled = scaleQuantity(q, factor)
  const mode = effectiveScaling({ unit: q.unit ?? null, scaling: q.scaling })
  if (factor !== 1 && mode !== 'fixed') return scaled
  const round = (value: number) => {
    if (mode !== 'discrete') return roundLinear(value, scaled.unit)
    const snapped = snapDiscrete(value)
    if (snapped.approximate) scaled.approximate = true
    return snapped.value
  }
  if (scaled.value !== undefined) scaled.value = round(scaled.value)
  if (scaled.min !== undefined) scaled.min = round(scaled.min)
  if (scaled.max !== undefined) scaled.max = round(scaled.max)
  return scaled
}

export type ResolveAmountOptions = {
  /**
   * Variant whose preparation is shown. Defaults to the step's own variant; earlier steps of
   * other variants (or omitted in this variant) do not count for `remaining`.
   */
  variantId?: string | null
}

/**
 * Resolves the amount of an ingredient a step uses, scaled by `factor`:
 * - `full`: the whole ingredient amount,
 * - `fraction`: share × ingredient amount,
 * - `quantity`: the step's own amount (scaled with the same factor),
 * - `remaining`: ingredient amount minus what earlier steps (and earlier references within the
 *   same step) explicitly used; never negative. Amounts in other compatible units are converted,
 *   incomparable ones are ignored.
 *
 * Non-numeric ingredient amounts (to taste, as needed, unspecified) are returned unchanged for
 * full / fraction / remaining. Returns null when the step or the ingredient does not exist.
 *
 * @param step step index (reading order across phases, see `flattenSteps`) or step id
 * @param ref the reference object from `step.ingredients` (or an equivalent object)
 */
export function resolveStepIngredientAmount(
  doc: RecipeLike,
  step: number | string,
  ref: StepIngredientRefLike,
  factor = 1,
  options: ResolveAmountOptions = {},
): ScaledQuantity | null {
  const steps = flattenSteps(doc)
  const current =
    typeof step === 'number' ? steps[step] : steps.find((entry) => entry.step.id === step)
  const ingredient = indexIngredients(doc).get(ref.ingredientId)
  if (!current || !ingredient) return null

  const quantity = ingredient.quantity
  const amount: AmountLike = ref.amount ?? { mode: 'full' }

  if (amount.mode === 'quantity') return scaleQuantity(amount.quantity, factor)

  const total = boundsOf(quantity)
  if (!total || amount.mode === 'full') return scaleQuantity(quantity, factor)

  if (amount.mode === 'fraction') {
    return scaleDerived(
      withBounds(quantity, total[0] * amount.fraction, total[1] * amount.fraction),
      factor,
    )
  }

  // remaining
  const variantId =
    options.variantId !== undefined ? options.variantId : (current.step.variantId ?? null)
  const earlier: StepIngredientRefLike[] = []
  for (const entry of steps.slice(0, current.index)) {
    if (!isStepInVariant(entry.step, variantId)) continue
    earlier.push(...(entry.step.ingredients ?? []))
  }
  const ownRefs = current.step.ingredients ?? []
  const ownIndex = ownRefs.indexOf(ref)
  earlier.push(...(ownIndex >= 0 ? ownRefs.slice(0, ownIndex) : []))

  let usedLo = 0
  let usedHi = 0
  for (const other of earlier) {
    if (other.ingredientId !== ref.ingredientId) continue
    const used = usedBounds(other.amount ?? { mode: 'full' }, quantity)
    if (used === 'all') {
      usedLo = total[0]
      usedHi = total[1]
    } else if (used) {
      usedLo += used[0]
      usedHi += used[1]
    }
  }
  return scaleDerived(withBounds(quantity, total[0] - usedLo, total[1] - usedHi), factor)
}
