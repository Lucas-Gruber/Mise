import { sql } from 'drizzle-orm'
import { useDb } from '../../../db/client'
import { readiness } from '../../../utils/readiness'

/** Readiness probe: startup finished and the database answers. */
export default defineEventHandler(async (event) => {
  const state = readiness()
  if (!state.ready) {
    setResponseStatus(event, 503)
    return { status: 'starting', reason: state.reason }
  }
  try {
    await useDb().execute(sql`select 1`)
    return { status: 'ready' }
  } catch {
    setResponseStatus(event, 503)
    return { status: 'unavailable', reason: 'database' }
  }
})
