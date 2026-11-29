import { getRecipeUserData } from '../../../../domain/recipes/recipe.service'

/** The actor's private data for this recipe (favorite, rating, note, history). */
export default defineApiHandler(async (event) =>
  getRecipeUserData(useActor(event), uuidParam(event, 'id')),
)
