import { describe, expect, it } from 'vitest'
import { parseQuantity } from '#shared/quantity/parse'
import { Quantity } from '#shared/schemas/quantity'

describe('parseQuantity', () => {
  it.each([
    ['250 g Mehl', { kind: 'exact', value: 250, unit: 'g' }, 'Mehl'],
    ['250g Butter', { kind: 'exact', value: 250, unit: 'g' }, 'Butter'],
    ['½ TL Salz', { kind: 'exact', value: 0.5, unit: 'tsp' }, 'Salz'],
    ['1 1/2 EL Zucker', { kind: 'exact', value: 1.5, unit: 'tbsp' }, 'Zucker'],
    ['1½ EL Zucker', { kind: 'exact', value: 1.5, unit: 'tbsp' }, 'Zucker'],
    ['3/4 l Milch', { kind: 'exact', value: 0.75, unit: 'l' }, 'Milch'],
    ['1,5 kg', { kind: 'exact', value: 1.5, unit: 'kg' }, ''],
    ['100–150 g Schokolade', { kind: 'range', min: 100, max: 150, unit: 'g' }, 'Schokolade'],
    ['100-150 g', { kind: 'range', min: 100, max: 150, unit: 'g' }, ''],
    ['100 g - 150 g Nüsse', { kind: 'range', min: 100, max: 150, unit: 'g' }, 'Nüsse'],
    ['2 bis 3 EL Öl', { kind: 'range', min: 2, max: 3, unit: 'tbsp' }, 'Öl'],
    ['2 Eier', { kind: 'exact', value: 2, unit: null }, 'Eier'],
    ['2 Stück Eier', { kind: 'exact', value: 2, unit: 'piece' }, 'Eier'],
    ['1 Pck. Backpulver', { kind: 'exact', value: 1, unit: 'sachet' }, 'Backpulver'],
    ['1 Packung Nudeln', { kind: 'exact', value: 1, unit: 'package' }, 'Nudeln'],
    ['eine Prise Salz', { kind: 'exact', value: 1, unit: 'pinch' }, 'Salz'],
    ['2 Zehen Knoblauch', { kind: 'exact', value: 2, unit: 'clove' }, 'Knoblauch'],
    ['1 Msp. Muskat', { kind: 'exact', value: 1, unit: 'knife_tip' }, 'Muskat'],
    ['1 Dose Tomaten', { kind: 'exact', value: 1, unit: 'can' }, 'Tomaten'],
    ['ca. 200 ml Milch', { kind: 'exact', value: 200, unit: 'ml' }, 'Milch'],
    ['2 große Zwiebeln', { kind: 'exact', value: 2, unit: null }, 'große Zwiebeln'],
    [
      '1 in Würfel geschnittene Zwiebel',
      { kind: 'exact', value: 1, unit: null },
      'in Würfel geschnittene Zwiebel',
    ],
    ['nach Geschmack', { kind: 'to_taste', unit: null }, ''],
    ['Pfeffer nach Geschmack', { kind: 'to_taste', unit: null }, 'Pfeffer'],
    ['Salz, nach Bedarf', { kind: 'as_needed', unit: null }, 'Salz'],
    ['Salz', { kind: 'unspecified', unit: null }, 'Salz'],
  ])('de: %s', (text, expected, rest) => {
    const result = parseQuantity(text, 'de')
    expect(result.quantity).toMatchObject(expected)
    expect(result.rest).toBe(rest)
    expect(Quantity.safeParse(result.quantity).success).toBe(true)
  })

  it.each([
    ['1½ cups flour', { kind: 'exact', value: 1.5, unit: 'cup' }, 'flour'],
    ['2 tbsp. olive oil', { kind: 'exact', value: 2, unit: 'tbsp' }, 'olive oil'],
    ['1,500 g potatoes', { kind: 'exact', value: 1500, unit: 'g' }, 'potatoes'],
    ['1.5 lb beef', { kind: 'exact', value: 1.5, unit: 'lb' }, 'beef'],
    ['a pinch of salt', { kind: 'exact', value: 1, unit: 'pinch' }, 'of salt'],
    ['2 to 3 cloves garlic', { kind: 'range', min: 2, max: 3, unit: 'clove' }, 'garlic'],
    ['2 tomatoes', { kind: 'exact', value: 2, unit: null }, 'tomatoes'],
    ['1 inch ginger', { kind: 'exact', value: 1, unit: 'in' }, 'ginger'],
    ['salt to taste', { kind: 'to_taste', unit: null }, 'salt'],
  ])('en: %s', (text, expected, rest) => {
    const result = parseQuantity(text, 'en')
    expect(result.quantity).toMatchObject(expected)
    expect(result.rest).toBe(rest)
  })

  it('reads German thousands separators and decimal commas', () => {
    expect(parseQuantity('1.500 g', 'de').quantity).toMatchObject({ value: 1500 })
    expect(parseQuantity('1.5 kg', 'de').quantity).toMatchObject({ value: 1.5 })
    expect(parseQuantity('0,25 l', 'de').quantity).toMatchObject({ value: 0.25 })
  })

  it('keeps the consumed text as display text', () => {
    expect(parseQuantity('1 1/2 EL Zucker').quantity.text).toBe('1 1/2 EL')
    expect(parseQuantity('Salz').quantity.text).toBeUndefined()
  })

  it('normalizes reversed ranges', () => {
    expect(parseQuantity('150-100 g').quantity).toMatchObject({ kind: 'range', min: 100, max: 150 })
  })

  it('does not treat words starting with a range keyword as a range', () => {
    expect(parseQuantity('2 Biskuits').quantity).toMatchObject({ kind: 'exact', value: 2 })
    expect(parseQuantity('2 Biskuits').rest).toBe('Biskuits')
  })
})
