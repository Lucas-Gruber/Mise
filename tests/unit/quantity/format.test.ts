import { describe, expect, it } from 'vitest'
import { formatNumber, formatQuantity, scaleQuantity, toFraction } from '../../../shared/quantity'
import type { ScaledQuantity } from '../../../shared/quantity'

const q = (partial: Partial<ScaledQuantity>): ScaledQuantity => ({
  kind: 'exact',
  unit: null,
  approximate: false,
  ...partial,
})

describe('fractions', () => {
  it('snaps to common fractions', () => {
    expect(toFraction(0.5)).toBe('½')
    expect(toFraction(0.25)).toBe('¼')
    expect(toFraction(0.75)).toBe('¾')
    expect(toFraction(0.125)).toBe('⅛')
    expect(toFraction(1 / 3)).toBe('⅓')
    expect(toFraction(0.66)).toBe('⅔')
  })

  it('builds mixed numbers and whole numbers', () => {
    expect(toFraction(1.5)).toBe('1½')
    expect(toFraction(2.25)).toBe('2¼')
    expect(toFraction(2)).toBe('2')
    expect(toFraction(1.98)).toBe('2')
  })

  it('only snaps within 5 % tolerance', () => {
    expect(toFraction(0.4)).toBeNull()
    expect(toFraction(0.33)).toBe('⅓')
    expect(toFraction(0.6)).toBeNull()
    expect(toFraction(0)).toBeNull()
  })
})

describe('formatNumber', () => {
  it('uses fractions when enabled', () => {
    expect(formatNumber(0.5, { locale: 'de', fractions: true })).toBe('½')
    expect(formatNumber(1.5, { locale: 'en', fractions: true })).toBe('1½')
  })

  it('falls back to localized decimals', () => {
    expect(formatNumber(1.5, { locale: 'de', fractions: false })).toBe('1,5')
    expect(formatNumber(1.5, { locale: 'en', fractions: false })).toBe('1.5')
    expect(formatNumber(0.4, { locale: 'de', fractions: true })).toBe('0,4')
    expect(formatNumber(1.23456, { locale: 'de', fractions: false })).toBe('1,23')
    expect(formatNumber(250, { locale: 'de', fractions: false })).toBe('250')
  })
})

