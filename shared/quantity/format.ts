import { getUnit } from '../units/catalog'
import type { UnitCode, UnitLocale } from '../units/catalog'
import { bestUnit, isConvertibleDimension, toBase, fromBase } from '../units/convert'
import type { DisplayUnitSystem } from '../units/convert'
import { roundLinear } from './scale'
import type { ScaledQuantity } from './scale'

export type FormatLocale = UnitLocale

export type FormatNumberOptions = {
  locale: FormatLocale | string
  fractions: boolean
}

export type FormatQuantityOptions = {
  locale: FormatLocale
  /** Converts mass/volume amounts for display when the unit belongs to the other system. */
  unitSystem?: DisplayUnitSystem
}

export type FormattedQuantity = { amount: string; unit: string }

const FRACTION_TOLERANCE = 0.05

const FRACTIONS: readonly (readonly [number, string])[] = [
  [1 / 8, '⅛'],
  [1 / 4, '¼'],
  [1 / 3, '⅓'],
  [1 / 2, '½'],
  [2 / 3, '⅔'],
  [3 / 4, '¾'],
]

const numberFormats = new Map<string, Intl.NumberFormat>()

function decimalFormat(locale: string): Intl.NumberFormat {
  let format = numberFormats.get(locale)
  if (!format) {
    format = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
    numberFormats.set(locale, format)
  }
  return format
}

/** Returns a vulgar-fraction representation ("1½") when the value is within 5 %, else null. */
export function toFraction(value: number): string | null {
  if (!(value > 0) || !Number.isFinite(value)) return null
  const whole = Math.floor(value)
  let best: { candidate: number; text: string } | null = null
  const options: { candidate: number; text: string }[] = [
    { candidate: whole, text: String(whole) },
    { candidate: whole + 1, text: String(whole + 1) },
    ...FRACTIONS.map(([fraction, glyph]) => ({
      candidate: whole + fraction,
      text: whole > 0 ? `${whole}${glyph}` : glyph,
    })),
  ]
  for (const option of options) {
    if (option.candidate <= 0) continue
    if (!best || Math.abs(option.candidate - value) < Math.abs(best.candidate - value)) {
      best = option
    }
  }
  if (!best || Math.abs(best.candidate - value) / value > FRACTION_TOLERANCE) return null
  return best.text
}

/**
 * Formats a number for display. With `fractions`, snaps to ⅛ ¼ ⅓ ½ ⅔ ¾ (5 % tolerance,
 * mixed numbers like "1½"); otherwise (or if no fraction fits) a localized decimal with at
 * most two fraction digits.
 */
export function formatNumber(value: number, options: FormatNumberOptions): string {
  if (options.fractions) {
    const fraction = toFraction(value)
    if (fraction !== null) return fraction
  }
  return decimalFormat(options.locale).format(value)
}

const TEXT = {
  de: { to_taste: 'nach Geschmack', as_needed: 'nach Bedarf', approx: 'ca.' },
  en: { to_taste: 'to taste', as_needed: 'as needed', approx: 'approx.' },
} as const

type Amounts = { unit: UnitCode | null; value?: number; min?: number; max?: number }

/** Converts mass/volume amounts into the requested display system when needed. */
function convertForDisplay(q: Amounts, unitSystem: DisplayUnitSystem | undefined): Amounts {
  if (!unitSystem || !q.unit) return q
  const def = getUnit(q.unit)
  if (def.dimension !== 'mass' && def.dimension !== 'volume') return q
  if (def.system === 'neutral' || def.system === unitSystem) return q
  if (!isConvertibleDimension(def.dimension)) return q

  const reference = q.max ?? q.value
  if (reference === undefined) return q
  const target = bestUnit(toBase(reference, q.unit)!, def.dimension, unitSystem).unit
  const map = (v: number | undefined) =>
    v === undefined ? undefined : roundLinear(fromBase(toBase(v, q.unit!)!, target)!, target)
  return { unit: target, value: map(q.value), min: map(q.min), max: map(q.max) }
}

function unitLabel(
  unit: UnitCode | null,
  unitText: string | undefined,
  count: number | undefined,
  locale: FormatLocale,
): string {
  if (!unit) return unitText ?? ''
  const def = getUnit(unit)
  const labels = def.labels[locale]
  if (def.display === 'abbr') return labels.abbr
  return count !== undefined && count > 0 && count <= 1 ? labels.one : labels.other
}

/**
 * Formats a (scaled) quantity into amount and unit strings, e.g. `{ amount: '½', unit: 'TL' }`,
 * `{ amount: '100–150', unit: 'g' }` or `{ amount: 'nach Geschmack', unit: '' }`.
 */
export function formatQuantity(
  q: ScaledQuantity,
  options: FormatQuantityOptions,
): FormattedQuantity {
  const { locale } = options
  const texts = TEXT[locale]

  if (q.kind === 'to_taste') return { amount: texts.to_taste, unit: '' }
  if (q.kind === 'as_needed') return { amount: texts.as_needed, unit: '' }
  if (q.kind === 'unspecified') return { amount: '', unit: '' }

  const shown = convertForDisplay(q, options.unitSystem)
  const fractions = shown.unit ? getUnit(shown.unit).fractions : true
  const fmt = (v: number) => formatNumber(v, { locale, fractions })

  let amount: string
  let count: number | undefined
  if (q.kind === 'range' && shown.min !== undefined && shown.max !== undefined) {
    const min = fmt(shown.min)
    const max = fmt(shown.max)
    amount = min === max ? max : `${min}–${max}`
    count = shown.max
  } else if (shown.value !== undefined) {
    amount = fmt(shown.value)
    count = shown.value
  } else {
    return { amount: '', unit: unitLabel(shown.unit, q.unitText, undefined, locale) }
  }

  if (q.approximate) amount = `${texts.approx} ${amount}`
  return { amount, unit: unitLabel(shown.unit, q.unitText, count, locale) }
}
