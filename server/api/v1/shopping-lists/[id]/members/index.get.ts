import { listShoppingListMembers } from '../../../../../domain/shopping/shopping.service'

export default defineApiHandler(async (event) => ({
  items: await listShoppingListMembers(useActor(event), uuidParam(event, 'id')),
}))
