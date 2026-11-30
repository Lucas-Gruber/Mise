import { exchangeToken } from '../../domain/oauth/oauth.service'
import { readOAuthParams, sendOAuthError } from '../../utils/oauth-http'
import { checkRateLimit } from '../../utils/rate-limit'
import { mcpResourceUrl } from '../../utils/url'

export default defineEventHandler(async (event) => {
  setResponseHeaders(event, { 'Cache-Control': 'no-store', Pragma: 'no-cache' })
  try {
    await checkRateLimit(`oauth-token:${clientIp(event) ?? 'unknown'}`, 60, 60 * 1000)
  } catch {
    setResponseStatus(event, 429)
    return { error: 'invalid_request', error_description: 'Too many requests' }
  }
  try {
    return await exchangeToken(await readOAuthParams(event), mcpResourceUrl(event))
  } catch (error) {
    return sendOAuthError(event, error)
  }
})
