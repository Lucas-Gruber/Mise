import { AddCookbookRecipeBody } from '#shared/schemas/recipe-api'
import { addRecipeToCookbook } from '../../../../../domain/recipes/recipe.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { recipeId, chapterId } = await readValidated(event, AddCookbookRecipeBody)
  await addRecipeToCookbook(actor, recipeId, uuidParam(event, 'id'), chapterId)
  setResponseStatus(event, 201)
  return { ok: true }
})
