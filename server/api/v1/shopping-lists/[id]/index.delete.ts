import { deleteShoppingList } from '../../../../domain/shopping/shopping.service'

export default defineApiHandler(async (event) => {
  await deleteShoppingList(useActor(event), uuidParam(event, 'id'))
  setResponseStatus(event, 204)
  return null
})
