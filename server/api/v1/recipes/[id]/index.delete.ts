import { deleteRecipe } from '../../../../domain/recipes/recipe.service'

export default defineApiHandler(async (event) => {
  await deleteRecipe(useActor(event), uuidParam(event, 'id'))
  setResponseStatus(event, 204)
  return null
})
