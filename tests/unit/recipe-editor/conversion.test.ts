import { describe, expect, it } from 'vitest'
import { RecipeDocumentInput } from '../../../shared/schemas/recipe'
import {
  composeIngredientLine,
  documentFromDraft,
  draftFromDocument,
  emptyEditorDraft,
  locateIssue,
  moveDraftStep,
  newDraftStep,
  newDraftTool,
  newDraftStepIngredient,
  newDraftVariant,
  removeDraftIngredient,
  removeDraftVariant,
  setDraftBaseVariant,
  setDraftUsePhases,
  validateEditorDocument,
  applyIngredientLine,
  type EditorSourceDocument,
} from '../../../app/composables/useRecipeEditor'
import { cinnamonRolls } from '../recipe/fixtures'

const parsed = RecipeDocumentInput.parse(cinnamonRolls)
const toDraft = (doc: unknown) => draftFromDocument(doc as EditorSourceDocument, 'de')

describe('draft ⇄ document round trip', () => {
  it('returns the full cinnamon rolls document unchanged', () => {
    const { doc } = documentFromDraft(toDraft(parsed))
    // Raw output already equals the parsed input (defaults are emitted explicitly).
    expect(doc).toEqual(parsed)
    expect(RecipeDocumentInput.parse(doc)).toEqual(parsed)
  })

  it('is stable over repeated round trips', () => {
    const once = documentFromDraft(toDraft(parsed)).doc
    const twice = documentFromDraft(toDraft(RecipeDocumentInput.parse(once))).doc
    expect(twice).toEqual(once)
  })

  it('keeps provenance, nutrition, images, overrides and categories as ids', () => {
    const server = {
      ...parsed,
      id: '7f1c1d0e-3b1a-4f3e-9a55-0d1f7e9f2a11',
      revision: 3,
      needsReview: true,
      ownerId: '7f1c1d0e-3b1a-4f3e-9a55-0d1f7e9f2a12',
      categories: [{ id: '7f1c1d0e-3b1a-4f3e-9a55-0d1f7e9f2a13', name: 'Backen' }],
      images: [{ mediaId: '7f1c1d0e-3b1a-4f3e-9a55-0d1f7e9f2a14', role: 'cover' }],
    }
    const { doc } = documentFromDraft(toDraft(server))
    const d = doc as Record<string, unknown>
    expect(d.id).toBeUndefined()
    expect(d.revision).toBeUndefined()
    expect(d.needsReview).toBeUndefined()
    expect(d.categories).toEqual(server.categories)
    expect(d.images).toEqual(server.images)
    expect(d.nutrition).toEqual(parsed.nutrition)
    expect(d.provenance).toEqual(parsed.provenance)
    const filling = (d.phases as { steps: { id: string; overrides: unknown }[] }[])[2]!.steps[0]!
    expect(filling.overrides).toEqual(parsed.phases![2]!.steps[0]!.overrides)
  })

  it('drops blank rows and omits empty values', () => {
    const draft = emptyEditorDraft('de')
    draft.title = '  Pfannkuchen '
    draft.yield.amount = null
    const { doc } = documentFromDraft(draft)
    expect(doc).toEqual({ language: 'de', title: 'Pfannkuchen', status: 'draft' })
  })
})

