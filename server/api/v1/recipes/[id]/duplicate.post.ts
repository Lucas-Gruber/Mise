import { duplicateRecipe } from '../../../../domain/recipes/recipe.service'

export default defineApiHandler(async (event) => {
  const recipe = await duplicateRecipe(useActor(event), uuidParam(event, 'id'))
  setResponseStatus(event, 201)
  return recipe
})
