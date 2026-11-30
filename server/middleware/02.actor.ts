import { validateSession } from '../domain/auth/sessions'
import { ACCESS_TOKEN_PREFIX, authenticateOAuthToken } from '../domain/oauth/oauth.service'
import { authenticateApiToken } from '../domain/tokens/api-tokens'
import { mcpResourceUrl } from '../utils/url'
import type { ActorContext } from '../permissions/actor'
import { SESSION_COOKIE } from '../utils/http'
import { readiness } from '../utils/readiness'

const SESSION_SCOPES: ActorContext['scopes'] = new Set(['*'])

/**
 * Resolves the caller:
 * - `Authorization: Bearer mise_pat_…` → personal access token (REST and MCP)
 * - httpOnly session cookie → browser session
 * - `Authorization: Bearer mise_oat_…` → OAuth access token, only for /mcp
 * An invalid bearer token never falls back to the session cookie.
 */
export default defineEventHandler(async (event) => {
  if (!readiness().ready) return
  const path = event.path
  if (path.startsWith('/_nuxt/') || path.startsWith('/api/health')) return
  const requestId = event.context.requestId as string

  const authorization = getRequestHeader(event, 'authorization')
  if (authorization?.toLowerCase().startsWith('bearer ')) {
    const secret = authorization.slice(7).trim()
    // OAuth access tokens are audience-bound to the MCP endpoint and accepted nowhere else.
    const actor = secret.startsWith(ACCESS_TOKEN_PREFIX)
      ? path.split('?')[0] === '/mcp'
        ? await authenticateOAuthToken(secret, mcpResourceUrl(event), requestId)
        : null
      : await authenticateApiToken(secret, requestId)
    if (actor) event.context.actor = actor
    event.context.bearerPresented = true
    return
  }

  const token = getCookie(event, SESSION_COOKIE)
  if (!token) return
  const session = await validateSession(token)
  if (!session) return

  event.context.session = session
  event.context.actor = {
    userId: session.userId,
    role: session.role,
    via: 'session',
    scopes: SESSION_SCOPES,
    credentialId: session.sessionId.slice(0, 12),
    requestId,
  } satisfies ActorContext
})
