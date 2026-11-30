import { z } from 'zod'
import { renameShoppingList } from '../../../../domain/shopping/shopping.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { name } = await readValidated(event, z.object({ name: z.string().trim().min(1).max(80) }))
  return renameShoppingList(actor, uuidParam(event, 'id'), name)
})
