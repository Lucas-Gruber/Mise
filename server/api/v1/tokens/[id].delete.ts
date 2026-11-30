import { revokeApiToken } from '../../../domain/tokens/api-tokens'

export default defineApiHandler(async (event) => {
  await revokeApiToken(useActor(event), uuidParam(event, 'id'))
  setResponseStatus(event, 204)
  return null
})
