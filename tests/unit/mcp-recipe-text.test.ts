import { describe, expect, it } from 'vitest'
import { recipeToText } from '../../server/mcp/recipe-text'
import type { RecipeDocument } from '../../shared/schemas/recipe'

describe('recipeToText', () => {
  it('renders ingredients, phases and source as readable text', () => {
    const doc = {
      title: 'Zimtschnecken',
      description: 'Fluffig.',
      yield: { amount: 12, unit: 'pieces', scalable: true },
      totalTimeMinutes: 150,
      tags: [],
      ingredientGroups: [
        {
          id: 'g1',
          title: 'Für den Teig',
          ingredients: [
            {
              id: 'i1',
              name: 'Mehl',
              quantity: { kind: 'exact', value: 500, unit: 'g' },
              optional: false,
            },
            { id: 'i2', name: 'Salz', quantity: { kind: 'to_taste' }, optional: true },
          ],
        },
      ],
      phases: [{ id: 'p1', title: 'Teig', steps: [{ id: 's1', body: 'Alles verkneten.' }] }],
      source: { name: 'Blog', url: 'https://example.org/r' },
    } as unknown as RecipeDocument
    const text = recipeToText(doc)
    expect(text).toContain('# Zimtschnecken')
    expect(text).toContain('Menge: 12 Stück')
    expect(text).toContain('### Für den Teig')
    expect(text).toMatch(/- 500 g Mehl/)
    expect(text).toMatch(/Salz \(optional\)/)
    expect(text).toContain('### Teig')
    expect(text).toContain('1. Alles verkneten.')
    expect(text).toContain('Quelle: Blog – https://example.org/r')
  })
})
