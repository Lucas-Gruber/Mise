import { registerClient } from '../../domain/oauth/oauth.service'
import { sendOAuthError } from '../../utils/oauth-http'
import { checkRateLimit } from '../../utils/rate-limit'

/** RFC 7591 Dynamic Client Registration (open, as required by MCP clients like ChatGPT). */
export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  try {
    await checkRateLimit(`oauth-register:${clientIp(event) ?? 'unknown'}`, 20, 60 * 60 * 1000)
  } catch {
    setResponseStatus(event, 429)
    return { error: 'invalid_request', error_description: 'Too many registrations' }
  }
  try {
    const body = ((await readBody(event).catch(() => ({}))) ?? {}) as Record<string, unknown>
    const result = await registerClient(body)
    setResponseStatus(event, 201)
    return result
  } catch (error) {
    return sendOAuthError(event, error)
  }
})
