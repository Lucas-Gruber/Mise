import { ShoppingListNameInput } from '#shared/schemas/shopping'
import { createShoppingList } from '../../../domain/shopping/shopping.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { name } = await readValidated(event, ShoppingListNameInput)
  setResponseStatus(event, 201)
  return createShoppingList(actor, name)
})
