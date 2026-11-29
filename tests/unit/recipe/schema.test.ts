import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  EQUIPMENT,
  EQUIPMENT_KEYS,
  OVEN_MODE_LABELS,
  VARIANT_KINDS,
} from '../../../shared/constants'
import { LocalRef, ProvenanceMap } from '../../../shared/schemas/common'
import {
  RecipeDocument,
  RecipeDocumentInput,
  RecipePatch,
  RecipeWriteOptions,
} from '../../../shared/schemas/recipe'
import { StepSettings } from '../../../shared/schemas/step-settings'
import { semanticValidate, type ValidatableRecipe } from '../../../shared/recipe/validate'
import { cinnamonRolls } from './fixtures'

const clone = <T>(value: T): T => structuredClone(value)

const minimal = {
  title: 'Rührei',
  steps: [{ id: 's1', body: 'Eier verquirlen und stocken lassen.' }],
}

describe('constants', () => {
  it('equipment catalog is consistent', () => {
    for (const key of EQUIPMENT_KEYS) {
      const def = EQUIPMENT[key]
      expect(def.key).toBe(key)
      expect(VARIANT_KINDS).toContain(def.variantKind)
      expect(def.labels.de).toBeTruthy()
      expect(def.labels.en).toBeTruthy()
    }
    expect(EQUIPMENT.thermomix_tm6.variantKind).toBe('thermomix')
    expect(OVEN_MODE_LABELS.top_bottom.de).toBe('Ober-/Unterhitze')
    expect(OVEN_MODE_LABELS.convection.de).toBe('Umluft')
  })
})

