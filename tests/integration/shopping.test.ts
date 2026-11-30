import { uuidv7 } from 'uuidv7'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { RecipeDocumentInput } from '../../shared/schemas/recipe'
import { closeDb } from '../../server/db/client'
import { createRecipe } from '../../server/domain/recipes/recipe.service'
import {
  addRecipeToShoppingList,
  addShoppingListMember,
  applyShoppingOps,
  getShoppingListState,
  listShoppingLists,
  removeShoppingListMember,
} from '../../server/domain/shopping/shopping.service'
import { setupTestDatabase } from './helpers/app'
import { createActor } from './helpers/users'

type Actor = Awaited<ReturnType<typeof createActor>>

const pancakes = RecipeDocumentInput.parse({
  title: 'Pfannkuchen',
  status: 'published',
  yield: { amount: 2, unit: 'servings' },
  ingredientGroups: [
    {
      id: 'g',
      ingredients: [
        { id: 'flour', name: 'Mehl', quantity: { kind: 'exact', value: 200, unit: 'g' } },
        { id: 'milk', name: 'Milch', quantity: { kind: 'exact', value: 300, unit: 'ml' } },
        { id: 'eggs', name: 'Eier', quantity: { kind: 'exact', value: 2, unit: null } },
        { id: 'salt', name: 'Salz', quantity: { kind: 'to_taste' } },
        {
          id: 'syrup',
          name: 'Ahornsirup',
          quantity: { kind: 'exact', value: 2, unit: 'tbsp' },
          optional: true,
        },
        { id: 'butter', name: 'Butter', quantity: { kind: 'exact', value: 20, unit: 'g' } },
        {
          id: 'oil',
          name: 'Öl',
          quantity: { kind: 'exact', value: 1, unit: 'tbsp' },
          alternativeOf: 'butter',
        },
      ],
    },
  ],
  steps: [{ id: 's', body: 'Alles verrühren und ausbacken.' }],
})

describe('shopping lists', () => {
  let ada: Actor, bob: Actor, eve: Actor
  let listId: string

  beforeAll(async () => {
    await setupTestDatabase()
    ada = await createActor('Ada')
    bob = await createActor('Bob')
    eve = await createActor('Eve')
  })
  afterAll(async () => {
    await closeDb()
  })

  it('creates a default list on first use', async () => {
    const lists = await listShoppingLists(ada)
    expect(lists).toHaveLength(1)
    expect(lists[0]).toMatchObject({ role: 'owner', shared: false, openCount: 0 })
    listId = lists[0]!.id
    expect(await listShoppingLists(ada)).toHaveLength(1)
  })

  it('applies offline operations and syncs incrementally with tombstones', async () => {
    const milkId = uuidv7()
    const breadId = uuidv7()
    const state = await applyShoppingOps(ada, listId, [
      {
        type: 'upsert',
        item: { id: milkId, name: 'Hafermilch', quantity: { kind: 'exact', value: 1, unit: 'l' } },
      },
      { type: 'upsert', item: { id: breadId, name: 'Brot' } },
    ])
    expect(state.items.map((i) => [i.name, i.category])).toEqual([
      ['Hafermilch', 'dairy'],
      ['Brot', 'bakery'],
    ])
    const seq = state.changeSeq

    const delta = await applyShoppingOps(
      ada,
      listId,
      [
        { type: 'check', id: milkId, checked: true },
        { type: 'delete', id: breadId },
      ],
      seq,
    )
    expect(delta.full).toBe(false)
    expect(delta.items.find((i) => i.id === milkId)).toMatchObject({
      checked: true,
      deleted: false,
    })
    expect(delta.items.find((i) => i.id === breadId)).toMatchObject({ deleted: true })

    const cleared = await applyShoppingOps(ada, listId, [{ type: 'clearChecked' }])
    expect(cleared.items).toEqual([])
  })

  it('adds recipes scaled, skips optional ingredients and alternatives, and merges amounts', async () => {
    const { recipe } = await createRecipe(ada, pancakes)
    const first = await addRecipeToShoppingList(ada, listId, { recipeId: recipe.id, servings: 4 })
    expect(first).toMatchObject({ added: 5, merged: 0, skipped: 2 })

    let state = await getShoppingListState(ada, listId)
    const byName = (n: string) => state.items.find((i) => i.name === n)!
    expect(byName('Mehl').quantity).toMatchObject({ kind: 'exact', value: 400, unit: 'g' })
    expect(byName('Eier').quantity).toMatchObject({ kind: 'exact', value: 4 })
    expect(byName('Mehl').sources).toEqual([{ recipeId: recipe.id, title: 'Pfannkuchen' }])
    expect(state.items.find((i) => i.name === 'Ahornsirup')).toBeUndefined()

    // A manual item stays separate; adding the recipe again merges all its amounts.
    await applyShoppingOps(ada, listId, [
      {
        type: 'upsert',
        item: { id: uuidv7(), name: 'Zucker', quantity: { kind: 'exact', value: 100, unit: 'g' } },
      },
    ])
    const second = await addRecipeToShoppingList(ada, listId, { recipeId: recipe.id })
    expect(second.merged).toBe(5)
    state = await getShoppingListState(ada, listId)
    expect(byName('Mehl').quantity).toMatchObject({ kind: 'exact', value: 600, unit: 'g' })
    expect(byName('Milch').quantity).toMatchObject({ kind: 'exact', value: 900, unit: 'ml' })
    expect(byName('Salz').quantity).toMatchObject({ kind: 'to_taste' })
    expect(state.items.filter((i) => i.name === 'Salz')).toHaveLength(1)
  })

  it('shares lists and enforces membership', async () => {
    await expect(getShoppingListState(bob, listId)).rejects.toMatchObject({ code: 'NOT_FOUND' })
    await addShoppingListMember(ada, listId, bob.email)
    const bobState = await getShoppingListState(bob, listId)
    expect(bobState.list).toMatchObject({ role: 'editor', shared: true })
    await applyShoppingOps(bob, listId, [
      { type: 'upsert', item: { id: uuidv7(), name: 'Kaffee' } },
    ])
    expect((await getShoppingListState(ada, listId)).items.map((i) => i.name)).toContain('Kaffee')
    await expect(addShoppingListMember(bob, listId, eve.email)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    })
    await removeShoppingListMember(bob, listId, bob.userId)
    await expect(getShoppingListState(bob, listId)).rejects.toMatchObject({ code: 'NOT_FOUND' })
  })

  it('never lets an operation touch items of another list', async () => {
    const [eveList] = await listShoppingLists(eve)
    const secret = uuidv7()
    await applyShoppingOps(eve, eveList!.id, [
      { type: 'upsert', item: { id: secret, name: 'Geheim' } },
    ])
    // Ada targets Eve's item id through her own list.
    await applyShoppingOps(ada, listId, [
      { type: 'upsert', item: { id: secret, name: 'Übernommen' } },
      { type: 'delete', id: secret },
    ])
    const eveState = await getShoppingListState(eve, eveList!.id)
    expect(eveState.items.map((i) => i.name)).toEqual(['Geheim'])
  })
})
