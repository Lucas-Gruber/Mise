import type { SessionUser } from '../domain/auth/sessions'

/** Requests a session may still make while a password change is required. */
const ALLOWED = new Set([
  '/api/v1/auth/session',
  '/api/v1/auth/config',
  '/api/v1/auth/password',
  '/api/v1/auth/logout',
])

/**
 * After an administrative password reset (admin CLI) the temporary password only allows
 * changing it. Enforced on the server so it cannot be bypassed by calling the API directly.
 */
export default defineEventHandler((event) => {
  const session = event.context.session as SessionUser | undefined
  if (!session?.mustChangePassword) return
  const path = event.path.split('?')[0]!
  if (!path.startsWith('/api/') || path.startsWith('/api/health') || ALLOWED.has(path)) return
  throw createError({
    statusCode: 403,
    statusMessage: 'FORBIDDEN',
    message: 'Please choose a new password first',
    data: {
      error: {
        code: 'FORBIDDEN',
        message: 'Please choose a new password first',
        reason: 'password_change_required',
      },
    },
  })
})
