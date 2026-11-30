import { z } from 'zod'
import { addShoppingListMember } from '../../../../../domain/shopping/shopping.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { identifier } = await readValidated(
    event,
    z.object({ identifier: z.string().trim().min(1).max(254) }),
  )
  setResponseStatus(event, 201)
  return { items: await addShoppingListMember(actor, uuidParam(event, 'id'), identifier) }
})
