import { CookbookPatch } from '#shared/schemas/cookbook'
import { updateCookbook } from '../../../../domain/cookbooks/cookbook.service'

export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const id = uuidParam(event, 'id')
  return updateCookbook(actor, id, await readValidated(event, CookbookPatch))
})
