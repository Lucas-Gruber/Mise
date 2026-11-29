import { getRecipe } from '../../../../domain/recipes/recipe.service'

export default defineApiHandler(async (event) => getRecipe(useActor(event), uuidParam(event, 'id')))
