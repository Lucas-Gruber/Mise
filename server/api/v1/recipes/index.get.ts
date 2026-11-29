import { RecipeListQuery } from '#shared/schemas/recipe-api'
import { listRecipes } from '../../../domain/recipes/recipe.service'

export default defineApiHandler(async (event) => {
  const query = parseValidated(getQuery(event), RecipeListQuery)
  return listRecipes(useActor(event), query)
})
