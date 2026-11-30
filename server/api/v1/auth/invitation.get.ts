import { checkInvitation } from '../../../domain/auth/invitations'
import { checkRateLimit } from '../../../utils/rate-limit'

/** Public: is this invitation link still valid? */
export default defineApiHandler(async (event) => {
  await checkRateLimit(`invite-check:${clientIp(event) ?? 'unknown'}`, 30, 60 * 1000)
  const token = getQuery(event).token
  if (typeof token !== 'string' || token.length > 200) return { valid: false }
  return checkInvitation(token)
})
