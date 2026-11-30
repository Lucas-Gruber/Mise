import { CreateApiTokenInput } from '#shared/schemas/tokens'
import { createApiToken } from '../../../domain/tokens/api-tokens'

/** Returns the token secret exactly once. */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  const input = await readValidated(event, CreateApiTokenInput)
  setResponseHeader(event, 'Cache-Control', 'no-store')
  setResponseStatus(event, 201)
  return createApiToken(actor, input)
})
