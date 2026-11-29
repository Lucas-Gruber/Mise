import { removeMember } from '../../../../../domain/cookbooks/cookbook.service'

/** Removes a member (owner) or leaves the cookbook (member removing themselves). */
export default defineApiHandler(async (event) => {
  await removeMember(useActor(event), uuidParam(event, 'id'), uuidParam(event, 'userId'))
  setResponseStatus(event, 204)
  return null
})
