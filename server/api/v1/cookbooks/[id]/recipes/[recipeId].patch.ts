import { CookbookRecipeMove } from '#shared/schemas/cookbook'
import { moveCookbookRecipe } from '../../../../../domain/cookbooks/chapters.service'

/** Move a recipe to a chapter (`chapterId`, null = none) and/or position (`before` / `after`). */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const move = await readValidated(event, CookbookRecipeMove)
  await moveCookbookRecipe(actor, uuidParam(event, 'id'), uuidParam(event, 'recipeId'), move)
  return { ok: true as const }
})
