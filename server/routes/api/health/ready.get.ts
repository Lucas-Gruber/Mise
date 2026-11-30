import { sql } from 'drizzle-orm'
import { useDb } from '../../../db/client'
import { readiness } from '../../../utils/readiness'
import { useValkey } from '../../../utils/valkey'

/**
 * Readiness probe: startup finished and the database answers. Valkey is reported but does not
 * affect readiness – while it is unreachable, rate limits fall back to per-instance counting.
 */
export default defineEventHandler(async (event) => {
  const state = readiness()
  if (!state.ready) {
    setResponseStatus(event, 503)
    return { status: 'starting', reason: state.reason }
  }
  try {
    await useDb().execute(sql`select 1`)
  } catch {
    setResponseStatus(event, 503)
    return { status: 'unavailable', reason: 'database' }
  }
  const valkey = useValkey()
  if (!valkey) return { status: 'ready' }
  const ok = await valkey.ping().then(
    () => true,
    () => false,
  )
  return { status: 'ready', valkey: ok ? 'ok' : 'unavailable' }
})
