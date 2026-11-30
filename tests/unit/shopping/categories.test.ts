import { describe, expect, it } from 'vitest'
import { categorize } from '../../../shared/shopping/categories'

describe('shopping categories', () => {
  it.each([
    ['Weizenmehl Type 550', 'baking'],
    ['Eier', 'dairy'],
    ['1 Ei', 'dairy'],
    ['Butter', 'dairy'],
    ['Zitronensaft', 'produce'],
    ['Olivenöl', 'pantry'],
    ['Zimt', 'spices'],
    ['Hackfleisch', 'meat'],
    ['Lachsfilet', 'fish'],
    ['Spaghetti', 'pantry'],
    ['Weißwein', 'drinks'],
    ['Geheimzutat', 'other'],
  ])('%s → %s', (name, category) => {
    expect(categorize(name)).toBe(category)
  })

  it('prefers an explicit category', () => {
    expect(categorize('Butter', 'frozen')).toBe('frozen')
    expect(categorize('Butter', 'nonsense')).toBe('dairy')
  })
})
