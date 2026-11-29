import { RecipePatchBody } from '#shared/schemas/recipe-api'
import { patchRecipe } from '../../../../domain/recipes/recipe.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { patch, options } = await readValidated(event, RecipePatchBody)
  const channel = actor.via === 'session' ? 'web' : 'rest'
  return patchRecipe(actor, uuidParam(event, 'id'), patch, options ?? {}, channel)
})
