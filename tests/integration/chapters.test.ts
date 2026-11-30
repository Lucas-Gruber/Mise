import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb } from '../../server/db/client'
import {
  createChapter,
  deleteChapter,
  listChapters,
  moveCookbookRecipe,
  updateChapter,
} from '../../server/domain/cookbooks/chapters.service'
import { addMember, createCookbook } from '../../server/domain/cookbooks/cookbook.service'
import {
  addRecipeToCookbook,
  createRecipe,
  listCookbookRecipes,
} from '../../server/domain/recipes/recipe.service'
import { RecipeDocumentInput } from '../../shared/schemas/recipe'
import { setupTestDatabase } from './helpers/app'
import { createActor } from './helpers/users'

type Actor = Awaited<ReturnType<typeof createActor>>
const doc = (title: string) =>
  RecipeDocumentInput.parse({ title, status: 'published', steps: [{ id: 's', body: 'x' }] })

describe('cookbook chapters and manual order', () => {
  let owner: Actor, editor: Actor, viewer: Actor, stranger: Actor
  let cookbookId: string
  const ids: Record<string, string> = {}

  beforeAll(async () => {
    await setupTestDatabase()
    owner = await createActor('Olli')
    editor = await createActor('Edith')
    viewer = await createActor('Vik')
    stranger = await createActor('Sven')
    cookbookId = (await createCookbook(owner, { title: 'Familie' })).id
    await addMember(owner, cookbookId, { identifier: editor.email, role: 'editor' })
    await addMember(owner, cookbookId, { identifier: viewer.email, role: 'viewer' })
    for (const title of ['Suppe', 'Salat', 'Kuchen', 'Plätzchen']) {
      ids[title] = (await createRecipe(owner, doc(title))).recipe.id
      await addRecipeToCookbook(owner, ids[title]!, cookbookId)
    }
  })
  afterAll(async () => {
    await closeDb()
  })

  const order = async () =>
    (await listCookbookRecipes(owner, cookbookId)).map((r) => [r.title, r.chapterId])

  it('creates, renames and reorders chapters', async () => {
    const starters = await createChapter(editor, cookbookId, { title: 'Vorspeisen' })
    const baking = await createChapter(owner, cookbookId, { title: 'Backen' })
    ids.starters = starters.id
    ids.baking = baking.id
    expect((await listChapters(viewer, cookbookId)).map((c) => c.title)).toEqual([
      'Vorspeisen',
      'Backen',
    ])
    await updateChapter(owner, cookbookId, baking.id, { title: 'Backen & Süßes', after: null })
    expect((await listChapters(owner, cookbookId)).map((c) => c.title)).toEqual([
      'Backen & Süßes',
      'Vorspeisen',
    ])
    await updateChapter(owner, cookbookId, baking.id, { after: starters.id })
    expect((await listChapters(owner, cookbookId)).map((c) => c.id)).toEqual([
      starters.id,
      baking.id,
    ])
  })

  it('moves recipes into chapters and to manual positions', async () => {
    await moveCookbookRecipe(editor, cookbookId, ids.Suppe!, { chapterId: ids.starters })
    await moveCookbookRecipe(editor, cookbookId, ids.Salat!, {
      chapterId: ids.starters,
      after: null,
    })
    await moveCookbookRecipe(owner, cookbookId, ids.Kuchen!, { chapterId: ids.baking })
    await moveCookbookRecipe(owner, cookbookId, ids['Plätzchen']!, {
      chapterId: ids.baking,
      before: ids.Kuchen,
    })
    const rows = await order()
    expect(rows.filter(([, c]) => c === ids.starters).map(([t]) => t)).toEqual(['Salat', 'Suppe'])
    expect(rows.filter(([, c]) => c === ids.baking).map(([t]) => t)).toEqual([
      'Plätzchen',
      'Kuchen',
    ])
    expect((await listChapters(owner, cookbookId)).map((c) => c.recipeCount)).toEqual([2, 2])
    // Reorder within a chapter.
    await moveCookbookRecipe(owner, cookbookId, ids.Salat!, { after: ids.Suppe })
    expect((await order()).filter(([, c]) => c === ids.starters).map(([t]) => t)).toEqual([
      'Suppe',
      'Salat',
    ])
  })

  it('enforces permissions and rejects foreign chapters', async () => {
    await expect(createChapter(viewer, cookbookId, { title: 'x' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await expect(listChapters(stranger, cookbookId)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(
      moveCookbookRecipe(viewer, cookbookId, ids.Suppe!, { chapterId: null }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' })
    const other = await createCookbook(owner, { title: 'Anderes' })
    const foreign = await createChapter(owner, other.id, { title: 'Fremd' })
    await expect(
      moveCookbookRecipe(owner, cookbookId, ids.Suppe!, { chapterId: foreign.id }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(
      updateChapter(owner, cookbookId, foreign.id, { title: 'gekapert' }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await expect(
      moveCookbookRecipe(owner, cookbookId, ids.Suppe!, { before: ids.Kuchen }),
    ).rejects.toMatchObject({ code: 'VALIDATION' })
  })

  it('keeps recipes when a chapter is deleted', async () => {
    await deleteChapter(owner, cookbookId, ids.baking!)
    const rows = await order()
    expect(rows).toHaveLength(4)
    expect(
      rows
        .filter(([, c]) => c === null)
        .map(([t]) => t)
        .sort(),
    ).toEqual(['Kuchen', 'Plätzchen'])
    expect((await listChapters(owner, cookbookId)).map((c) => c.title)).toEqual(['Vorspeisen'])
    await expect(deleteChapter(owner, cookbookId, ids.baking!)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
  })

  it('adds recipes directly into a chapter', async () => {
    const id = (await createRecipe(owner, doc('Bruschetta'))).recipe.id
    await addRecipeToCookbook(owner, id, cookbookId, ids.starters)
    const rows = await order()
    expect(rows.filter(([, c]) => c === ids.starters).map(([t]) => t)).toEqual([
      'Suppe',
      'Salat',
      'Bruschetta',
    ])
  })
})
