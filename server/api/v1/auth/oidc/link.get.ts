import type { SessionUser } from '../../../../domain/auth/sessions'
import { OidcLoginError } from '../../../../domain/auth/oidc'

/** Browser navigation from the profile: links the identity provider account to this user. */
export default defineEventHandler(async (event) => {
  const session = event.context.session as SessionUser | undefined
  if (!session) return sendRedirect(event, '/login?next=/profile', 302)
  try {
    return await redirectToOidc(event, { linkUserId: session.userId, next: '/profile' })
  } catch (error) {
    const code = error instanceof OidcLoginError ? error.code : 'unavailable'
    return sendRedirect(event, `/profile?oidcError=${code}`, 302)
  }
})
