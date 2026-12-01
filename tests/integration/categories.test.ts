import postgres from 'postgres'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { closeDb } from '../../server/db/client'
import { runMigrations } from '../../server/db/migrate'
import {
  createCategory,
  deleteCategory,
  listCategories,
  updateCategory,
} from '../../server/domain/recipes/categories.service'
import { createRecipe, listRecipes } from '../../server/domain/recipes/recipe.service'
import { RecipeDocumentInput } from '../../shared/schemas/recipe'
import { setupTestDatabase } from './helpers/app'
import { createActor } from './helpers/users'

type Actor = Awaited<ReturnType<typeof createActor>>

describe('categories', () => {
  let ada: Actor, bob: Actor
  let url: string

  beforeAll(async () => {
    url = await setupTestDatabase()
    ada = await createActor('Ada')
    bob = await createActor('Bob')
  })
  afterAll(async () => {
    await closeDb()
  })

  it('provides built-in categories; re-running migrations does not duplicate them', async () => {
    const builtIn = (await listCategories(ada)).filter((c) => !c.own)
    expect(builtIn.map((c) => c.slug)).toContain('dessert')
    expect(builtIn.length).toBe(15)
    await runMigrations({ url, log: () => {} })
    const sql = postgres(url, { max: 1, onnotice: () => {} })
    const [row] = await sql`select count(*)::int as n from categories where owner_id is null`
    await sql.end()
    expect(row!.n).toBe(15)
  })

  it('manages own categories privately', async () => {
    const own = await createCategory(ada, { name: 'Omas Klassiker', icon: 'heart' })
    expect(own).toMatchObject({ own: true, slug: null, name: 'Omas Klassiker' })
    expect((await listCategories(bob)).some((c) => c.id === own.id)).toBe(false)
    await expect(createCategory(ada, { name: 'omas klassiker' })).rejects.toMatchObject({
      code: 'CONFLICT',
    })
    await expect(createCategory(ada, { name: 'Dessert' })).rejects.toMatchObject({
      code: 'CONFLICT',
    })
    await expect(updateCategory(bob, own.id, { name: 'x' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
    })
    const builtIn = (await listCategories(ada)).find((c) => c.slug === 'dessert')!
    await expect(deleteCategory(ada, builtIn.id)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    expect((await updateCategory(ada, own.id, { name: 'Familienklassiker' })).name).toBe(
      'Familienklassiker',
    )
  })

  it('assigns categories to recipes by name or id and filters by them', async () => {
    const all = await listCategories(ada)
    const dessert = all.find((c) => c.slug === 'dessert')!
    const own = all.find((c) => c.own)!
    const { recipe, warnings } = await createRecipe(
      ada,
      RecipeDocumentInput.parse({
        title: 'Mousse au Chocolat',
        status: 'published',
        categories: ['cake', { id: own.id }, 'Gibt es nicht'],
        steps: [{ id: 's', body: 'Rühren.' }],
      }),
    )
    // "cake" is a slug, not a name ("Kuchen & Torten"): names are matched, unknown ones become tags.
    expect(recipe.categories.map((c) => c.id)).toContain(own.id)
    expect(warnings.filter((w) => w.code === 'unknown_category')).toHaveLength(2)
    expect(recipe.tags).toEqual(expect.arrayContaining(['cake', 'gibt es nicht']))
    const { recipe: second } = await createRecipe(
      ada,
      RecipeDocumentInput.parse({
        title: 'Crème brûlée',
        status: 'published',
        categories: ['DESSERT'],
        steps: [{ id: 's', body: 'Backen.' }],
      }),
    )
    expect(second.categories).toEqual([{ id: dessert.id, name: 'Dessert' }])
    const filtered = await listRecipes(ada, { category: dessert.id })
    expect(filtered.items.map((r) => r.title)).toEqual(['Crème brûlée'])
    // Deleting an own category removes it from recipes, nothing else.
    await deleteCategory(ada, own.id)
    expect((await listRecipes(ada, { q: 'Mousse' })).items).toHaveLength(1)
  })
})
