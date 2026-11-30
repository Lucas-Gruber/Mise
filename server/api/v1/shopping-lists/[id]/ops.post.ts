import { ShoppingOpsBody } from '#shared/schemas/shopping'
import { applyShoppingOps } from '../../../../domain/shopping/shopping.service'

/** Applies queued (possibly offline) operations and returns changes since `sinceSeq`. */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const { ops, sinceSeq } = await readValidated(event, ShoppingOpsBody)
  return applyShoppingOps(actor, uuidParam(event, 'id'), ops, sinceSeq)
})
