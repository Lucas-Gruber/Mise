import type { H3Event } from 'h3'
import { useMiseConfig } from '../config'

/** Public base URL of this instance (configured, or derived from the request). */
export function publicBaseUrl(event: H3Event) {
  const config = useMiseConfig()
  if (config.publicUrl) return config.publicUrl.replace(/\/$/, '')
  const trust = config.trustProxy
  return `${getRequestProtocol(event, { xForwardedProto: trust })}://${getRequestHost(event, { xForwardedHost: trust })}`
}

/** The protected MCP resource identifier (RFC 8707 / RFC 9728). */
export const mcpResourceUrl = (event: H3Event) => `${publicBaseUrl(event)}/mcp`
