import { validateSession } from '../domain/auth/sessions'
import type { ActorContext } from '../permissions/actor'
import { SESSION_COOKIE } from '../utils/http'
import { readiness } from '../utils/readiness'

const SESSION_SCOPES: ActorContext['scopes'] = new Set(['*'])

/**
 * Resolves the caller. Browser sessions authenticate via the httpOnly session cookie.
 * API tokens and OAuth bearer tokens are added with the REST/MCP integrations.
 */
export default defineEventHandler(async (event) => {
  if (!readiness().ready) return
  const path = event.path
  if (path.startsWith('/_nuxt/') || path.startsWith('/api/health')) return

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
    requestId: event.context.requestId as string,
  } satisfies ActorContext
})
