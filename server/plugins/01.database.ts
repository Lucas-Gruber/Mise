import { useMiseConfig } from '../config'
import { closeDb } from '../db/client'
import { closeValkey } from '../utils/valkey'
import { runMigrations } from '../db/migrate'
import { markNotReady, markReady, readiness } from '../utils/readiness'

/**
 * Validates configuration and applies pending migrations at startup (MISE_MIGRATIONS=auto,
 * default). With MISE_MIGRATIONS=skip migrations run separately, e.g. as a Helm pre-upgrade job;
 * both may run concurrently thanks to the advisory lock.
 *
 * Until startup has finished, requests (except health probes) receive 503 so orchestrators keep
 * the instance out of rotation. A failed migration terminates the process.
 */
export default defineNitroPlugin((nitroApp) => {
  if (import.meta.prerender) return

  nitroApp.hooks.hook('request', (event) => {
    if (readiness().ready) return
    const path = event.path
    if (path.startsWith('/api/health')) return
    throw createError({ statusCode: 503, statusMessage: 'Mise is starting' })
  })

  nitroApp.hooks.hook('close', async () => {
    await closeDb()
    await closeValkey()
  })

  const startup = async () => {
    const config = useMiseConfig()
    if (config.migrations === 'auto') {
      markNotReady('migrating')
      await runMigrations({
        url: config.databaseMigrationUrl ?? config.databaseUrl,
        lockTimeoutMs: config.migrationLockTimeoutMs,
      })
    }
    markReady()
  }

  startup().catch((error: unknown) => {
    console.error('[mise] Startup failed:', error instanceof Error ? error.message : error)
    process.exit(1)
  })
})
