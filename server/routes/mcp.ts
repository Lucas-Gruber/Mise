import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import pkg from '../../package.json'
import { useMiseConfig } from '../config'
import { createMcpServer } from '../mcp/server'
import type { ActorContext } from '../permissions/actor'
import { checkRateLimit } from '../utils/rate-limit'

/** Public base URL of this instance (configured, or derived from the request). */
export function baseUrl(event: Parameters<typeof getRequestHost>[0]) {
  const configured = useMiseConfig().publicUrl
  if (configured) return configured.replace(/\/$/, '')
  const trust = useMiseConfig().trustProxy
  return `${getRequestProtocol(event, { xForwardedProto: trust })}://${getRequestHost(event, { xForwardedHost: trust })}`
}

/**
 * Remote MCP endpoint (Streamable HTTP, stateless): each request gets a fresh server bound to the
 * authenticated actor, so any replica can serve any request without shared session state.
 */
export default defineEventHandler(async (event) => {
  const actor = event.context.actor as ActorContext | undefined
  if (!actor || actor.via === 'session') {
    // Browser sessions are not accepted (CSRF); clients must present a bearer token.
    const resourceMetadata = `${baseUrl(event)}/.well-known/oauth-protected-resource`
    setResponseHeader(
      event,
      'WWW-Authenticate',
      `Bearer resource_metadata="${resourceMetadata}"${event.context.bearerPresented ? ', error="invalid_token"' : ''}`,
    )
    setResponseStatus(event, 401)
    return { error: 'unauthorized', message: 'A valid bearer token is required' }
  }

  try {
    checkRateLimit(`mcp:${actor.userId}`, 120, 60_000)
  } catch {
    setResponseHeader(event, 'Retry-After', 60)
    setResponseStatus(event, 429)
    return { error: 'rate_limited', message: 'Too many requests' }
  }

  const server = createMcpServer(actor, pkg.version)
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  await server.connect(transport)
  try {
    return await transport.handleRequest(toWebRequest(event))
  } finally {
    await server.close().catch(() => {})
  }
})
