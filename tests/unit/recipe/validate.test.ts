import { describe, expect, it } from 'vitest'
import { RecipeDocumentInput, type RecipeDocumentInputRaw } from '../../../shared/schemas/recipe'
import { semanticValidate } from '../../../shared/recipe/validate'

const validate = (doc: RecipeDocumentInputRaw) => semanticValidate(RecipeDocumentInput.parse(doc))
const codes = (issues: { code: string }[]) => issues.map((i) => i.code)

const base = {
  title: 'Pfannkuchen',
  yield: { amount: 4 },
  ingredientGroups: [
    {
      id: 'g',
      ingredients: [
        { id: 'flour', name: 'Mehl', quantity: { kind: 'exact', value: 250, unit: 'g' } },
        { id: 'milk', name: 'Milch', quantity: { kind: 'exact', value: 500, unit: 'ml' } },
        { id: 'sugar', name: 'Zucker', quantity: { kind: 'exact', value: 2, unit: 'tbsp' } },
      ],
    },
  ],
  steps: [
    {
      id: 's1',
      body: 'Mehl und Milch verrühren.',
      ingredients: [{ ingredientId: 'flour' }, { ingredientId: 'milk' }],
    },
  ],
} satisfies RecipeDocumentInputRaw

describe('semanticValidate', () => {
  it('accepts a consistent recipe', () => {
    expect(validate(base)).toEqual({ errors: [], warnings: [] })
  })

  it('reports duplicate ids per entity type', () => {
    const result = validate({
      ...base,
      steps: [
        { id: 's1', body: 'a' },
        { id: 's1', body: 'b' },
      ],
      alerts: [
        { id: 'a', kind: 'tip', body: 'x' },
        { id: 'a', kind: 'note', body: 'y' },
      ],
    })
    expect(result.errors).toEqual([
      expect.objectContaining({ code: 'duplicate_id', path: ['steps', 1, 'id'] }),
      expect.objectContaining({ code: 'duplicate_id', path: ['alerts', 1, 'id'] }),
    ])
  })

  it('allows the same local key for different entity types', () => {
    const result = validate({
      ...base,
      variants: [{ id: 's1', kind: 'manual' }],
    })
    expect(result.errors).toEqual([])
  })

  it('reports unresolved ingredient and variant references', () => {
    const result = validate({
      ...base,
      variants: [{ id: 'tm', kind: 'thermomix', equipmentKey: 'thermomix_tm6' }],
      steps: [
        {
          id: 's1',
          body: 'x',
          variantId: 'airfryer',
          ingredients: [{ ingredientId: 'eggs' }],
          overrides: [{ variantId: 'mc', body: 'y' }],
          alerts: [{ kind: 'tip', body: 'z', variantId: 'nope' }],
        },
      ],
    })
    expect(result.errors.map((e) => [e.code, e.path.join('.')])).toEqual([
      ['unknown_variant', 'steps.0.alerts.0.variantId'],
      ['unknown_variant', 'steps.0.variantId'],
      ['unknown_ingredient', 'steps.0.ingredients.0.ingredientId'],
      ['unknown_variant', 'steps.0.overrides.0.variantId'],
    ])
  })

  it('reports multiple base variants and duplicate overrides', () => {
    const result = validate({
      ...base,
      variants: [
        { id: 'a', kind: 'manual', isBase: true },
        { id: 'b', kind: 'thermomix', isBase: true },
      ],
      steps: [
        {
          id: 's1',
          body: 'x',
          overrides: [
            { variantId: 'b', omit: true },
            { variantId: 'b', body: 'y' },
          ],
        },
      ],
    })
    expect(codes(result.errors)).toEqual(['multiple_base_variants', 'duplicate_override'])
  })

  it('rejects phases together with top-level steps', () => {
    const result = validate({
      ...base,
      phases: [{ id: 'p', title: 'Teig', steps: [{ id: 's2', body: 'x' }] }],
    })
    expect(codes(result.errors)).toEqual(['phases_and_steps'])
  })

  it('checks alternatives', () => {
    type RawIngredient = NonNullable<
      RecipeDocumentInputRaw['ingredientGroups']
    >[number]['ingredients'][number]
    const group = (extra: RawIngredient[]): RecipeDocumentInputRaw => ({
      ...base,
      ingredientGroups: [
        { id: 'g', ingredients: [...base.ingredientGroups[0]!.ingredients, ...extra] },
      ],
    })
    const q = { kind: 'exact', value: 250, unit: 'g' } as const
    expect(
      validate(group([{ id: 'spelt', name: 'Dinkelmehl', alternativeOf: 'flour', quantity: q }]))
        .errors,
    ).toEqual([])
    expect(
      codes(validate(group([{ id: 'x', name: 'X', alternativeOf: 'x', quantity: q }])).errors),
    ).toEqual(['alternative_self'])
    expect(
      codes(
        validate(group([{ id: 'x', name: 'X', alternativeOf: 'missing', quantity: q }])).errors,
      ),
    ).toEqual(['unknown_alternative'])
    expect(
      codes(
        validate(
          group([
            { id: 'spelt', name: 'Dinkelmehl', alternativeOf: 'flour', quantity: q },
            { id: 'rye', name: 'Roggenmehl', alternativeOf: 'spelt', quantity: q },
          ]),
        ).errors,
      ),
    ).toEqual(['nested_alternative'])
  })

  it('warns when partial amounts exceed the ingredient', () => {
    const result = validate({
      ...base,
      steps: [
        {
          id: 's1',
          body: 'a',
          ingredients: [
            { ingredientId: 'flour', amount: { mode: 'fraction', fraction: 0.75 } },
            {
              ingredientId: 'milk',
              amount: { mode: 'quantity', quantity: { kind: 'exact', value: 0.4, unit: 'l' } },
            },
          ],
        },
        {
          id: 's2',
          body: 'b',
          ingredients: [
            { ingredientId: 'flour', amount: { mode: 'fraction', fraction: 0.5 } },
            {
              ingredientId: 'milk',
              amount: { mode: 'quantity', quantity: { kind: 'exact', value: 100, unit: 'ml' } },
            },
          ],
        },
      ],
    })
    expect(result.errors).toEqual([])
    expect(result.warnings).toEqual([
      expect.objectContaining({
        code: 'ingredient_overused',
        path: ['ingredientGroups', 0, 'ingredients', 0],
        message: expect.stringContaining('125 %'),
      }),
    ])
  })

  it('counts usage per variant', () => {
    const result = validate({
      ...base,
      variants: [
        { id: 'manual', kind: 'manual', isBase: true },
        { id: 'tm', kind: 'thermomix' },
      ],
      steps: [
        { id: 's1', body: 'a', variantId: 'manual', ingredients: [{ ingredientId: 'flour' }] },
        { id: 's2', body: 'b', variantId: 'tm', ingredients: [{ ingredientId: 'flour' }] },
        {
          id: 's3',
          body: 'c',
          ingredients: [{ ingredientId: 'flour', amount: { mode: 'remaining' } }],
          overrides: [{ variantId: 'tm', omit: true }],
        },
      ],
    })
    expect(result).toEqual({ errors: [], warnings: [] })
  })

  it('accepts step references to optional ingredients', () => {
    const result = validate({
      ...base,
      ingredientGroups: [
        {
          id: 'g',
          ingredients: [
            ...base.ingredientGroups[0]!.ingredients,
            { id: 'vanilla', name: 'Vanille', optional: true, quantity: { kind: 'as_needed' } },
          ],
        },
      ],
      steps: [{ id: 's1', body: 'x', ingredients: [{ ingredientId: 'vanilla' }] }],
    })
    expect(result).toEqual({ errors: [], warnings: [] })
  })

  it('warns about incompatible step quantities and variant mismatches', () => {
    const result = validate({
      ...base,
      variants: [
        { id: 'a', kind: 'manual' },
        { id: 'b', kind: 'oven' },
      ],
      ingredientGroups: [
        {
          id: 'g',
          ingredients: [
            { id: 'flour', name: 'Mehl', quantity: { kind: 'exact', value: 250, unit: 'g' } },
            {
              id: 'oil',
              name: 'Öl',
              variantId: 'b',
              quantity: { kind: 'exact', value: 2, unit: 'tbsp' },
            },
          ],
        },
      ],
      steps: [
        {
          id: 's1',
          body: 'x',
          variantId: 'a',
          ingredients: [
            {
              ingredientId: 'flour',
              amount: { mode: 'quantity', quantity: { kind: 'exact', value: 1, unit: 'cup' } },
            },
            { ingredientId: 'oil' },
          ],
        },
      ],
    })
    expect(codes(result.warnings)).toEqual(['incompatible_step_quantity', 'variant_mismatch'])
  })

  it('warns about empty groups, missing yield and missing content', () => {
    const { yield: _yield, ...withoutYield } = base
    expect(codes(validate(withoutYield).warnings)).toEqual(['scaling_disabled'])
    expect(
      codes(validate({ title: 'Leer', ingredientGroups: [{ id: 'g', ingredients: [] }] }).warnings),
    ).toEqual(['empty_ingredient_group', 'no_ingredients', 'no_steps'])
    // No numeric quantities → nothing to scale, no warning.
    expect(
      codes(
        validate({
          title: 'Salat',
          ingredientGroups: [
            { id: 'g', ingredients: [{ id: 'i', name: 'Salz', quantity: { kind: 'to_taste' } }] },
          ],
          steps: [{ id: 's', body: 'x' }],
        }).warnings,
      ),
    ).toEqual([])
  })

  it('reports duplicate timers, cover images and limits', () => {
    const result = validate({
      ...base,
      images: [
        { url: 'https://example.com/a.jpg', role: 'cover' },
        { url: 'https://example.com/b.jpg', role: 'cover' },
      ],
      steps: [
        {
          id: 's1',
          body: 'x',
          settings: {
            timers: [
              { id: 't', seconds: 60 },
              { id: 't', seconds: 120 },
            ],
          },
        },
      ],
    })
    expect(codes(result.errors)).toEqual(['multiple_cover_images', 'duplicate_timer_id'])

    const many = Array.from({ length: 11 }, (_, g) => ({
      id: `g${g}`,
      ingredients: Array.from({ length: 30 }, (_, i) => ({
        id: `i${g}-${i}`,
        name: 'Zutat',
        quantity: { kind: 'unspecified' as const },
      })),
    }))
    expect(codes(validate({ ...base, ingredientGroups: many }).errors)).toContain(
      'too_many_ingredients',
    )
  })
})
