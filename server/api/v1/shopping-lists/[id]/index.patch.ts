import { ShoppingListNameInput } from '#shared/schemas/shopping'
import { renameShoppingList } from '../../../../domain/shopping/shopping.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { name } = await readValidated(event, ShoppingListNameInput)
  return renameShoppingList(actor, uuidParam(event, 'id'), name)
})
