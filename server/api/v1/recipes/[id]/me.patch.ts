import { RecipeUserDataPatch } from '#shared/schemas/recipe-api'
import { updateRecipeUserData } from '../../../../domain/recipes/recipe.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const patch = await readValidated(event, RecipeUserDataPatch)
  return updateRecipeUserData(actor, uuidParam(event, 'id'), patch)
})
