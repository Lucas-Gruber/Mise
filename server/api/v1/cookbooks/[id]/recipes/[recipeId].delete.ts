import { removeRecipeFromCookbook } from '../../../../../domain/recipes/recipe.service'

export default defineApiHandler(async (event) => {
  await removeRecipeFromCookbook(
    useActor(event),
    uuidParam(event, 'recipeId'),
    uuidParam(event, 'id'),
  )
  setResponseStatus(event, 204)
  return null
})
