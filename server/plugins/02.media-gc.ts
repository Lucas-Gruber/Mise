import { collectUnreferencedMedia } from '../domain/media/media.service'
import { readiness } from '../utils/readiness'

const INTERVAL_MS = 6 * 60 * 60 * 1000
const FIRST_RUN_MS = 10 * 60 * 1000

/**
 * Periodically removes uploads that were never attached (or were detached) for more than 24 h.
 * Safe with several replicas: deletion re-checks references atomically and is idempotent.
 */
export default defineNitroPlugin((nitroApp) => {
  if (import.meta.prerender || process.env.MISE_MEDIA_GC === 'false') return
  const run = async () => {
    if (!readiness().ready) return
    try {
      const removed = await collectUnreferencedMedia(24)
      if (removed) console.info(`[mise:media] removed ${removed} unreferenced media object(s)`)
    } catch (error) {
      console.error('[mise:media] cleanup failed:', (error as Error).message)
    }
  }
  const first = setTimeout(run, FIRST_RUN_MS)
  const interval = setInterval(run, INTERVAL_MS)
  first.unref()
  interval.unref()
  nitroApp.hooks.hook('close', () => {
    clearTimeout(first)
    clearInterval(interval)
  })
})
