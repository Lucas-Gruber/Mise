import { listRecipeCookbooks } from '../../../../domain/recipes/recipe.service'

export default defineApiHandler(async (event) => ({
  items: await listRecipeCookbooks(useActor(event), uuidParam(event, 'id')),
}))
