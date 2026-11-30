import type { SessionInfo } from '#shared/schemas/auth'
import type { SessionUser } from '../../../domain/auth/sessions'

export default defineApiHandler(async (event): Promise<SessionInfo> => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const session = event.context.session as SessionUser | undefined
  if (!session) return { user: null }
  return {
    user: {
      id: session.userId,
      displayName: session.displayName,
      email: session.email,
      username: session.username,
      role: session.role,
      mustChangePassword: session.mustChangePassword,
      hasPassword: session.hasPassword,
    },
  }
})
