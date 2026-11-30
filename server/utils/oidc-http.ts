import type { H3Event } from 'h3'
import { startOidcLogin } from '../domain/auth/oidc'

export const OIDC_STATE_COOKIE = 'mise_oidc_state'

export const oidcRedirectUri = (event: H3Event) =>
  `${publicBaseUrl(event)}/api/v1/auth/oidc/callback`

/** Starts an OIDC flow and redirects the browser to the identity provider. */
export async function redirectToOidc(
  event: H3Event,
  options: { next?: unknown; linkUserId?: string },
) {
  const { url, state } = await startOidcLogin({ redirectUri: oidcRedirectUri(event), ...options })
  // Binds the flow to this browser (login CSRF protection); sent back on the top-level redirect.
  setCookie(event, OIDC_STATE_COOKIE, state, {
    httpOnly: true,
    secure: isSecureRequest(event),
    sameSite: 'lax',
    path: '/api/v1/auth/oidc',
    maxAge: 600,
  })
  return sendRedirect(event, url, 302)
}
