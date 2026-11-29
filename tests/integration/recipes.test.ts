import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { RecipeDocumentInput } from '../../shared/schemas/recipe'
import { closeDb } from '../../server/db/client'
import { addMember, createCookbook } from '../../server/domain/cookbooks/cookbook.service'
import {
  addRecipeToCookbook,
  createRecipe,
  deleteRecipe,
  duplicateRecipe,
  getRecipe,
  getRecipeUserData,
  listCookbookRecipes,
  listRecipes,
  patchRecipe,
  removeRecipeFromCookbook,
  updateRecipe,
  updateRecipeUserData,
} from '../../server/domain/recipes/recipe.service'
import { cinnamonRolls } from '../unit/recipe/fixtures'
import { setupTestDatabase } from './helpers/app'
import { createActor } from './helpers/users'

type Actor = Awaited<ReturnType<typeof createActor>>
const UUID = /^[0-9a-f-]{36}$/

function stripMeta(doc: Awaited<ReturnType<typeof getRecipe>>) {
  const {
    permissions: _p,
    id: _i,
    ownerId: _o,
    revision: _r,
    needsReview: _n,
    totalTimeMinutes: _t,
    createdAt: _c,
    updatedAt: _u,
    duplicatedFromRecipeId: _d,
    categories,
    ...rest
  } = doc
  return RecipeDocumentInput.parse({ ...rest, categories: categories.map((c) => ({ id: c.id })) })
}

