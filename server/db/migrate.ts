/**
 * Database migration runner, safe for multiple concurrent Mise replicas.
 *
 * A session-level Postgres advisory lock serialises migration runs: the first replica applies
 * pending migrations, all others wait for the lock, find nothing left to do and continue. If the
 * process dies, Postgres releases the lock automatically.
 *
 * This file intentionally has no relative imports so it can run standalone:
 *   node server/db/migrate.ts            (Node >= 22.18 strips types natively)
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { drizzle } from 'drizzle-orm/postgres-js'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import postgres from 'postgres'

const LOCK_KEY = 0x4d495345 // "MISE"

export interface MigrateOptions {
  url: string
  migrationsFolder?: string
  lockTimeoutMs?: number
  log?: (message: string) => void
}

export function resolveMigrationsFolder(explicit?: string): string {
  const candidates = [
    explicit,
    process.env.MISE_MIGRATIONS_DIR,
    // Production bundle: .output/server/index.mjs → .output/server/migrations
    process.argv[1] ? join(dirname(resolve(process.argv[1])), 'migrations') : undefined,
    join(process.cwd(), 'server/db/migrations'),
    join(process.cwd(), '.output/server/migrations'),
    join(process.cwd(), 'server/migrations'),
  ].filter((c): c is string => Boolean(c))
  for (const candidate of candidates) {
    if (existsSync(join(candidate, 'meta/_journal.json'))) return resolve(candidate)
  }
  throw new Error(`Migrations folder not found (tried: ${candidates.join(', ')})`)
}

/** Tag of the newest migration bundled with this build. */
export function latestBundledMigration(folder: string): string | undefined {
  const journal = JSON.parse(readFileSync(join(folder, 'meta/_journal.json'), 'utf8')) as {
    entries: { tag: string }[]
  }
  return journal.entries.at(-1)?.tag
}

export async function runMigrations(options: MigrateOptions): Promise<void> {
  const log = options.log ?? ((m: string) => console.info(`[mise:migrate] ${m}`))
  const folder = resolveMigrationsFolder(options.migrationsFolder)
  const timeout = options.lockTimeoutMs ?? 10 * 60 * 1000

  // Dedicated single connection: advisory locks are bound to the session.
  const sql = postgres(options.url, { max: 1, onnotice: () => {} })
  let locked = false
  try {
    const deadline = Date.now() + timeout
    while (true) {
      const [row] = await sql<
        { locked: boolean }[]
      >`select pg_try_advisory_lock(${LOCK_KEY}) as locked`
      if (row?.locked) {
        locked = true
        break
      }
      if (Date.now() > deadline) {
        throw new Error('Timed out waiting for the migration lock held by another instance')
      }
      log('Another instance is migrating, waiting …')
      await new Promise((r) => setTimeout(r, 500))
    }

    log(`Applying migrations from ${folder}`)
    await migrate(drizzle(sql), {
      migrationsFolder: folder,
      migrationsSchema: 'drizzle',
      migrationsTable: '__drizzle_migrations',
    })
    log(`Database is up to date (latest: ${latestBundledMigration(folder) ?? 'none'})`)
  } finally {
    if (locked) await sql`select pg_advisory_unlock(${LOCK_KEY})`.catch(() => {})
    await sql.end({ timeout: 5 })
  }
}

// CLI entry point
const invokedDirectly = process.argv[1] && /migrate\.(ts|mjs|js)$/.test(process.argv[1])
if (invokedDirectly) {
  const env = process.env
  // Same rules as server/config (kept inline so this file stays standalone).
  const fromParts =
    env.DATABASE_HOST && env.DATABASE_NAME && env.DATABASE_USER
      ? (() => {
          const auth = env.DATABASE_PASSWORD
            ? `${encodeURIComponent(env.DATABASE_USER)}:${encodeURIComponent(env.DATABASE_PASSWORD)}`
            : encodeURIComponent(env.DATABASE_USER)
          const host = env.DATABASE_HOST.includes(':')
            ? `[${env.DATABASE_HOST}]`
            : env.DATABASE_HOST
          const u = new URL(
            `postgres://${auth}@${host}:${env.DATABASE_PORT || '5432'}/${encodeURIComponent(env.DATABASE_NAME)}`,
          )
          if (env.DATABASE_SSLMODE) u.searchParams.set('sslmode', env.DATABASE_SSLMODE)
          return u.toString()
        })()
      : undefined
  const url = env.DATABASE_MIGRATION_URL || env.DATABASE_URL || fromParts
  if (!url) {
    console.error('DATABASE_URL (or DATABASE_HOST/NAME/USER/PASSWORD) is required')
    process.exit(1)
  }
  runMigrations({ url })
    .then(() => process.exit(0))
    .catch((error) => {
      console.error('[mise:migrate] Migration failed:', error)
      process.exit(1)
    })
}
