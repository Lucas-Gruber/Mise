import { AddToListBody } from '#shared/schemas/shopping'
import { addRecipesToShoppingList } from '../../../../domain/shopping/shopping.service'

/** One recipe (`{ recipeId, servings }`) or several (`{ recipes: [...] }`); equal ingredients add up. */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const input = await readValidated(event, AddToListBody)
  const recipes = 'recipes' in input ? input.recipes : [input]
  return addRecipesToShoppingList(actor, uuidParam(event, 'id'), recipes)
})