describe('RecipeDocumentInput', () => {
  it('accepts the full Thermomix fixture and applies nested defaults', () => {
    const doc = RecipeDocumentInput.parse(cinnamonRolls)
    expect(doc.title).toBe('Fluffige Zimtschnecken')
    expect(doc.yield).toEqual({
      amount: 12,
      unit: 'pieces',
      label: 'Zimtschnecken',
      scalable: true,
    })
    expect(doc.variants?.[1]?.isBase).toBe(false)
    const knead = doc.phases![0]!.steps[0]!
    expect(knead.ingredients[0]!.amount).toEqual({ mode: 'full' })
    expect(knead.overrides).toEqual([])
    expect(doc.ingredientGroups![0]!.ingredients[0]!.optional).toBe(false)
    expect(doc.ingredientGroups![2]!.ingredients[1]!.quantity.unit).toBeNull()
    expect(doc.images![0]!.role).toBe('cover')
    expect(doc.phases![3]!.steps[0]!.settings?.oven).toEqual({
      mode: 'top_bottom',
      preheat: true,
      rack: 'middle',
    })

    const result = semanticValidate(doc)
    expect(result.errors).toEqual([])
    expect(result.warnings).toEqual([])
  })

  it('accepts a minimal recipe and keeps top-level keys absent', () => {
    const doc = RecipeDocumentInput.parse(minimal)
    expect(Object.keys(doc).sort()).toEqual(['steps', 'title'])
  })

  it('accepts null for clearable top-level fields', () => {
    expect(
      RecipeDocumentInput.safeParse({ ...minimal, yield: null, description: null, times: null })
        .success,
    ).toBe(true)
  })

  const invalid: [string, (doc: Record<string, unknown>) => void][] = [
    ['missing title', (d) => delete d.title],
    ['empty title', (d) => (d.title = '')],
    ['bad local ref', (d) => ((d.variants as { id: string }[])[0]!.id = 'not valid!')],
    ['unknown variant kind', (d) => ((d.variants as { kind: string }[])[0]!.kind = 'robot')],
    ['bad status', (d) => (d.status = 'archived')],
    ['bad source url', (d) => (d.source = { url: 'ftp://example.com/x' })],
    ['negative time', (d) => (d.times = { prep: { min: -5 } })],
    ['time range inverted', (d) => (d.times = { bake: { min: 30, max: 20 } })],
    ['yield zero', (d) => (d.yield = { amount: 0 })],
    ['image without media', (d) => (d.images = [{ role: 'gallery' }])],
    ['too many tags', (d) => (d.tags = Array.from({ length: 31 }, (_, i) => `t${i}`))],
  ]

  it.each(invalid)('rejects %s', (_name, mutate) => {
    const doc = clone(cinnamonRolls) as unknown as Record<string, unknown>
    mutate(doc)
    expect(RecipeDocumentInput.safeParse(doc).success).toBe(false)
  })

  it('rejects invalid quantities and partial amounts', () => {
    const withStep = (step: Record<string, unknown>) =>
      RecipeDocumentInput.safeParse({ title: 'x', steps: [{ id: 's', body: 'b', ...step }] })
    expect(
      withStep({
        ingredients: [{ ingredientId: 'a', amount: { mode: 'fraction', fraction: 1.5 } }],
      }).success,
    ).toBe(false)
    expect(
      withStep({ ingredients: [{ ingredientId: 'a', amount: { mode: 'fraction', fraction: 0 } }] })
        .success,
    ).toBe(false)
    expect(
      withStep({ ingredients: [{ ingredientId: 'a', amount: { mode: 'half' } }] }).success,
    ).toBe(false)
    const withIngredient = (quantity: unknown) =>
      RecipeDocumentInput.safeParse({
        title: 'x',
        ingredientGroups: [{ id: 'g', ingredients: [{ id: 'i', name: 'Mehl', quantity }] }],
      })
    expect(withIngredient({ kind: 'exact', value: 1, unit: 'handvoll' }).success).toBe(false)
    expect(withIngredient({ kind: 'range', min: 3, max: 1, unit: 'g' }).success).toBe(false)
    expect(withIngredient(undefined).success).toBe(false)
  })

  it('limits ingredients per group', () => {
    const ingredients = Array.from({ length: 301 }, (_, i) => ({
      id: `i${i}`,
      name: 'Zutat',
      quantity: { kind: 'unspecified' },
    }))
    const result = RecipeDocumentInput.safeParse({
      title: 'x',
      ingredientGroups: [{ id: 'g', ingredients }],
    })
    expect(result.success).toBe(false)
  })

  it('allows UUIDs and local keys as refs', () => {
    expect(LocalRef.safeParse('0190b5d2-7a4e-7c3a-9f1e-1234567890ab').success).toBe(true)
    expect(LocalRef.safeParse('dough-flour_2').success).toBe(true)
    expect(LocalRef.safeParse('').success).toBe(false)
    expect(LocalRef.safeParse('a'.repeat(65)).success).toBe(false)
  })

  it('validates provenance maps', () => {
    expect(ProvenanceMap.safeParse({ 'times.bake': { status: 'estimated' } }).success).toBe(true)
    expect(ProvenanceMap.safeParse({ 'times bake': { status: 'estimated' } }).success).toBe(false)
    expect(ProvenanceMap.safeParse({ yield: { status: 'guessed' } }).success).toBe(false)
  })
})

describe('StepSettings', () => {
  it('accepts Thermomix and oven settings', () => {
    const settings = StepSettings.parse({
      duration: { min: 10 },
      appliance: {
        equipmentKey: 'thermomix_tm7',
        speed: 5,
        speedMax: 10,
        reverse: true,
        lid: 'no_measuring_cup',
        attachment: 'butterfly',
      },
      temperature: { label: 'Varoma', target: 'appliance' },
    })
    expect(settings.temperature?.unit).toBe('C')
  })

  it('rejects inconsistent settings', () => {
    const bad = [
      { temperature: { value: 180, min: 160, max: 200 } },
      { temperature: { min: 200, max: 160 } },
      { temperature: { min: 160 } },
      { temperature: {} },
      { timers: [{ id: 't', seconds: 0 }] },
      { timers: [{ id: 't', seconds: 60, maxSeconds: 30 }] },
      { duration: { min: 60, max: 30 } },
      { oven: { mode: 'umluft' } },
      { appliance: { equipmentKey: 'thermomix_tm31' } },
      { appliance: { equipmentKey: 'thermomix_tm6', speedMax: 4 } },
    ]
    for (const settings of bad)
      expect(StepSettings.safeParse(settings).success, JSON.stringify(settings)).toBe(false)
  })
})

