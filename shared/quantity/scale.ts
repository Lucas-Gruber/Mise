import type { Quantity, QuantityKind, ScalingMode } from '../schemas/quantity'
import { getUnit } from '../units/catalog'
import type { UnitCode } from '../units/catalog'

/** A quantity after scaling, ready for formatting. */
export type ScaledQuantity = {
  kind: QuantityKind
  value?: number
  min?: number
  max?: number
  unit: UnitCode | null
  unitText?: string
  /** True when discrete snapping deviates by more than 10 % (display "ca."). */
  approximate: boolean
  /** Original display text; only kept when it is still accurate (factor 1 or not scaled). */
  text?: string
}

/** Minimal shape accepted by the scaling functions (a parsed `Quantity` fits). */
export type ScalableQuantity = Pick<Quantity, 'kind' | 'unit' | 'unitText' | 'text' | 'scaling'> & {
  value?: number
  min?: number
  max?: number
}

const APPROXIMATE_THRESHOLD = 0.1

/** Fine-grained metric units that use the step rounding rule from the architecture doc. */
const STEP_ROUNDED_UNITS: ReadonlySet<UnitCode> = new Set<UnitCode>(['mg', 'g', 'ml', 'mm'])

/** Scaling mode of a quantity: explicit value, else the unit's default; bare counts are discrete. */
export function effectiveScaling(q: Pick<Quantity, 'unit' | 'scaling'>): ScalingMode {
  if (q.scaling) return q.scaling
  return q.unit ? getUnit(q.unit).defaultScaling : 'discrete'
}

/** Scaling factor `target / base`; 1 when no usable base yield exists. */
export function scalingFactor(
  targetYield: number | null | undefined,
  baseYield: number | null | undefined,
): number {
  if (
    targetYield === null ||
    targetYield === undefined ||
    baseYield === null ||
    baseYield === undefined ||
    !Number.isFinite(targetYield) ||
    !Number.isFinite(baseYield) ||
    baseYield <= 0 ||
    targetYield <= 0
  ) {
    return 1
  }
  return targetYield / baseYield
}

function roundToStep(value: number, step: number): number {
  return Math.round(value / step) * step
}

function roundDecimals(value: number, decimals: number): number {
  const p = 10 ** decimals
  return Math.round(value * p) / p
}

/**
 * Rounds a linearly scaled amount to a sensible precision.
 * g/ml (and mg/mm): < 10 → 0.5 steps (< 1 → 2 decimals), < 100 → 1, < 1000 → 5, else 10.
 * Other units: < 10 → 2 decimals, < 100 → 1 decimal, else whole numbers.
 */
export function roundLinear(value: number, unit: UnitCode | null): number {
  if (value <= 0) return 0
  if (unit && STEP_ROUNDED_UNITS.has(unit)) {
    if (value < 1) return roundDecimals(value, 2)
    if (value < 10) return roundToStep(value, 0.5)
    if (value < 100) return Math.round(value)
    if (value < 1000) return roundToStep(value, 5)
    return roundToStep(value, 10)
  }
  if (value < 10) return roundDecimals(value, 2)
  if (value < 100) return roundDecimals(value, 1)
  return Math.round(value)
}

/** Snaps a discrete amount: ½ steps below 3, whole numbers from 3 upward (never below ½). */
export function snapDiscrete(value: number): { value: number; approximate: boolean } {
  if (value <= 0) return { value: 0, approximate: false }
  const snapped = value < 3 ? Math.max(0.5, roundToStep(value, 0.5)) : Math.round(value)
  const error = Math.abs(snapped - value) / value
  return { value: snapped, approximate: error > APPROXIMATE_THRESHOLD }
}

function scaleAmount(
  value: number,
  factor: number,
  mode: ScalingMode,
  unit: UnitCode | null,
): { value: number; approximate: boolean } {
  if (mode === 'fixed') return { value, approximate: false }
  const raw = value * factor
  if (mode === 'linear') return { value: roundLinear(raw, unit), approximate: false }
  return snapDiscrete(raw)
}

function baseResult(q: ScalableQuantity): ScaledQuantity {
  const result: ScaledQuantity = { kind: q.kind, unit: q.unit ?? null, approximate: false }
  if (q.unitText !== undefined) result.unitText = q.unitText
  return result
}

/**
 * Scales a quantity by `factor` honoring its scaling mode.
 * Fixed quantities and non-numeric kinds (to taste, as needed, unspecified) never scale.
 */
export function scaleQuantity(q: ScalableQuantity, factor: number): ScaledQuantity {
  if (!Number.isFinite(factor) || factor <= 0) {
    throw new RangeError(`Invalid scaling factor: ${factor}`)
  }
  const result = baseResult(q)
  const mode = effectiveScaling({ unit: q.unit ?? null, scaling: q.scaling })
  const unchanged = factor === 1 || mode === 'fixed'

  if (q.kind === 'exact' && q.value !== undefined) {
    if (unchanged) {
      result.value = q.value
    } else {
      const scaled = scaleAmount(q.value, factor, mode, result.unit)
      result.value = scaled.value
      result.approximate = scaled.approximate
    }
  } else if (q.kind === 'range' && q.min !== undefined && q.max !== undefined) {
    if (unchanged) {
      result.min = q.min
      result.max = q.max
    } else {
      const min = scaleAmount(q.min, factor, mode, result.unit)
      const max = scaleAmount(q.max, factor, mode, result.unit)
      result.min = Math.min(min.value, max.value)
      result.max = Math.max(min.value, max.value)
      result.approximate = min.approximate || max.approximate
    }
  }

  const numeric = q.kind === 'exact' || q.kind === 'range'
  if (q.text !== undefined && (unchanged || !numeric)) result.text = q.text
  return result
}