describe('fast ingredient entry', () => {
  const ingredient = () => toDraft({ title: 'x' }).ingredientGroups[0]!.ingredients[0]!

  it('parses amount, name and preparation', () => {
    const i = ingredient()
    applyIngredientLine(i, '½ TL Salz, fein', 'de')
    expect(i.quantity).toMatchObject({ kind: 'exact', value: 0.5, unit: 'tsp' })
    expect(i.name).toBe('Salz')
    expect(i.preparation).toBe('fein')
    applyIngredientLine(i, '100–150 g Puderzucker', 'de')
    expect(i.quantity).toMatchObject({ kind: 'range', min: 100, max: 150, unit: 'g' })
    applyIngredientLine(i, 'Pfeffer nach Geschmack (optional)', 'de')
    expect(i.quantity.kind).toBe('to_taste')
    expect(i.name).toBe('Pfeffer')
    expect(i.optional).toBe(true)
  })

  it('composes a line that parses back to the same data', () => {
    for (const line of ['250 g Mehl', '½ TL Salz, fein', '2 Eier', 'Pfeffer nach Geschmack']) {
      const i = ingredient()
      applyIngredientLine(i, line, 'de')
      const again = ingredient()
      applyIngredientLine(again, composeIngredientLine(i, 'de'), 'de')
      expect({ q: again.quantity, n: again.name, p: again.preparation }).toEqual({
        q: i.quantity,
        n: i.name,
        p: i.preparation,
      })
    }
  })

  it('keeps an explicit scaling when only the amount changes', () => {
    const i = ingredient()
    applyIngredientLine(i, '1 Lorbeerblatt', 'de')
    i.quantity.scaling = 'fixed'
    applyIngredientLine(i, '2 Lorbeerblatt', 'de')
    expect(i.quantity.scaling).toBe('fixed')
  })
})

describe('structural edits', () => {
  it('switches between steps and phases without losing steps', () => {
    const draft = toDraft(parsed)
    const ids = draft.phases.flatMap((p) => p.steps.map((s) => s.id))
    setDraftUsePhases(draft, false, 'Zubereitung')
    expect(draft.steps.map((s) => s.id)).toEqual(ids)
    setDraftUsePhases(draft, true, 'Zubereitung')
    expect(draft.phases).toHaveLength(1)
    expect(draft.phases[0]!.title).toBe('Zubereitung')
    expect(draft.phases[0]!.steps.map((s) => s.id)).toEqual(ids)
  })

  it('moves steps across phase boundaries', () => {
    const draft = toDraft(parsed)
    const first = draft.phases[1]!.steps[0]!.id
    expect(moveDraftStep(draft, first, -1)).toBe(true)
    expect(draft.phases[0]!.steps.at(-1)!.id).toBe(first)
    expect(moveDraftStep(draft, draft.phases[0]!.steps[0]!.id, -1)).toBe(false)
  })

  it('removes ingredient references and variant assignments', () => {
    const draft = toDraft(parsed)
    removeDraftIngredient(draft, 'butter')
    const refs = draft.phases.flatMap((p) => p.steps.flatMap((s) => s.ingredients))
    expect(refs.some((r) => r.ingredientId === 'butter')).toBe(false)
    const margarine = draft.ingredientGroups[0]!.ingredients.find((i) => i.id === 'margarine')!
    expect(margarine.extra.alternativeOf).toBeUndefined()

    removeDraftVariant(draft, 'tm')
    const { doc } = documentFromDraft(draft)
    expect(validateEditorDocument(doc)).toEqual([])
  })

  it('keeps at most one base variant', () => {
    const draft = toDraft(parsed)
    setDraftBaseVariant(draft, 'tm', true)
    expect(draft.variants.map((v) => v.isBase)).toEqual([false, true])
    draft.variants.push(newDraftVariant('airfryer'))
    setDraftBaseVariant(draft, 'tm', false)
    expect(draft.variants.every((v) => !v.isBase)).toBe(true)
  })
})

