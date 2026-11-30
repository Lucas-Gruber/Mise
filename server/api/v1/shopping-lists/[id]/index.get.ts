import { ShoppingListStateQuery } from '#shared/schemas/shopping'
import { getShoppingListState } from '../../../../domain/shopping/shopping.service'

/** Full state, or only changes since `?sinceSeq=` (incl. deletions). */
export default defineApiHandler(async (event) => {
  const { sinceSeq } = parseValidated(getQuery(event), ShoppingListStateQuery)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return getShoppingListState(useActor(event), uuidParam(event, 'id'), sinceSeq)
})
