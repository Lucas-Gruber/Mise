import { listInvitations } from '../../../domain/auth/invitations'

export default defineApiHandler(async (event) => ({
  items: await listInvitations(useActor(event)),
}))
