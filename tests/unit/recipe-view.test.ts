import { describe, expect, it } from 'vitest'
import { RecipeDocumentInput } from '../../shared/schemas/recipe'
import {
  defaultVariantId,
  scaleFactorFor,
  viewIngredientGroups,
  viewSections,
} from '../../app/utils/recipe-view'
import { cinnamonRolls } from './recipe/fixtures'

const parsed = RecipeDocumentInput.parse(cinnamonRolls)
const doc = {
  yield: parsed.yield ?? null,
  variants: parsed.variants ?? [],
  ingredientGroups: parsed.ingredientGroups ?? [],
  phases: parsed.phases ?? [],
  steps: parsed.steps ?? [],
  alerts: parsed.alerts ?? [],
} as never

describe('recipe view model', () => {
  it('picks the base variant by default', () => {
    expect(defaultVariantId(doc)).toBe('manual')
  })

  it('scales by yield and never when not scalable', () => {
    expect(scaleFactorFor(doc, 24)).toBe(2)
    expect(
      scaleFactorFor({ yield: { amount: 4, unit: 'servings', scalable: false } } as never, 8),
    ).toBe(1)
    expect(scaleFactorFor({ yield: null } as never, 8)).toBe(1)
  })

  it('formats scaled ingredient amounts', () => {
    const groups = viewIngredientGroups(doc, 2, 'manual', 'de')
    const all = groups.flatMap((g) => g.ingredients)
    expect(all.length).toBeGreaterThan(3)
    for (const i of all) expect(typeof i.amount.amount).toBe('string')
  })

  it('applies variant overrides and keeps step numbering continuous', () => {
    const manual = viewSections(doc, 1, 'manual', 'de').flatMap((s) => s.steps)
    const thermomix = viewSections(doc, 1, 'tm', 'de').flatMap((s) => s.steps)
    expect(manual.map((s) => s.number)).toEqual(manual.map((_, i) => i + 1))
    expect(thermomix.map((s) => s.number)).toEqual(thermomix.map((_, i) => i + 1))
    // The Thermomix variant replaces at least one step text or settings.
    const differs = thermomix.some((s) => {
      const m = manual.find((x) => x.id === s.id)
      return !m || m.body !== s.body || JSON.stringify(m.settings) !== JSON.stringify(s.settings)
    })
    expect(differs).toBe(true)
  })

  it('resolves step ingredient amounts with scaling', () => {
    const steps = viewSections(doc, 2, 'manual', 'de').flatMap((s) => s.steps)
    const refs = steps.flatMap((s) => s.ingredients)
    expect(refs.length).toBeGreaterThan(0)
    expect(refs.every((r) => r.name.length > 0)).toBe(true)
  })
})