describe('formatQuantity', () => {
  it('formats metric amounts with abbreviations', () => {
    expect(formatQuantity(q({ value: 250, unit: 'g' }), { locale: 'de' })).toEqual({
      amount: '250',
      unit: 'g',
    })
    expect(formatQuantity(q({ value: 1.5, unit: 'kg' }), { locale: 'de' })).toEqual({
      amount: '1,5',
      unit: 'kg',
    })
    expect(formatQuantity(q({ value: 1.5, unit: 'kg' }), { locale: 'en' }).amount).toBe('1.5')
  })

  it('formats spoons as fractions with localized abbreviations', () => {
    expect(formatQuantity(q({ value: 0.5, unit: 'tsp' }), { locale: 'de' })).toEqual({
      amount: '½',
      unit: 'TL',
    })
    expect(formatQuantity(q({ value: 1.5, unit: 'tbsp' }), { locale: 'en' })).toEqual({
      amount: '1½',
      unit: 'tbsp',
    })
  })

  it('formats ranges with an en dash', () => {
    const range = q({ kind: 'range', min: 100, max: 150, unit: 'g' })
    expect(formatQuantity(range, { locale: 'de' })).toEqual({ amount: '100–150', unit: 'g' })
    const collapsed = q({ kind: 'range', min: 2, max: 2, unit: 'clove' })
    expect(formatQuantity(collapsed, { locale: 'de' })).toEqual({ amount: '2', unit: 'Zehen' })
  })

  it('formats non-numeric kinds', () => {
    expect(formatQuantity(q({ kind: 'to_taste' }), { locale: 'de' })).toEqual({
      amount: 'nach Geschmack',
      unit: '',
    })
    expect(formatQuantity(q({ kind: 'to_taste' }), { locale: 'en' })).toEqual({
      amount: 'to taste',
      unit: '',
    })
    expect(formatQuantity(q({ kind: 'as_needed' }), { locale: 'de' }).amount).toBe('nach Bedarf')
    expect(formatQuantity(q({ kind: 'unspecified' }), { locale: 'en' })).toEqual({
      amount: '',
      unit: '',
    })
  })

  it('pluralizes count labels', () => {
    expect(formatQuantity(q({ value: 2, unit: 'piece' }), { locale: 'de' })).toEqual({
      amount: '2',
      unit: 'Stück',
    })
    expect(formatQuantity(q({ value: 1, unit: 'clove' }), { locale: 'de' }).unit).toBe('Zehe')
    expect(formatQuantity(q({ value: 2, unit: 'clove' }), { locale: 'de' }).unit).toBe('Zehen')
    expect(formatQuantity(q({ value: 2, unit: 'clove' }), { locale: 'en' }).unit).toBe('cloves')
    expect(formatQuantity(q({ value: 0.5, unit: 'cup' }), { locale: 'en' })).toEqual({
      amount: '½',
      unit: 'cup',
    })
    expect(formatQuantity(q({ value: 1.5, unit: 'cup' }), { locale: 'en' }).unit).toBe('cups')
    const range = q({ kind: 'range', min: 1, max: 2, unit: 'pinch' })
    expect(formatQuantity(range, { locale: 'de' })).toEqual({ amount: '1–2', unit: 'Prisen' })
  })

  it('shows bare counts and free units', () => {
    expect(formatQuantity(q({ value: 2 }), { locale: 'de' })).toEqual({ amount: '2', unit: '' })
    expect(formatQuantity(q({ value: 1, unitText: 'Becher' }), { locale: 'de' })).toEqual({
      amount: '1',
      unit: 'Becher',
    })
  })

  it('prefixes approximate amounts', () => {
    expect(formatQuantity(q({ value: 0.5, approximate: true }), { locale: 'de' }).amount).toBe(
      'ca. ½',
    )
    expect(formatQuantity(q({ value: 3, approximate: true }), { locale: 'en' }).amount).toBe(
      'approx. 3',
    )
  })

  it('converts mass and volume for display when the unit system differs', () => {
    expect(
      formatQuantity(q({ value: 250, unit: 'g' }), { locale: 'en', unitSystem: 'imperial' }),
    ).toEqual({ amount: '8¾', unit: 'oz' })
    expect(
      formatQuantity(q({ value: 1, unit: 'cup' }), { locale: 'de', unitSystem: 'metric' }),
    ).toEqual({ amount: '240', unit: 'ml' })
    expect(
      formatQuantity(q({ value: 2, unit: 'lb' }), { locale: 'de', unitSystem: 'metric' }),
    ).toEqual({ amount: '905', unit: 'g' })
    const range = q({ kind: 'range', min: 750, max: 1500, unit: 'g' })
    expect(formatQuantity(range, { locale: 'en', unitSystem: 'imperial' })).toEqual({
      amount: '1⅔–3⅓',
      unit: 'lb',
    })
  })

  it('never converts neutral, count or length units, or units already in the system', () => {
    const options = { locale: 'en', unitSystem: 'imperial' } as const
    expect(formatQuantity(q({ value: 0.5, unit: 'tsp' }), options)).toEqual({
      amount: '½',
      unit: 'tsp',
    })
    expect(formatQuantity(q({ value: 2, unit: 'clove' }), options).unit).toBe('cloves')
    expect(formatQuantity(q({ value: 5, unit: 'cm' }), options).unit).toBe('cm')
    expect(formatQuantity(q({ value: 4, unit: 'oz' }), options)).toEqual({
      amount: '4',
      unit: 'oz',
    })
  })

  it('works end to end with scaling', () => {
    const scaled = scaleQuantity({ kind: 'exact', value: 1, unit: null }, 0.25)
    expect(formatQuantity(scaled, { locale: 'de' }).amount).toBe('ca. ½')
  })
})
