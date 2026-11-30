import { protectedResourceMetadata } from '../../../utils/oauth-metadata'

/** Path-suffixed variant (RFC 9728 §3.1) for the resource /mcp. */
export default defineEventHandler((event) => protectedResourceMetadata(event))
