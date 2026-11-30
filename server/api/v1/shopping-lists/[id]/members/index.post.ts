import { ShoppingMemberInput } from '#shared/schemas/shopping'
import { addShoppingListMember } from '../../../../../domain/shopping/shopping.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { identifier } = await readValidated(event, ShoppingMemberInput)
  setResponseStatus(event, 201)
  return { items: await addShoppingListMember(actor, uuidParam(event, 'id'), identifier) }
})
