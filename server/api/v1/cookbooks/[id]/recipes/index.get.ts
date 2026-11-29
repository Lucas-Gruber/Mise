import { listCookbookRecipes } from '../../../../../domain/recipes/recipe.service'

export default defineApiHandler(async (event) => ({
  items: await listCookbookRecipes(useActor(event), uuidParam(event, 'id')),
}))
