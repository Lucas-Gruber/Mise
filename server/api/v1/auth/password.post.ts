import { ChangePasswordInput } from '#shared/schemas/auth'
import { changePassword } from '../../../domain/auth/auth.service'
import { checkRateLimit } from '../../../utils/rate-limit'

/** Changes the password, revokes all sessions and starts a fresh one for this device. */
export default defineApiHandler(async (event) => {
  const actor = useActor(event)
  await checkRateLimit(`password:${actor.userId}`, 10, 15 * 60 * 1000)
  const input = await readValidated(event, ChangePasswordInput)
  const session = await changePassword(
    actor.userId,
    input.currentPassword,
    input.newPassword,
    requestMeta(event),
  )
  setSessionCookie(event, session.token, session.expiresAt)
  return { ok: true }
})
