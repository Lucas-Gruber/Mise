import { z } from 'zod'
import { getShoppingListState } from '../../../../domain/shopping/shopping.service'

/** Full state, or only changes since `?sinceSeq=` (incl. deletions). */
export default defineApiHandler(async (event) => {
  const { sinceSeq } = parseValidated(
    getQuery(event),
    z.object({ sinceSeq: z.coerce.number().int().min(0).optional() }),
  )
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return getShoppingListState(useActor(event), uuidParam(event, 'id'), sinceSeq)
})
