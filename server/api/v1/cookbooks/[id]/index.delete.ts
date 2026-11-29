import { deleteCookbook } from '../../../../domain/cookbooks/cookbook.service'

export default defineApiHandler(async (event) => {
  await deleteCookbook(useActor(event), uuidParam(event, 'id'))
  setResponseStatus(event, 204)
  return null
})
