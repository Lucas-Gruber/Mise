import { z } from 'zod'
import { createInvitation } from '../../../domain/auth/invitations'

const Body = z.object({
  email: z.email().max(254).nullish(),
  role: z.enum(['admin', 'user']).optional(),
  maxUses: z.number().int().min(1).max(100).optional(),
  expiresInDays: z.number().int().min(1).max(90).optional(),
})

/** Admins create server invitations; the link token is returned only once. */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const input = await readValidated(event, Body)
  const { token, id } = await createInvitation(actor, input)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseStatus(event, 201)
  return { id, token, url: `${publicBaseUrl(event)}/register?invite=${encodeURIComponent(token)}` }
})
