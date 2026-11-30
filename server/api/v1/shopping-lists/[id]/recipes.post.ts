import { AddRecipeToListBody } from '#shared/schemas/shopping'
import { addRecipeToShoppingList } from '../../../../domain/shopping/shopping.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const input = await readValidated(event, AddRecipeToListBody)
  return addRecipeToShoppingList(actor, uuidParam(event, 'id'), input)
})
