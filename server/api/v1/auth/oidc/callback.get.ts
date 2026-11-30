import type { SessionUser } from '../../../../domain/auth/sessions'
import { finishOidcLogin, OidcLoginError } from '../../../../domain/auth/oidc'

/** Redirect target registered at the identity provider: …/api/v1/auth/oidc/callback */
export default defineEventHandler(async (event) => {
  const cookieState = getCookie(event, OIDC_STATE_COOKIE)
  deleteCookie(event, OIDC_STATE_COOKIE, { path: '/api/v1/auth/oidc' })
  const session = event.context.session as SessionUser | undefined
  // The provider redirects to the public URL; rebuild it for the code exchange.
  const currentUrl = new URL(event.path, publicBaseUrl(event))
  try {
    await checkRateLimit(`oidc-callback:${clientIp(event) ?? 'unknown'}`, 30, 60_000)
    const result = await finishOidcLogin({
      currentUrl,
      cookieState,
      sessionUserId: session?.userId,
      meta: requestMeta(event),
    })
    if (result.session) setSessionCookie(event, result.session.token, result.session.expiresAt)
    return sendRedirect(event, result.redirectTo, 302)
  } catch (error) {
    const code = error instanceof OidcLoginError ? error.code : 'failed'
    if (!(error instanceof OidcLoginError)) console.error('[mise:oidc]', error)
    const linking = Boolean(session)
    return sendRedirect(
      event,
      linking ? `/profile?oidcError=${code}` : `/login?error=oidc_${code}`,
      302,
    )
  }
})
