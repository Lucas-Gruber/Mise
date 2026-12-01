import { describe, expect, it } from 'vitest'
import type { ShoppingItem } from '../../shared/schemas/shopping'
import { shoppingListText } from '../../app/utils/shopping-export'

const item = (over: Partial<ShoppingItem>): ShoppingItem => ({
  id: crypto.randomUUID(),
  name: 'x',
  quantity: null,
  category: null,
  note: null,
  checked: false,
  sortKey: 'a0',
  sources: [],
  deleted: false,
  changeSeq: 1,
  ...over,
})

describe('shoppingListText', () => {
  it('lists open items by aisle, one per line, with amounts', () => {
    const text = shoppingListText(
      [
        item({
          name: 'Mehl',
          category: 'baking',
          quantity: { kind: 'exact', value: 1.4, unit: 'kg' },
        }),
        item({
          name: 'Äpfel',
          category: 'produce',
          quantity: { kind: 'exact', value: 3, unit: null },
        }),
        item({ name: 'Salz', category: 'spices', quantity: { kind: 'to_taste' } }),
        item({ name: 'Kaffee' }),
        item({ name: 'Milch', checked: true }),
        item({ name: 'Weg', deleted: true }),
      ],
      'de',
    )
    expect(text.split('\n')).toEqual([
      'Äpfel (3)',
      'Mehl (1,4 kg)',
      'Salz (nach Geschmack)',
      'Kaffee',
    ])
  })

  it('returns an empty string for an empty list', () => {
    expect(shoppingListText([], 'de')).toBe('')
  })
})
