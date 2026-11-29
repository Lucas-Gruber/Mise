import { recordAudit } from '../../../domain/audit/audit'
import { revokeSession } from '../../../domain/auth/sessions'
import type { SessionUser } from '../../../domain/auth/sessions'

export default defineApiHandler(async (event) => {
  const session = event.context.session as SessionUser | undefined
  if (session) {
    await revokeSession(session.sessionId)
    await recordAudit({
      action: 'auth.logout',
      result: 'success',
      actorUserId: session.userId,
      ...requestMeta(event),
    })
  }
  clearSessionCookie(event)
  return { ok: true }
})
