import { useMiseConfig } from '../config'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * CSRF protection for cookie-authenticated requests: state-changing requests to the API must
 * carry an Origin (or Referer) matching this server. SameSite=Lax cookies are the first line of
 * defence; this check closes the remaining gaps. Bearer-token requests carry no ambient
 * credentials and are exempt.
 */
export default defineEventHandler((event) => {
  if (SAFE_METHODS.has(event.method)) return
  if (!event.path.startsWith('/api/')) return
  if (getRequestHeader(event, 'authorization')?.toLowerCase().startsWith('bearer ')) return

  const origin =
    getRequestHeader(event, 'origin') ?? refererOrigin(getRequestHeader(event, 'referer'))
  if (!origin) throw forbiddenOrigin()

  const allowed = new Set<string>()
  const publicUrl = useMiseConfig().publicUrl
  if (publicUrl) allowed.add(new URL(publicUrl).origin)
  const host = getRequestHost(event, { xForwardedHost: useMiseConfig().trustProxy })
  const proto = getRequestProtocol(event, { xForwardedProto: useMiseConfig().trustProxy })
  allowed.add(`${proto}://${host}`)

  if (!allowed.has(origin)) throw forbiddenOrigin()
})

function refererOrigin(referer: string | undefined) {
  if (!referer) return undefined
  try {
    return new URL(referer).origin
  } catch {
    return undefined
  }
}

function forbiddenOrigin() {
  return createError({
    statusCode: 403,
    statusMessage: 'FORBIDDEN',
    data: { error: { code: 'CSRF', message: 'Cross-site request rejected' } },
  })
}
