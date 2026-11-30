import { LoginInput } from '#shared/schemas/auth'
import { login } from '../../../domain/auth/auth.service'
import { checkRateLimit } from '../../../utils/rate-limit'

export default defineApiHandler(async (event) => {
  const input = await readValidated(event, LoginInput)
  const ip = clientIp(event) ?? 'unknown'
  // Per IP and per account, to slow down both spraying and targeted guessing.
  await checkRateLimit(`login-ip:${ip}`, 30, 15 * 60 * 1000)
  await checkRateLimit(`login-id:${input.identifier.toLowerCase()}`, 10, 15 * 60 * 1000)
  const { session } = await login(input, requestMeta(event))
  setSessionCookie(event, session.token, session.expiresAt)
  return { ok: true }
})
