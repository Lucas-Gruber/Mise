import { removeShoppingListMember } from '../../../../../domain/shopping/shopping.service'

export default defineApiHandler(async (event) => {
  await removeShoppingListMember(
    useActor(event),
    uuidParam(event, 'id'),
    uuidParam(event, 'userId'),
  )
  setResponseStatus(event, 204)
  return null
})
