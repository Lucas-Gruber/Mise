import { runMigrations } from '../../../server/db/migrate'
import { resetDatabase, testDatabaseUrl } from './db'

/** Prepares a fresh, migrated test database and points the Mise config at it. */
export async function setupTestDatabase(env: Record<string, string> = {}) {
  const url = testDatabaseUrl()
  process.env.DATABASE_URL = url
  Object.assign(process.env, env)
  await resetDatabase(url)
  await runMigrations({ url, log: () => {} })
  return url
}

export const meta = { requestId: 'test-request', ipPrefix: '127.0.0.0/24', userAgent: 'vitest' }
