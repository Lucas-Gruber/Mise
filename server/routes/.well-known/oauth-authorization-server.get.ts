import { authorizationServerMetadata } from '../../utils/oauth-metadata'

/** RFC 8414 authorization server metadata. */
export default defineEventHandler((event) => authorizationServerMetadata(event))
