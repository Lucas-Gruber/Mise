import { z } from 'zod'

/**
 * Runtime configuration, validated once at startup. Invalid combinations fail fast with a
 * readable message instead of surfacing later as obscure runtime errors.
 */
const boolish = z
  .enum(['true', 'false', '1', '0', 'yes', 'no'])
  .transform((v) => v === 'true' || v === '1' || v === 'yes')

const ConfigSchema = z.object({
  databaseUrl: z
    .string({ error: 'DATABASE_URL (or DATABASE_HOST, DATABASE_NAME, DATABASE_USER) is required' })
    .min(1),
  databaseMigrationUrl: z.string().optional(),
  databasePoolMax: z.coerce.number().int().min(1).max(200).default(10),
  databaseSsl: z.enum(['disable', 'prefer', 'require', 'verify-full']).optional(),
  databaseStatementTimeoutMs: z.coerce.number().int().min(0).default(30_000),
  migrations: z.enum(['auto', 'skip']).default('auto'),
  migrationLockTimeoutMs: z.coerce
    .number()
    .int()
    .min(1000)
    .default(10 * 60 * 1000),
  allowOlderApp: boolish.default(false),
  /** Public base URL, e.g. https://mise.example.com – used for CSRF origin checks and links. */
  publicUrl: z.url().optional(),
  localAuthEnabled: boolish.default(true),
  /** open: anyone may register · invite: only with an invitation · closed: nobody. */
  registration: z.enum(['open', 'invite', 'closed']).default('invite'),
  sessionMaxAgeDays: z.coerce.number().int().min(1).max(365).default(30),
  sessionIdleDays: z.coerce.number().int().min(1).max(365).default(14),
  /** Trust X-Forwarded-* headers (set when running behind a reverse proxy / ingress). */
  trustProxy: boolish.default(false),
})

/**
 * DATABASE_URL, or – e.g. for Kubernetes secrets – the parts DATABASE_HOST, DATABASE_PORT,
 * DATABASE_NAME, DATABASE_USER, DATABASE_PASSWORD and DATABASE_SSLMODE. Parts are URL-encoded,
 * so passwords may contain any characters.
 */
export function databaseUrlFromEnv(env: NodeJS.ProcessEnv): string | undefined {
  if (env.DATABASE_URL) return env.DATABASE_URL
  if (!env.DATABASE_HOST || !env.DATABASE_NAME || !env.DATABASE_USER) return undefined
  const auth = env.DATABASE_PASSWORD
    ? `${encodeURIComponent(env.DATABASE_USER)}:${encodeURIComponent(env.DATABASE_PASSWORD)}`
    : encodeURIComponent(env.DATABASE_USER)
  const host = env.DATABASE_HOST.includes(':') ? `[${env.DATABASE_HOST}]` : env.DATABASE_HOST
  const url = new URL(
    `postgres://${auth}@${host}:${env.DATABASE_PORT || '5432'}/${encodeURIComponent(env.DATABASE_NAME)}`,
  )
  if (env.DATABASE_SSLMODE) url.searchParams.set('sslmode', env.DATABASE_SSLMODE)
  return url.toString()
}

export type MiseConfig = z.output<typeof ConfigSchema>

let cached: MiseConfig | undefined

export function loadConfig(env: NodeJS.ProcessEnv = process.env): MiseConfig {
  const parsed = ConfigSchema.safeParse({
    databaseUrl: databaseUrlFromEnv(env),
    databaseMigrationUrl: env.DATABASE_MIGRATION_URL || undefined,
    databasePoolMax: env.DATABASE_POOL_MAX || undefined,
    databaseSsl: env.DATABASE_SSL || undefined,
    databaseStatementTimeoutMs: env.DATABASE_STATEMENT_TIMEOUT_MS || undefined,
    migrations: env.MISE_MIGRATIONS || undefined,
    migrationLockTimeoutMs: env.MISE_MIGRATION_LOCK_TIMEOUT_MS || undefined,
    allowOlderApp: env.MISE_ALLOW_OLDER_APP || undefined,
    publicUrl: env.MISE_PUBLIC_URL || undefined,
    localAuthEnabled: env.MISE_AUTH_LOCAL_ENABLED || undefined,
    registration: env.MISE_REGISTRATION || undefined,
    sessionMaxAgeDays: env.MISE_SESSION_MAX_AGE_DAYS || undefined,
    sessionIdleDays: env.MISE_SESSION_IDLE_DAYS || undefined,
    trustProxy: env.MISE_TRUST_PROXY || undefined,
  })
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`)
    throw new Error(`Invalid Mise configuration:\n${issues.join('\n')}`)
  }
  return parsed.data
}

export function useMiseConfig(): MiseConfig {
  cached ??= loadConfig()
  return cached
}
