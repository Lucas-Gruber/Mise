import { describe, expect, it } from 'vitest'
import {
  UNITS,
  UNIT_CODES,
  bestUnit,
  celsiusToFahrenheit,
  convert,
  fahrenheitToCelsius,
  findUnitByAlias,
  fromBase,
  getUnit,
  isUnitCode,
  toBase,
} from '../../../shared/units'

describe('unit catalog', () => {
  it('contains exactly the documented codes', () => {
    expect([...UNIT_CODES].sort()).toEqual(
      [
        ...['mg', 'g', 'kg', 'oz', 'lb'],
        ...[
          'ml',
          'cl',
          'dl',
          'l',
          'tsp',
          'tbsp',
          'fl_oz',
          'cup',
          'pint',
          'quart',
          'gallon',
          'drop',
        ],
        ...['mm', 'cm', 'in'],
        ...['piece', 'clove', 'slice', 'bunch', 'sprig', 'stalk', 'leaf', 'head'],
        ...['package', 'sachet', 'can', 'jar', 'bottle', 'cube', 'bag', 'cup_de'],
        ...['pinch', 'knife_tip', 'dash', 'handful'],
      ].sort(),
    )
  })

  it('has consistent entries', () => {
    for (const code of UNIT_CODES) {
      const unit = UNITS[code]
      expect(unit.code).toBe(code)
      const convertible = ['mass', 'volume', 'length'].includes(unit.dimension)
      expect(unit.toBase !== undefined).toBe(convertible)
      for (const locale of ['de', 'en'] as const) {
        expect(unit.labels[locale].one).not.toBe('')
        expect(unit.labels[locale].other).not.toBe('')
        expect(unit.labels[locale].abbr).not.toBe('')
      }
      if (unit.dimension === 'count' || unit.dimension === 'approx') {
        expect(unit.system).toBe('neutral')
      }
    }
  })

  it('uses sensible default scaling', () => {
    expect(getUnit('g').defaultScaling).toBe('linear')
    expect(getUnit('tsp').defaultScaling).toBe('linear')
    expect(getUnit('clove').defaultScaling).toBe('discrete')
    expect(getUnit('pinch').defaultScaling).toBe('discrete')
  })

  it('recognizes codes', () => {
    expect(isUnitCode('g')).toBe(true)
    expect(isUnitCode('cup_de')).toBe(true)
    expect(isUnitCode('gram')).toBe(false)
    expect(isUnitCode(42)).toBe(false)
  })

  it('finds units by alias, label and abbreviation', () => {
    expect(findUnitByAlias('EL')).toBe('tbsp')
    expect(findUnitByAlias('TL')).toBe('tsp')
    expect(findUnitByAlias('Gramm')).toBe('g')
    expect(findUnitByAlias('Zehen')).toBe('clove')
    expect(findUnitByAlias('Pck.')).toBe('sachet')
    expect(findUnitByAlias('Packung')).toBe('package')
    expect(findUnitByAlias('Msp.')).toBe('knife_tip')
    expect(findUnitByAlias('Tasse')).toBe('cup_de')
    expect(findUnitByAlias('cups')).toBe('cup')
    expect(findUnitByAlias('fl oz')).toBe('fl_oz')
    expect(findUnitByAlias('Becher')).toBeNull()
  })
})

describe('conversion', () => {
  it('converts to and from base units', () => {
    expect(toBase(1.5, 'kg')).toBe(1500)
    expect(toBase(2, 'tbsp')).toBe(30)
    expect(toBase(3, 'cm')).toBe(30)
    expect(toBase(2, 'clove')).toBeNull()
    expect(fromBase(500, 'l')).toBe(0.5)
    expect(fromBase(5, 'pinch')).toBeNull()
  })

  it('converts within the same dimension only', () => {
    expect(convert(1, 'kg', 'g')).toBe(1000)
    expect(convert(1, 'lb', 'oz')).toBeCloseTo(16, 6)
    expect(convert(1, 'tbsp', 'tsp')).toBe(3)
    expect(convert(1, 'cup', 'tbsp')).toBe(16)
    expect(convert(1, 'in', 'cm')).toBeCloseTo(2.54, 6)
    expect(convert(1, 'g', 'ml')).toBeNull()
    expect(convert(1, 'piece', 'clove')).toBeNull()
    expect(convert(2, 'clove', 'clove')).toBe(2)
  })

  it('picks human-friendly metric units', () => {
    expect(bestUnit(250, 'mass', 'metric')).toEqual({ unit: 'g', value: 250 })
    expect(bestUnit(1500, 'mass', 'metric')).toEqual({ unit: 'kg', value: 1.5 })
    expect(bestUnit(0.5, 'mass', 'metric')).toEqual({ unit: 'mg', value: 500 })
    expect(bestUnit(750, 'volume', 'metric')).toEqual({ unit: 'ml', value: 750 })
    expect(bestUnit(2000, 'volume', 'metric')).toEqual({ unit: 'l', value: 2 })
    expect(bestUnit(50, 'length', 'metric')).toEqual({ unit: 'cm', value: 5 })
  })

  it('picks human-friendly imperial units', () => {
    expect(bestUnit(100, 'mass', 'imperial').unit).toBe('oz')
    expect(bestUnit(1000, 'mass', 'imperial').unit).toBe('lb')
    expect(bestUnit(5, 'volume', 'imperial')).toEqual({ unit: 'tsp', value: 1 })
    expect(bestUnit(30, 'volume', 'imperial')).toEqual({ unit: 'tbsp', value: 2 })
    expect(bestUnit(480, 'volume', 'imperial')).toEqual({ unit: 'cup', value: 2 })
    expect(bestUnit(254, 'length', 'imperial')).toEqual({ unit: 'in', value: 10 })
  })

  it('converts temperatures rounded to 5°', () => {
    expect(celsiusToFahrenheit(180)).toBe(355)
    expect(celsiusToFahrenheit(200)).toBe(390)
    expect(celsiusToFahrenheit(220)).toBe(430)
    expect(celsiusToFahrenheit(100)).toBe(210)
    expect(fahrenheitToCelsius(350)).toBe(175)
    expect(fahrenheitToCelsius(400)).toBe(205)
    expect(fahrenheitToCelsius(212)).toBe(100)
  })
})
