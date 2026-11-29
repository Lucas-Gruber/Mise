import { describe, expect, it } from 'vitest'
import {
  addQuantities,
  mergeGroup,
  normalizeNameKey,
  scaleQuantity,
} from '../../../shared/quantity'
import type { Quantity } from '../../../shared/schemas/quantity'

const exact = (value: number, unit: Quantity['unit'], unitText?: string): Quantity =>
  unitText === undefined ? { kind: 'exact', value, unit } : { kind: 'exact', value, unit, unitText }

describe('normalizeNameKey', () => {
  it('lowercases, strips diacritics and collapses whitespace', () => {
    expect(normalizeNameKey('  Crème   Fraîche ')).toBe('creme fraiche')
    expect(normalizeNameKey('Äpfel')).toBe('apfel')
    expect(normalizeNameKey('Weißwein')).toBe('weisswein')
    expect(normalizeNameKey('Jalapeño')).toBe('jalapeno')
  })
})

describe('mergeGroup', () => {
  it('groups convertible units by dimension', () => {
    expect(mergeGroup(exact(1, 'g'))).toBe('mass')
    expect(mergeGroup(exact(1, 'lb'))).toBe('mass')
    expect(mergeGroup(exact(1, 'tbsp'))).toBe('volume')
    expect(mergeGroup(exact(1, 'cm'))).toBe('length')
  })

  it('groups counts by unit; bare counts are pieces', () => {
    expect(mergeGroup(exact(1, 'clove'))).toBe('count:clove')
    expect(mergeGroup(exact(2, null))).toBe('count:piece')
    expect(mergeGroup(exact(2, 'piece'))).toBe('count:piece')
    expect(mergeGroup(exact(1, 'pinch'))).toBe('count:pinch')
  })

  it('puts non-numeric kinds and free units into free groups', () => {
    expect(mergeGroup({ kind: 'to_taste', unit: null })).toBe('free:none')
    expect(mergeGroup({ kind: 'as_needed', unit: 'pinch' })).toBe('free:pinch')
    expect(mergeGroup(exact(1, null, 'Becher'))).toBe('free:becher')
  })
})

describe('addQuantities', () => {
  it('adds the same unit directly', () => {
    expect(addQuantities(exact(200, 'g'), exact(300, 'g'))).toEqual(exact(500, 'g'))
    expect(addQuantities(exact(0.1, 'l'), exact(0.2, 'l'))).toEqual(exact(0.3, 'l'))
  })

  it('merges mass in different units via the base unit', () => {
    expect(addQuantities(exact(500, 'g'), exact(1, 'kg'))).toEqual(exact(1.5, 'kg'))
    expect(addQuantities(exact(200, 'g'), exact(300, 'mg'))).toEqual(exact(200.3, 'g'))
    const imperial = addQuantities(exact(8, 'oz'), exact(1, 'lb'))
    expect(imperial).toMatchObject({ kind: 'exact', unit: 'lb' })
    expect(imperial?.kind === 'exact' && imperial.value).toBeCloseTo(1.5, 6)
  })

  it('merges volumes and spoons', () => {
    expect(addQuantities(exact(1, 'tbsp'), exact(1, 'tsp'))).toEqual(exact(20, 'ml'))
    expect(addQuantities(exact(500, 'ml'), exact(1, 'l'))).toEqual(exact(1.5, 'l'))
  })

  it('never merges mass with volume', () => {
    expect(addQuantities(exact(100, 'g'), exact(100, 'ml'))).toBeNull()
  })

  it('merges counts only with the same unit', () => {
    expect(addQuantities(exact(2, 'clove'), exact(1, 'clove'))).toEqual(exact(3, 'clove'))
    expect(addQuantities(exact(2, null), exact(3, 'piece'))).toEqual(exact(5, 'piece'))
    expect(addQuantities(exact(2, 'clove'), exact(1, 'piece'))).toBeNull()
    expect(addQuantities(exact(1, 'can'), exact(1, 'jar'))).toBeNull()
  })

  it('adds range bounds, also mixed with exact amounts', () => {
    expect(
      addQuantities(
        { kind: 'range', min: 100, max: 150, unit: 'g' },
        { kind: 'range', min: 50, max: 100, unit: 'g' },
      ),
    ).toEqual({ kind: 'range', min: 150, max: 250, unit: 'g' })
    expect(addQuantities(exact(1, 'kg'), { kind: 'range', min: 100, max: 200, unit: 'g' })).toEqual(
      { kind: 'range', min: 1.1, max: 1.2, unit: 'kg' },
    )
  })

  it('returns null for to taste and free units', () => {
    const toTaste: Quantity = { kind: 'to_taste', unit: null }
    expect(addQuantities(toTaste, toTaste)).toBeNull()
    expect(addQuantities(toTaste, exact(1, 'g'))).toBeNull()
    expect(addQuantities(exact(1, null, 'Becher'), exact(1, null, 'Becher'))).toBeNull()
  })

  it('accepts scaled quantities', () => {
    const a = scaleQuantity(exact(250, 'g'), 2)
    const b = scaleQuantity(exact(250, 'g'), 4)
    expect(addQuantities(a, b)).toEqual(exact(1500, 'g'))
  })
})