describe('recipes', () => {
  let owner: Actor, editor: Actor, viewer: Actor, stranger: Actor
  let cookbookId: string
  let recipeId: string
  const input = RecipeDocumentInput.parse(cinnamonRolls)

  beforeAll(async () => {
    await setupTestDatabase()
    owner = await createActor('Olivia')
    editor = await createActor('Emil')
    viewer = await createActor('Vera')
    stranger = await createActor('Stan')
    const cb = await createCookbook(owner, { title: 'Backen' })
    cookbookId = cb.id
    await addMember(owner, cookbookId, { identifier: editor.email, role: 'editor' })
    await addMember(owner, cookbookId, { identifier: viewer.email, role: 'viewer' })
  })
  afterAll(async () => {
    await closeDb()
  })

  it('imports a structured recipe via MCP into a cookbook', async () => {
    const res = await createRecipe(
      owner,
      input,
      { cookbookId, idempotencyKey: 'import-0001' },
      'mcp',
    )
    recipeId = res.recipe.id
    const doc = res.recipe
    expect(doc.status).toBe('draft')
    expect(doc.needsReview).toBe(true)
    expect(doc.provenance?._default).toEqual({ status: 'agent_added' })
    expect(doc.revision).toBe(1)
    expect(doc.totalTimeMinutes).toBeGreaterThan(0)

    // Local keys became UUIDs and references still resolve.
    const ingredientIds = new Set(
      doc.ingredientGroups.flatMap((g) => g.ingredients.map((i) => i.id)),
    )
    for (const id of ingredientIds) expect(id).toMatch(UUID)
    const steps = doc.phases.flatMap((p) => p.steps)
    expect(steps.length).toBeGreaterThan(0)
    for (const ref of steps.flatMap((s) => s.ingredients))
      expect(ingredientIds.has(ref.ingredientId)).toBe(true)
    const variantIds = new Set(doc.variants.map((v) => v.id))
    for (const s of steps)
      for (const o of s.overrides) expect(variantIds.has(o.variantId)).toBe(true)

    // Honest warnings: image URLs are not imported yet, unknown categories become tags.
    expect(res.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining(['image_url_not_imported', 'unknown_category']),
    )
    expect(doc.tags).toEqual(expect.arrayContaining(['hefeteig', 'backen']))
    expect((await listCookbookRecipes(owner, cookbookId)).map((r) => r.id)).toEqual([recipeId])
  })

  it('replays idempotent imports and rejects key reuse with a different body', async () => {
    const again = await createRecipe(
      owner,
      input,
      { cookbookId, idempotencyKey: 'import-0001' },
      'mcp',
    )
    expect(again.recipe.id).toBe(recipeId)
    await expect(
      createRecipe(owner, { ...input, title: 'Anders' }, { idempotencyKey: 'import-0001' }, 'mcp'),
    ).rejects.toMatchObject({ code: 'CONFLICT' })
  })

  it('detects duplicates and honours the duplicate policy', async () => {
    const skipped = await createRecipe(owner, input, { duplicatePolicy: 'skip' }, 'mcp')
    expect(skipped.skipped).toBe(true)
    expect(skipped.recipe.id).toBe(recipeId)
  })

  it('round-trips: GET → PUT keeps ids stable and bumps the revision', async () => {
    const before = await getRecipe(owner, recipeId)
    const res = await updateRecipe(owner, recipeId, stripMeta(before), { expectedRevision: 1 })
    expect(res.revision).toBe(2)
    const after = res.recipe
    expect(after.ingredientGroups.flatMap((g) => g.ingredients.map((i) => i.id))).toEqual(
      before.ingredientGroups.flatMap((g) => g.ingredients.map((i) => i.id)),
    )
    expect(after.phases.flatMap((p) => p.steps.map((s) => s.id))).toEqual(
      before.phases.flatMap((p) => p.steps.map((s) => s.id)),
    )
    expect(after.needsReview).toBe(true) // still unreviewed
  })

  it('reports lost updates as conflict', async () => {
    const doc = stripMeta(await getRecipe(owner, recipeId))
    await expect(updateRecipe(owner, recipeId, doc, { expectedRevision: 1 })).rejects.toMatchObject(
      {
        code: 'CONFLICT',
      },
    )
  })

  it('supports partial updates and review', async () => {
    const res = await patchRecipe(
      owner,
      recipeId,
      { title: 'Zimtschnecken deluxe', status: 'published' },
      { markReviewed: true },
    )
    expect(res.recipe).toMatchObject({
      title: 'Zimtschnecken deluxe',
      status: 'published',
      needsReview: false,
    })
    expect(res.recipe.provenance?._default).toBeUndefined()
  })

  it('applies sharing rules through cookbooks', async () => {
    expect((await getRecipe(editor, recipeId)).permissions).toEqual({
      edit: true,
      delete: false,
      duplicate: true,
    })
    expect((await getRecipe(viewer, recipeId)).permissions).toEqual({
      edit: false,
      delete: false,
      duplicate: true,
    })
    await expect(getRecipe(stranger, recipeId)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(patchRecipe(viewer, recipeId, { title: 'x' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(deleteRecipe(editor, recipeId)).rejects.toMatchObject({ code: 'FORBIDDEN' })
    await expect(patchRecipe(editor, recipeId, { scalingNote: 'Von Emil' })).resolves.toBeDefined()

    // Drafts in shared cookbooks are hidden from viewers.
    const draft = await createRecipe(
      owner,
      { ...input, title: 'Geheimer Entwurf', status: 'draft' },
      { cookbookId, duplicatePolicy: 'create' },
    )
    await expect(getRecipe(viewer, draft.recipe.id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect((await listCookbookRecipes(viewer, cookbookId)).map((r) => r.title)).not.toContain(
      'Geheimer Entwurf',
    )
    expect((await listCookbookRecipes(editor, cookbookId)).map((r) => r.title)).toContain(
      'Geheimer Entwurf',
    )
    expect((await listRecipes(stranger)).items).toEqual([])
  })

  it('finds recipes by title, ingredient and tag', async () => {
    for (const q of ['zimt', 'Zimtschnecken', 'hefe']) {
      const { items } = await listRecipes(owner, { q })
      expect(
        items.map((r) => r.id),
        q,
      ).toContain(recipeId)
    }
    expect((await listRecipes(owner, { q: 'lasagne' })).items).toEqual([])
    expect((await listRecipes(viewer, { q: 'zimt' })).items.map((r) => r.id)).toContain(recipeId)
  })

  it('keeps favorites, ratings and notes private per user', async () => {
    await updateRecipeUserData(viewer, recipeId, {
      favorite: true,
      rating: 5,
      personalNote: 'Mehr Zimt!',
    })
    expect(await getRecipeUserData(viewer, recipeId)).toMatchObject({
      favorite: true,
      rating: 5,
      personalNote: 'Mehr Zimt!',
    })
    expect(await getRecipeUserData(owner, recipeId)).toMatchObject({
      favorite: false,
      rating: null,
      personalNote: null,
    })
    expect((await listRecipes(viewer, { favorites: true })).items.map((r) => r.id)).toEqual([
      recipeId,
    ])
    expect((await listRecipes(owner, { favorites: true })).items).toEqual([])
    await expect(
      updateRecipeUserData(stranger, recipeId, { favorite: true }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('lets viewers duplicate instead of re-sharing', async () => {
    const own = await createCookbook(viewer, { title: 'Meins' })
    await expect(addRecipeToCookbook(viewer, recipeId, own.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    const copy = await duplicateRecipe(viewer, recipeId)
    expect(copy).toMatchObject({
      ownerId: viewer.userId,
      status: 'draft',
      duplicatedFromRecipeId: recipeId,
    })
    await addRecipeToCookbook(viewer, copy.id, own.id)
    expect((await listCookbookRecipes(viewer, own.id)).map((r) => r.id)).toEqual([copy.id])
  })

  it('removes from cookbooks and deletes (owner only)', async () => {
    await removeRecipeFromCookbook(editor, recipeId, cookbookId)
    expect((await listCookbookRecipes(owner, cookbookId)).map((r) => r.id)).not.toContain(recipeId)
    await deleteRecipe(owner, recipeId)
    await expect(getRecipe(owner, recipeId)).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('rejects inconsistent documents with precise issues', async () => {
    const bad = RecipeDocumentInput.parse({
      title: 'Kaputt',
      ingredientGroups: [
        {
          id: 'g',
          ingredients: [
            { id: 'a', name: 'Mehl', quantity: { kind: 'exact', value: 1, unit: 'g' } },
          ],
        },
      ],
      steps: [{ id: 's', body: 'Rühren', ingredients: [{ ingredientId: 'missing' }] }],
    })
    await expect(createRecipe(owner, bad)).rejects.toMatchObject({
      code: 'VALIDATION',
      details: {
        issues: expect.arrayContaining([
          expect.objectContaining({ path: expect.arrayContaining(['ingredientId']) }),
        ]),
      },
    })
  })
})
