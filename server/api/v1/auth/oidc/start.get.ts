import { OidcLoginError } from '../../../../domain/auth/oidc'

/** Browser navigation: starts the single sign-on and redirects to the identity provider. */
export default defineEventHandler(async (event) => {
  try {
    await checkRateLimit(`oidc-start:${clientIp(event) ?? 'unknown'}`, 30, 60_000)
    return await redirectToOidc(event, { next: getQuery(event).next })
  } catch (error) {
    const code = error instanceof OidcLoginError ? error.code : 'unavailable'
    return sendRedirect(event, `/login?error=oidc_${code}`, 302)
  }
})
