import { revokeToken } from '../../domain/oauth/oauth.service'
import { readOAuthParams } from '../../utils/oauth-http'

/** RFC 7009 token revocation. */
export default defineEventHandler(async (event) => {
  const params = await readOAuthParams(event)
  await revokeToken(params.token)
  setResponseStatus(event, 200)
  return {}
})
