import type { Quantity, QuantityKind } from '../schemas/quantity'
import { getUnit } from '../units/catalog'
import type { UnitCode } from '../units/catalog'
import { bestUnit, fromBase, isConvertibleDimension, toBase } from '../units/convert'

/** Minimal quantity shape for merging; both `Quantity` and `ScaledQuantity` fit. */
export type MergeableQuantity = {
  kind: QuantityKind
  value?: number
  min?: number
  max?: number
  unit: UnitCode | null
  unitText?: string
}

export type MergeGroup =
  'mass' | 'volume' | 'length' | `count:${UnitCode | 'piece'}` | `free:${string}`

/**
 * Normalizes an ingredient name into a merge key: lowercase, diacritics stripped (NFKD),
 * "ß" → "ss", whitespace collapsed.
 */
export function normalizeNameKey(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/\s+/g, ' ')
    .trim()
}

const isNumeric = (q: MergeableQuantity) => q.kind === 'exact' || q.kind === 'range'

/**
 * Shopping-list merge group of a quantity. Entries are merged by `(name_key, merge_group)`:
 * mass/volume/length via the base unit, counts only within the same unit (a bare count is
 * treated as "piece"), everything else (to taste, free units) without arithmetic.
 */
export function mergeGroup(q: MergeableQuantity): MergeGroup {
  if (!isNumeric(q) || (!q.unit && q.unitText)) {
    const label = q.unitText ? normalizeNameKey(q.unitText) : (q.unit ?? 'none')
    return `free:${label}`
  }
  if (!q.unit) return 'count:piece'
  const { dimension } = getUnit(q.unit)
  if (isConvertibleDimension(dimension)) return dimension
  return `count:${q.unit}`
}

function bounds(q: MergeableQuantity): [number, number] | null {
  if (q.kind === 'exact' && q.value !== undefined) return [q.value, q.value]
  if (q.kind === 'range' && q.min !== undefined && q.max !== undefined) return [q.min, q.max]
  return null
}

/** Removes binary float noise (0.1 + 0.2 → 0.3). */
function clean(value: number): number {
  return Number(value.toPrecision(12))
}

function build(lo: number, hi: number, unit: UnitCode | null): Quantity {
  const min = clean(lo)
  const max = clean(hi)
  return min === max ? { kind: 'exact', value: min, unit } : { kind: 'range', min, max, unit }
}

/**
 * Adds two quantities of the same merge group. Ranges add their bounds (exact + range works).
 * Returns null when they cannot be merged numerically (different groups, to taste, free units).
 */
export function addQuantities(a: MergeableQuantity, b: MergeableQuantity): Quantity | null {
  const group = mergeGroup(a)
  if (group !== mergeGroup(b) || group.startsWith('free:')) return null
  const ba = bounds(a)
  const bb = bounds(b)
  if (!ba || !bb) return null

  if (a.unit === b.unit) return build(ba[0] + bb[0], ba[1] + bb[1], a.unit)

  if (group === 'mass' || group === 'volume' || group === 'length') {
    // Both units exist here because the group is a convertible dimension.
    const ua = a.unit!
    const ub = b.unit!
    const lo = toBase(ba[0], ua)! + toBase(bb[0], ub)!
    const hi = toBase(ba[1], ua)! + toBase(bb[1], ub)!
    const systemA = getUnit(ua).system
    const systemB = getUnit(ub).system
    const system =
      systemA === 'imperial' && systemB !== 'metric'
        ? 'imperial'
        : systemB === 'imperial' && systemA !== 'metric'
          ? 'imperial'
          : 'metric'
    const target = bestUnit(hi, group, system).unit
    return build(fromBase(lo, target)!, fromBase(hi, target)!, target)
  }

  // Bare counts and "piece" share the group count:piece.
  return build(ba[0] + bb[0], ba[1] + bb[1], a.unit ?? b.unit)
}
