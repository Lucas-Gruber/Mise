import { revokeInvitation } from '../../../domain/auth/invitations'

export default defineApiHandler(async (event) => {
  await revokeInvitation(useActor(event), uuidParam(event, 'id'))
  setResponseStatus(event, 204)
  return null
})
