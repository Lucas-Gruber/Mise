/**
 * CORS for the protocol endpoints used by browser-based MCP clients (no cookies are accepted
 * there, so allowing any origin does not expose ambient credentials).
 */
const PUBLIC_PATHS = [/^\/\.well-known\/oauth-/, /^\/oauth\/(token|register|revoke)$/, /^\/mcp$/]

export default defineEventHandler((event) => {
  const path = event.path.split('?')[0]!
  if (!PUBLIC_PATHS.some((re) => re.test(path))) return
  setResponseHeaders(event, {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Authorization, Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID',
    'Access-Control-Expose-Headers': 'WWW-Authenticate, Mcp-Session-Id',
    'Access-Control-Max-Age': '86400',
  })
  if (event.method === 'OPTIONS') {
    setResponseStatus(event, 204)
    return ''
  }
})
