import { z } from 'zod'

/**
 * Runtime configuration, validated once at startup. Invalid combinations fail fast with a
 * readable message instead of surfacing later as obscure runtime errors.
 */
const boolish = z
  .enum(['true', 'false', '1', '0', 'yes', 'no'])
  .transform((v) => v === 'true' || v === '1' || v === 'yes')

const ConfigSchema = z.object({
  databaseUrl: z.string().min(1, 'DATABASE_URL is required'),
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
})

export type MiseConfig = z.output<typeof ConfigSchema>

let cached: MiseConfig | undefined

export function loadConfig(env: NodeJS.ProcessEnv = process.env): MiseConfig {
  const parsed = ConfigSchema.safeParse({
    databaseUrl: env.DATABASE_URL,
    databaseMigrationUrl: env.DATABASE_MIGRATION_URL || undefined,
    databasePoolMax: env.DATABASE_POOL_MAX || undefined,
    databaseSsl: env.DATABASE_SSL || undefined,
    databaseStatementTimeoutMs: env.DATABASE_STATEMENT_TIMEOUT_MS || undefined,
    migrations: env.MISE_MIGRATIONS || undefined,
    migrationLockTimeoutMs: env.MISE_MIGRATION_LOCK_TIMEOUT_MS || undefined,
    allowOlderApp: env.MISE_ALLOW_OLDER_APP || undefined,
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
