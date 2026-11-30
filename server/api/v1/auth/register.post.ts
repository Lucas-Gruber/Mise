import { RegisterInput } from '#shared/schemas/auth'
import { register } from '../../../domain/auth/auth.service'
import { checkRateLimit } from '../../../utils/rate-limit'

export default defineApiHandler(async (event) => {
  await checkRateLimit(`register:${clientIp(event) ?? 'unknown'}`, 10, 60 * 60 * 1000)
  const input = await readValidated(event, RegisterInput)
  const { user, session } = await register(input, requestMeta(event))
  setSessionCookie(event, session.token, session.expiresAt)
  setResponseStatus(event, 201)
  return { user: { id: user.id, displayName: user.displayName, role: user.role } }
})
