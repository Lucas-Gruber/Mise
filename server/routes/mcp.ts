import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import pkg from '../../package.json'
import { createMcpServer } from '../mcp/server'
import type { ActorContext } from '../permissions/actor'
import { checkRateLimit } from '../utils/rate-limit'

/**
 * Remote MCP endpoint (Streamable HTTP, stateless): each request gets a fresh server bound to the
 * authenticated actor, so any replica can serve any request without shared session state.
 */
export default defineEventHandler(async (event) => {
  const actor = event.context.actor as ActorContext | undefined
  if (!actor || actor.via === 'session') {
    // Browser sessions are not accepted (CSRF); clients must present a bearer token.
    const resourceMetadata = `${publicBaseUrl(event)}/.well-known/oauth-protected-resource`
    setResponseHeader(
      event,
      'WWW-Authenticate',
      `Bearer resource_metadata="${resourceMetadata}"${event.context.bearerPresented ? ', error="invalid_token"' : ''}`,
    )
    setResponseStatus(event, 401)
    return { error: 'unauthorized', message: 'A valid bearer token is required' }
  }

  try {
    await checkRateLimit(`mcp:${actor.userId}`, 120, 60_000)
  } catch {
    setResponseHeader(event, 'Retry-After', 60)
    setResponseStatus(event, 429)
    return { error: 'rate_limited', message: 'Too many requests' }
  }

  const server = createMcpServer(actor, pkg.version, publicBaseUrl(event))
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
