import { CreateInvitationInput } from '#shared/schemas/auth'
import { createInvitation } from '../../../domain/auth/invitations'

/** Admins create server invitations; the link token is returned only once. */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const input = await readValidated(event, CreateInvitationInput)
  const { token, id } = await createInvitation(actor, input)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseStatus(event, 201)
  return { id, token, url: `${publicBaseUrl(event)}/register?invite=${encodeURIComponent(token)}` }
})
