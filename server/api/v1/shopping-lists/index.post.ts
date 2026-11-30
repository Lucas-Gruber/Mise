import { z } from 'zod'
import { createShoppingList } from '../../../domain/shopping/shopping.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { name } = await readValidated(event, z.object({ name: z.string().trim().min(1).max(80) }))
  setResponseStatus(event, 201)
  return createShoppingList(actor, name)
})
