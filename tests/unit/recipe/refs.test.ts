import { describe, expect, it } from 'vitest'
import { RecipeDocumentInput, type RecipeDocumentInputRaw } from '../../../shared/schemas/recipe'
import {
  flattenSteps,
  isStepInVariant,
  resolveStepIngredientAmount,
} from '../../../shared/recipe/refs'
import { cinnamonRolls } from './fixtures'

const doc = RecipeDocumentInput.parse(cinnamonRolls)

const refOf = (stepId: string, ingredientId: string) => {
  const step = flattenSteps(doc).find((s) => s.step.id === stepId)!.step
  return step.ingredients.find((r) => r.ingredientId === ingredientId)!
}

describe('flattenSteps', () => {
  it('lists steps across phases in reading order', () => {
    const steps = flattenSteps(doc)
    expect(steps.map((s) => s.step.id)).toEqual([
      's-knead',
      's-tm-warm',
      's-tm-knead',
      's-rise',
      's-filling',
      's-roll',
      's-bake',
      's-glaze',
    ])
    expect(steps[4]!.path).toEqual(['phases', 2, 'steps', 0])
  })

  it('filters by variant', () => {
    const [knead, tmWarm] = flattenSteps(doc).map((s) => s.step)
    expect(isStepInVariant(knead!, 'manual')).toBe(true)
    expect(isStepInVariant(knead!, 'tm')).toBe(false)
    expect(isStepInVariant(tmWarm!, 'tm')).toBe(true)
    expect(isStepInVariant(tmWarm!, null)).toBe(false)
  })
})

describe('resolveStepIngredientAmount', () => {
  it('resolves full amounts and keeps the original text at factor 1', () => {
    expect(resolveStepIngredientAmount(doc, 's-knead', refOf('s-knead', 'yeast'))).toEqual({
      kind: 'exact',
      value: 1,
      unit: 'cube',
      approximate: false,
      text: '1 Würfel (42 g)',
    })
    expect(resolveStepIngredientAmount(doc, 0, refOf('s-knead', 'flour'), 2)).toMatchObject({
      value: 1000,
      unit: 'g',
    })
  })

  it('resolves fractions and explicit quantities with scaling', () => {
    const butter = refOf('s-knead', 'butter')
    expect(resolveStepIngredientAmount(doc, 's-knead', butter)).toMatchObject({ value: 80 })
    expect(resolveStepIngredientAmount(doc, 's-knead', butter, 1.5)).toMatchObject({ value: 120 })
    const sugar = refOf('s-knead', 'sugar')
    expect(resolveStepIngredientAmount(doc, 's-knead', sugar)).toMatchObject({
      value: 60,
      unit: 'g',
    })
    expect(resolveStepIngredientAmount(doc, 's-knead', sugar, 0.5)).toMatchObject({ value: 30 })
  })

  it('computes remaining amounts per variant', () => {
    const butter = refOf('s-filling', 'butter')
    const sugar = refOf('s-filling', 'sugar')
    for (const variantId of ['manual', 'tm']) {
      expect(resolveStepIngredientAmount(doc, 's-filling', butter, 1, { variantId })).toMatchObject(
        {
          value: 80,
        },
      )
      expect(resolveStepIngredientAmount(doc, 's-filling', sugar, 2, { variantId })).toMatchObject({
        value: 120,
      })
    }
    // Without variant context only shared steps count → everything remains.
    expect(resolveStepIngredientAmount(doc, 's-filling', butter)).toMatchObject({ value: 160 })
  })

  it('handles ranges, unit conversion and never goes negative', () => {
    const recipe = RecipeDocumentInput.parse({
      title: 'Test',
      ingredientGroups: [
        {
          id: 'g',
          ingredients: [
            {
              id: 'ps',
              name: 'Puderzucker',
              quantity: { kind: 'range', min: 100, max: 150, unit: 'g' },
            },
            { id: 'milk', name: 'Milch', quantity: { kind: 'exact', value: 0.5, unit: 'l' } },
            { id: 'eggs', name: 'Eier', quantity: { kind: 'exact', value: 3, unit: null } },
            { id: 'salt', name: 'Salz', quantity: { kind: 'to_taste' } },
          ],
        },
      ],
      steps: [
        {
          id: 'a',
          body: 'a',
          ingredients: [
            { ingredientId: 'ps', amount: { mode: 'fraction', fraction: 0.5 } },
            {
              ingredientId: 'milk',
              amount: { mode: 'quantity', quantity: { kind: 'exact', value: 200, unit: 'ml' } },
            },
            { ingredientId: 'eggs', amount: { mode: 'fraction', fraction: 1 / 3 } },
            { ingredientId: 'salt', amount: { mode: 'fraction', fraction: 0.5 } },
          ],
        },
        {
          id: 'b',
          body: 'b',
          ingredients: [
            { ingredientId: 'ps', amount: { mode: 'remaining' } },
            { ingredientId: 'milk', amount: { mode: 'remaining' } },
            {
              ingredientId: 'eggs',
              amount: { mode: 'quantity', quantity: { kind: 'exact', value: 5, unit: null } },
            },
          ],
        },
        {
          id: 'c',
          body: 'c',
          ingredients: [
            { ingredientId: 'eggs', amount: { mode: 'remaining' } },
            { ingredientId: 'salt', amount: { mode: 'remaining' } },
          ],
        },
      ],
    } satisfies RecipeDocumentInputRaw)
    const ref = (stepIndex: number, i: number) => recipe.steps![stepIndex]!.ingredients[i]!

    expect(resolveStepIngredientAmount(recipe, 0, ref(0, 0))).toMatchObject({
      kind: 'range',
      min: 50,
      max: 75,
    })
    expect(resolveStepIngredientAmount(recipe, 1, ref(1, 0))).toMatchObject({
      kind: 'range',
      min: 50,
      max: 75,
    })
    expect(resolveStepIngredientAmount(recipe, 1, ref(1, 1))).toMatchObject({
      kind: 'exact',
      value: 0.3,
      unit: 'l',
    })
    expect(resolveStepIngredientAmount(recipe, 0, ref(0, 2))).toMatchObject({
      kind: 'exact',
      value: 1,
      unit: null,
    })
    expect(resolveStepIngredientAmount(recipe, 2, ref(2, 0))).toMatchObject({
      kind: 'exact',
      value: 0,
    })
    expect(resolveStepIngredientAmount(recipe, 0, ref(0, 3))).toEqual({
      kind: 'to_taste',
      unit: null,
      approximate: false,
    })
    expect(resolveStepIngredientAmount(recipe, 2, ref(2, 1))).toMatchObject({ kind: 'to_taste' })
  })

  it('rounds derived amounts and returns null for unknown refs', () => {
    const recipe = RecipeDocumentInput.parse({
      title: 'Test',
      ingredientGroups: [
        {
          id: 'g',
          ingredients: [
            { id: 'f', name: 'Mehl', quantity: { kind: 'exact', value: 100, unit: 'g' } },
          ],
        },
      ],
      steps: [
        {
          id: 'a',
          body: 'a',
          ingredients: [{ ingredientId: 'f', amount: { mode: 'fraction', fraction: 1 / 3 } }],
        },
      ],
    } satisfies RecipeDocumentInputRaw)
    const ref = recipe.steps![0]!.ingredients[0]!
    expect(resolveStepIngredientAmount(recipe, 'a', ref)).toMatchObject({ value: 33 })
    expect(resolveStepIngredientAmount(recipe, 'missing', ref)).toBeNull()
    expect(resolveStepIngredientAmount(recipe, 0, { ingredientId: 'nope' })).toBeNull()
  })
})
