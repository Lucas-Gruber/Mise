import { CookbookInput } from '#shared/schemas/cookbook'
import { createCookbook } from '../../../domain/cookbooks/cookbook.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const input = await readValidated(event, CookbookInput)
  setResponseStatus(event, 201)
  return createCookbook(actor, input)
})
