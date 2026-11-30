import { listShoppingLists } from '../../../domain/shopping/shopping.service'

export default defineApiHandler(async (event) => ({
  items: await listShoppingLists(useActor(event)),
}))
