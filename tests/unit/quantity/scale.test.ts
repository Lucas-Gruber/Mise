import { describe, expect, it } from 'vitest'
import {
  effectiveScaling,
  roundLinear,
  scaleQuantity,
  scalingFactor,
  snapDiscrete,
} from '../../../shared/quantity'
import type { Quantity } from '../../../shared/schemas/quantity'

const exact = (value: number, unit: Quantity['unit'], extra: Partial<Quantity> = {}): Quantity =>
  ({ kind: 'exact', value, unit, ...extra }) as Quantity

describe('scalingFactor', () => {
  it('divides target by base yield', () => {
    expect(scalingFactor(8, 4)).toBe(2)
    expect(scalingFactor(2, 4)).toBe(0.5)
  })

  it('falls back to 1 without a usable base yield', () => {
    expect(scalingFactor(4, null)).toBe(1)
    expect(scalingFactor(4, undefined)).toBe(1)
    expect(scalingFactor(4, 0)).toBe(1)
    expect(scalingFactor(null, 4)).toBe(1)
    expect(scalingFactor(-2, 4)).toBe(1)
    expect(scalingFactor(Number.NaN, 4)).toBe(1)
  })
})

describe('effectiveScaling', () => {
  it('uses the explicit mode, else the unit default, else discrete', () => {
    expect(effectiveScaling({ unit: 'g', scaling: 'fixed' })).toBe('fixed')
    expect(effectiveScaling({ unit: 'g' })).toBe('linear')
    expect(effectiveScaling({ unit: 'clove' })).toBe('discrete')
    expect(effectiveScaling({ unit: null })).toBe('discrete')
  })
})

describe('roundLinear', () => {
  it('applies the g/ml step rules', () => {
    expect(roundLinear(7.3, 'g')).toBe(7.5)
    expect(roundLinear(7.2, 'g')).toBe(7)
    expect(roundLinear(0.37, 'g')).toBe(0.37)
    expect(roundLinear(42.4, 'g')).toBe(42)
    expect(roundLinear(333.3, 'g')).toBe(335)
    expect(roundLinear(1234, 'ml')).toBe(1230)
  })

  it('uses decimal precision for other units', () => {
    expect(roundLinear(1.2345, 'kg')).toBe(1.23)
    expect(roundLinear(12.345, 'cl')).toBe(12.3)
    expect(roundLinear(123.4, 'oz')).toBe(123)
  })
})

describe('snapDiscrete', () => {
  it('snaps to halves below 3 and whole numbers above', () => {
    expect(snapDiscrete(1.5)).toEqual({ value: 1.5, approximate: false })
    expect(snapDiscrete(1.4)).toEqual({ value: 1.5, approximate: false })
    expect(snapDiscrete(2.2)).toEqual({ value: 2, approximate: false })
    expect(snapDiscrete(3.4)).toEqual({ value: 3, approximate: true })
    expect(snapDiscrete(4.4)).toEqual({ value: 4, approximate: false })
    expect(snapDiscrete(6)).toEqual({ value: 6, approximate: false })
  })

  it('never snaps a positive amount to zero and flags large deviations', () => {
    expect(snapDiscrete(0.2)).toEqual({ value: 0.5, approximate: true })
    expect(snapDiscrete(1.25)).toEqual({ value: 1.5, approximate: true })
  })
})

describe('scaleQuantity', () => {
  it('scales linear units and rounds sensibly', () => {
    expect(scaleQuantity(exact(250, 'g'), 2)).toEqual({
      kind: 'exact',
      value: 500,
      unit: 'g',
      approximate: false,
    })
    expect(scaleQuantity(exact(125, 'g'), 1 / 3).value).toBe(42)
    expect(scaleQuantity(exact(100, 'ml'), 1.5).value).toBe(150)
    expect(scaleQuantity(exact(0.5, 'tsp'), 3).value).toBe(1.5)
  })

  it('snaps discrete units (counts, bare counts)', () => {
    expect(scaleQuantity(exact(3, null), 0.5)).toMatchObject({ value: 1.5, approximate: false })
    expect(scaleQuantity(exact(2, 'clove'), 1.5)).toMatchObject({ value: 3, approximate: false })
    expect(scaleQuantity(exact(1, null), 0.25)).toMatchObject({ value: 0.5, approximate: true })
    expect(scaleQuantity(exact(3, 'piece'), 1.25)).toMatchObject({ value: 4, approximate: false })
  })

  it('honors an explicit scaling mode over the unit default', () => {
    expect(scaleQuantity(exact(1, 'g', { scaling: 'fixed' }), 4).value).toBe(1)
    expect(scaleQuantity(exact(2, 'piece', { scaling: 'linear' }), 1.3).value).toBe(2.6)
    expect(scaleQuantity(exact(10, 'g', { scaling: 'discrete' }), 1.33).value).toBe(13)
  })

  it('scales ranges bound by bound', () => {
    const range: Quantity = { kind: 'range', min: 100, max: 150, unit: 'g' }
    expect(scaleQuantity(range, 2)).toEqual({
      kind: 'range',
      min: 200,
      max: 300,
      unit: 'g',
      approximate: false,
    })
    const eggs: Quantity = { kind: 'range', min: 1, max: 2, unit: null }
    expect(scaleQuantity(eggs, 0.25)).toMatchObject({ min: 0.5, max: 0.5, approximate: true })
  })

  it('never scales non-numeric kinds', () => {
    for (const kind of ['to_taste', 'as_needed', 'unspecified'] as const) {
      const q: Quantity = { kind, unit: null, text: 'Salz' }
      expect(scaleQuantity(q, 3)).toEqual({ kind, unit: null, approximate: false, text: 'Salz' })
    }
  })

  it('keeps the display text only when it is still accurate', () => {
    const q = exact(250, 'g', { text: 'gut 250 g' })
    expect(scaleQuantity(q, 1)).toMatchObject({ value: 250, text: 'gut 250 g' })
    expect(scaleQuantity(q, 2).text).toBeUndefined()
    expect(scaleQuantity(exact(1, 'g', { scaling: 'fixed', text: '1 g' }), 2).text).toBe('1 g')
  })

  it('returns the original value unrounded at factor 1', () => {
    expect(scaleQuantity(exact(7.3, 'g'), 1).value).toBe(7.3)
  })

  it('keeps free units', () => {
    const q: Quantity = { kind: 'exact', value: 1, unit: null, unitText: 'Becher' }
    expect(scaleQuantity(q, 2)).toMatchObject({ value: 2, unitText: 'Becher' })
  })

  it('rejects invalid factors', () => {
    expect(() => scaleQuantity(exact(1, 'g'), 0)).toThrow(RangeError)
    expect(() => scaleQuantity(exact(1, 'g'), Number.POSITIVE_INFINITY)).toThrow(RangeError)
  })
})
