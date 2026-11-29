import { getUnit } from './catalog'
import type { ConvertibleDimension, UnitCode } from './catalog'

export type DisplayUnitSystem = 'metric' | 'imperial'

/** Converts a value to the base unit of its dimension (g, ml, mm). Null for count/approx units. */
export function toBase(value: number, unit: UnitCode): number | null {
  const factor = getUnit(unit).toBase
  return factor === undefined ? null : value * factor
}

/** Converts a base-unit value (g, ml, mm) into the given unit. Null for count/approx units. */
export function fromBase(baseValue: number, unit: UnitCode): number | null {
  const factor = getUnit(unit).toBase
  return factor === undefined ? null : baseValue / factor
}

/** Converts between two units of the same convertible dimension; otherwise returns null. */
export function convert(value: number, from: UnitCode, to: UnitCode): number | null {
  if (from === to) return value
  const source = getUnit(from)
  const target = getUnit(to)
  if (source.dimension !== target.dimension) return null
  const base = toBase(value, from)
  return base === null ? null : fromBase(base, to)
}

export function isConvertibleDimension(dimension: string): dimension is ConvertibleDimension {
  return dimension === 'mass' || dimension === 'volume' || dimension === 'length'
}

type Threshold = { unit: UnitCode; minBase: number }

// Ordered from the largest unit to the smallest; the first one whose threshold is reached wins.
const BEST_UNITS: Record<DisplayUnitSystem, Record<ConvertibleDimension, Threshold[]>> = {
  metric: {
    mass: [
      { unit: 'kg', minBase: 1000 },
      { unit: 'g', minBase: 1 },
      { unit: 'mg', minBase: 0 },
    ],
    volume: [
      { unit: 'l', minBase: 1000 },
      { unit: 'ml', minBase: 0 },
    ],
    length: [
      { unit: 'cm', minBase: 10 },
      { unit: 'mm', minBase: 0 },
    ],
  },
  imperial: {
    mass: [
      { unit: 'lb', minBase: 453.59237 },
      { unit: 'oz', minBase: 0 },
    ],
    volume: [
      // From ¼ cup upwards cups read best; below that tablespoons, below 1 tbsp teaspoons.
      { unit: 'cup', minBase: 60 },
      { unit: 'tbsp', minBase: 15 },
      { unit: 'tsp', minBase: 0 },
    ],
    length: [{ unit: 'in', minBase: 0 }],
  },
}

/** Picks a human-friendly unit for a base value (g, ml, mm) in the given unit system. */
export function bestUnit(
  baseValue: number,
  dimension: ConvertibleDimension,
  system: DisplayUnitSystem,
): { value: number; unit: UnitCode } {
  const candidates = BEST_UNITS[system][dimension]
  const magnitude = Math.abs(baseValue)
  // Tolerate float noise right below a threshold (e.g. 999.9999999 g).
  const chosen =
    candidates.find((c) => magnitude >= c.minBase * (1 - 1e-9)) ??
    candidates[candidates.length - 1]!
  return { unit: chosen.unit, value: fromBase(baseValue, chosen.unit)! }
}

function roundTo5(value: number): number {
  return Math.round(value / 5) * 5
}

/** °C → °F, rounded to 5° (180 °C → 355 °F). */
export function celsiusToFahrenheit(celsius: number): number {
  return roundTo5((celsius * 9) / 5 + 32)
}

/** °F → °C, rounded to 5° (350 °F → 175 °C). */
export function fahrenheitToCelsius(fahrenheit: number): number {
  return roundTo5(((fahrenheit - 32) * 5) / 9)
}
