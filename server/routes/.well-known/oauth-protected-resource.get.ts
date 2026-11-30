import { protectedResourceMetadata } from '../../utils/oauth-metadata'

/** RFC 9728 protected resource metadata for the MCP endpoint. */
export default defineEventHandler((event) => protectedResourceMetadata(event))