describe('validation issues', () => {
  it('maps schema issues to the draft entity even when blank rows are skipped', () => {
    const draft = emptyEditorDraft('de')
    draft.title = 'Test'
    const group = draft.ingredientGroups[0]!
    const blank = group.ingredients[0]!
    const broken = { ...blank, id: 'second', line: '250 g' }
    applyIngredientLine(broken, '250 g', 'de')
    group.ingredients.push(broken)
    const step = newDraftStep()
    step.title = 'Nur Titel'
    step.ingredients.push(newDraftStepIngredient('second'))
    draft.steps = [step]

    const { doc, targets } = documentFromDraft(draft)
    const issues = validateEditorDocument(doc).map((i) => locateIssue(i, targets))
    expect(issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ uid: 'second', kind: 'ingredient', field: 'name' }),
        expect.objectContaining({ uid: step.id, kind: 'step', field: 'body' }),
      ]),
    )
  })

  it('strips the "recipe" prefix of server issues', () => {
    const draft = toDraft(parsed)
    const { targets } = documentFromDraft(draft)
    const issue = locateIssue(
      {
        path: ['recipe', 'phases', 3, 'steps', 0, 'settings', 'timers', 0, 'seconds'],
        code: 'x',
        message: 'm',
      },
      targets,
    )
    expect(issue).toMatchObject({ uid: 't-bake', kind: 'timer', field: 'seconds' })
    expect(
      locateIssue({ path: ['recipe', 'title'], code: 'x', message: 'm' }, targets),
    ).toMatchObject({ uid: 'recipe', field: 'title' })
  })

  it('reports semantic errors such as an unknown ingredient', () => {
    const draft = toDraft(parsed)
    draft.phases[0]!.steps[0]!.ingredients.push(newDraftStepIngredient('ghost'))
    const { doc, targets } = documentFromDraft(draft)
    const issues = validateEditorDocument(doc).map((i) => locateIssue(i, targets))
    expect(issues[0]).toMatchObject({ kind: 'stepIngredient', code: 'unknown_ingredient' })
  })
})

describe('categories, tools and nutrition', () => {
  const catId = '7f1c1d0e-3b1a-4f3e-9a55-0d1f7e9f2a13'

  it('edits them as managed draft fields', () => {
    const draft = toDraft(parsed)
    expect(draft.categories).toEqual([
      { id: null, name: 'Backen' },
      { id: null, name: 'Süßes' },
    ])
    expect(draft.tools.map((t) => [t.name, t.equipmentKey])).toEqual([
      ['Nudelholz', null],
      ['Backblech', 'oven'],
    ])
    expect(draft.nutrition.basis).toBe('per_piece')
    expect(draft.nutrition.values.energyKcal).toBe(310)
    expect(draft.extra).not.toHaveProperty('categories')
    expect(draft.extra).not.toHaveProperty('nutrition')
    // Provenance stays untouched in `extra`.
    expect(draft.extra.provenance).toEqual(parsed.provenance)
  })

  it('round-trips server references, id-only references and names', () => {
    const doc = documentFromDraft(
      toDraft({ title: 'x', categories: [{ id: catId, name: 'Suppe' }, { id: catId }, 'Neu'] }),
    ).doc
    // Duplicate ids collapse into one reference.
    expect(doc.categories).toEqual([{ id: catId, name: 'Suppe' }, 'Neu'])
  })

  it('drops blank tools, trims values and omits empty nutrition', () => {
    const draft = emptyEditorDraft('de')
    draft.title = 'x'
    draft.yield.amount = null
    draft.tools = [{ ...newDraftTool(), name: '  Spritzbeutel ', note: ' ' }, newDraftTool()]
    draft.nutrition.basis = 'per_100g'
    expect(documentFromDraft(draft).doc).toEqual({
      language: 'de',
      title: 'x',
      status: 'draft',
      tools: [{ name: 'Spritzbeutel' }],
    })
    draft.nutrition.values.fat = 3.5
    expect(documentFromDraft(draft).doc.nutrition).toEqual({ basis: 'per_100g', fat: 3.5 })
  })

  it('locates a missing tool name on the tool row', () => {
    const draft = emptyEditorDraft('de')
    draft.title = 'x'
    const tool = { ...newDraftTool(), note: 'gefettet' }
    draft.tools = [tool]
    const { doc, targets } = documentFromDraft(draft)
    const issues = validateEditorDocument(doc).map((i) => locateIssue(i, targets))
    expect(issues).toEqual([
      expect.objectContaining({ uid: tool.uid, kind: 'tool', field: 'name' }),
    ])
  })
})
