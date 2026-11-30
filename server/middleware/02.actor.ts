import { validateSession } from '../domain/auth/sessions'
import { authenticateApiToken } from '../domain/tokens/api-tokens'
import type { ActorContext } from '../permissions/actor'
import { SESSION_COOKIE } from '../utils/http'
import { readiness } from '../utils/readiness'

const SESSION_SCOPES: ActorContext['scopes'] = new Set(['*'])

/**
 * Resolves the caller:
 * - `Authorization: Bearer mise_pat_…` → personal access token (REST and MCP)
 * - httpOnly session cookie → browser session
 * OAuth access tokens for MCP clients are resolved by the MCP/OAuth layer.
 * An invalid bearer token never falls back to the session cookie.
 */
export default defineEventHandler(async (event) => {
  if (!readiness().ready) return
  const path = event.path
  if (path.startsWith('/_nuxt/') || path.startsWith('/api/health')) return
  const requestId = event.context.requestId as string

  const authorization = getRequestHeader(event, 'authorization')
  if (authorization?.toLowerCase().startsWith('bearer ')) {
    const actor = await authenticateApiToken(authorization.slice(7).trim(), requestId)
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
