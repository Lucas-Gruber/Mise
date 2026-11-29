import { RecipeWriteBody } from '#shared/schemas/recipe-api'
import { updateRecipe } from '../../../../domain/recipes/recipe.service'

/** Full replacement. Send `options.expectedRevision` (the revision you read) to detect conflicts. */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { recipe, options } = await readValidated(event, RecipeWriteBody)
  const channel = actor.via === 'session' ? 'web' : 'rest'
  return updateRecipe(actor, uuidParam(event, 'id'), recipe, options ?? {}, channel)
})