describe('RecipePatch', () => {
  it('does not inject defaults for omitted keys', () => {
    expect(RecipePatch.parse({ title: 'Neu' })).toEqual({ title: 'Neu' })
    expect(RecipePatch.parse({})).toEqual({})
    expect(RecipePatch.parse({ yield: null })).toEqual({ yield: null })
  })
})

describe('RecipeWriteOptions', () => {
  it('defaults duplicatePolicy to warn', () => {
    expect(RecipeWriteOptions.parse({})).toEqual({ duplicatePolicy: 'warn' })
  })

  it('validates options', () => {
    expect(RecipeWriteOptions.safeParse({ idempotencyKey: 'short' }).success).toBe(false)
    expect(RecipeWriteOptions.safeParse({ idempotencyKey: 'import:2026-11-29:abc' }).success).toBe(
      true,
    )
    expect(RecipeWriteOptions.safeParse({ expectedRevision: 0 }).success).toBe(false)
    expect(RecipeWriteOptions.safeParse({ cookbookId: 'abc' }).success).toBe(false)
  })
})

describe('RecipeDocument (output)', () => {
  const u = (n: number) => `0190b5d2-7a4e-7c3a-9f1e-${String(n).padStart(12, '0')}`
  const output = {
    id: u(1),
    ownerId: u(2),
    revision: 3,
    title: 'Rührei',
    description: null,
    language: 'de',
    status: 'published',
    needsReview: false,
    totalTimeMinutes: 10,
    yield: { amount: 2, unit: 'servings', scalable: true },
    categories: [{ id: u(3), name: 'Frühstück' }],
    tags: [],
    tools: [],
    images: [],
    variants: [],
    ingredientGroups: [
      {
        id: u(4),
        ingredients: [
          {
            id: u(5),
            name: 'Eier',
            quantity: { kind: 'exact', value: 4, unit: null },
            optional: false,
          },
        ],
      },
    ],
    phases: [],
    steps: [
      {
        id: u(6),
        body: 'Eier verquirlen.',
        ingredients: [{ ingredientId: u(5), amount: { mode: 'full' } }],
        overrides: [],
      },
    ],
    alerts: [],
    createdAt: '2026-11-29T10:00:00.000Z',
    updatedAt: '2026-11-29T10:05:00.000Z',
  }

  it('parses a server document', () => {
    const doc = RecipeDocument.parse(output)
    expect(doc.revision).toBe(3)
    const validatable: ValidatableRecipe = doc
    expect(semanticValidate(validatable).errors).toEqual([])
  })

  it('requires UUIDs and metadata', () => {
    expect(RecipeDocument.safeParse({ ...output, id: 'local' }).success).toBe(false)
    expect(
      RecipeDocument.safeParse({
        ...output,
        steps: [{ ...output.steps[0], id: 's1' }],
      }).success,
    ).toBe(false)
    const { revision: _revision, ...withoutRevision } = output
    expect(RecipeDocument.safeParse(withoutRevision).success).toBe(false)
  })

  it('round-trips as input (GET → edit → PUT)', () => {
    expect(RecipeDocumentInput.safeParse(RecipeDocument.parse(output)).success).toBe(true)
  })
})

describe('JSON Schema export', () => {
  const schemas = {
    RecipeDocumentInput,
    RecipeDocument,
    RecipePatch,
    RecipeWriteOptions,
    StepSettings,
  }

  it.each(Object.entries(schemas))('%s converts in input and output mode', (_name, schema) => {
    for (const io of ['input', 'output'] as const) {
      const json = z.toJSONSchema(schema, { io })
      expect(json.type).toBe('object')
      expect(JSON.stringify(json).length).toBeGreaterThan(100)
    }
  })

  it('documents fields for agents', () => {
    const json = JSON.stringify(z.toJSONSchema(RecipeDocumentInput, { io: 'input' }))
    expect(json).toContain('100–150 g')
    expect(json).toContain('10 Sek./Stufe 5')
    expect(json).toContain('remaining')
    expect(json).toContain('nach Geschmack')
  })

  it('marks only title as required in the input schema', () => {
    const json = z.toJSONSchema(RecipeDocumentInput, { io: 'input' }) as { required?: string[] }
    expect(json.required).toEqual(['title'])
  })
})
