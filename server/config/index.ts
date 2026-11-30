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
  /** Media storage backend: local file system or S3-compatible object storage. */
  storage: z.enum(['local', 's3']).default('local'),
  mediaPath: z.string().min(1).default('.data/media'),
  s3Endpoint: z.url().optional(),
  s3Region: z.string().min(1).default('us-east-1'),
  s3Bucket: z.string().optional(),
  s3Prefix: z.string().default(''),
  s3AccessKeyId: z.string().optional(),
  s3SecretAccessKey: z.string().optional(),
  s3ForcePathStyle: boolish.default(false),
  /** Serve S3 media via short-lived presigned redirects instead of streaming through Mise. */
  s3Redirect: boolish.default(false),
  /** Allow importing images from private/loopback addresses (only for trusted internal hosts). */
  mediaImportAllowPrivate: boolish.default(false),
  /** Optional Valkey (or Redis-compatible) server for rate limits shared by all replicas. */
  valkeyUrl: z
    .string()
    .regex(/^rediss?:\/\//, 'must start with redis:// or rediss://')
    .optional(),
  valkeyPrefix: z.string().max(50).default('mise:'),
  oidc: z.object({
    enabled: boolish.default(false),
    /** Issuer URL; discovery reads <issuer>/.well-known/openid-configuration. */
    issuerUrl: z.url().optional(),
    clientId: z.string().optional(),
    clientSecret: z.string().optional(),
    scopes: z.string().default('openid profile email'),
    providerName: z.string().min(1).max(60).default('Single Sign-On'),
    /** Create accounts for unknown identities on first sign-in. */
    autoProvision: boolish.default(false),
    /** Link an unknown identity to an existing account with the same, provider-verified e-mail. */
    linkVerifiedEmail: boolish.default(false),
    claimUsername: z.string().default('preferred_username'),
    claimName: z.string().default('name'),
    claimEmail: z.string().default('email'),
    claimGroups: z.string().default('groups'),
    /** Only members of these groups may sign in (empty = everyone the provider lets through). */
    allowedGroups: z.array(z.string()).default([]),
    /** Members of these groups become administrators; others are demoted (never the last admin). */
    adminGroups: z.array(z.string()).default([]),
  }),
  /** Multiplies all rate limits, e.g. when many users share one IP address (office, NAT). */
  rateLimitMultiplier: z.coerce.number().int().min(1).max(1000).default(1),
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

/**
 * MISE_VALKEY_URL, or the parts MISE_VALKEY_HOST, MISE_VALKEY_PORT, MISE_VALKEY_USERNAME,
 * MISE_VALKEY_PASSWORD, MISE_VALKEY_DB and MISE_VALKEY_TLS (e.g. from Kubernetes secrets).
 */
export function valkeyUrlFromEnv(env: NodeJS.ProcessEnv): string | undefined {
  if (env.MISE_VALKEY_URL) return env.MISE_VALKEY_URL
  if (!env.MISE_VALKEY_HOST) return undefined
  const tls = ['true', '1', 'yes'].includes(env.MISE_VALKEY_TLS ?? '')
  const user = env.MISE_VALKEY_USERNAME ? encodeURIComponent(env.MISE_VALKEY_USERNAME) : ''
  const auth = env.MISE_VALKEY_PASSWORD
    ? `${user}:${encodeURIComponent(env.MISE_VALKEY_PASSWORD)}@`
    : user
      ? `${user}@`
      : ''
  const host = env.MISE_VALKEY_HOST.includes(':')
    ? `[${env.MISE_VALKEY_HOST}]`
    : env.MISE_VALKEY_HOST
  const db = env.MISE_VALKEY_DB ? `/${env.MISE_VALKEY_DB}` : ''
  return `${tls ? 'rediss' : 'redis'}://${auth}${host}:${env.MISE_VALKEY_PORT || '6379'}${db}`
}

const list = (v: string | undefined) =>
  v
    ? v
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean)
    : undefined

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
    storage: env.MISE_STORAGE || undefined,
    mediaPath: env.MISE_MEDIA_PATH || undefined,
    s3Endpoint: env.MISE_S3_ENDPOINT || undefined,
    s3Region: env.MISE_S3_REGION || undefined,
    s3Bucket: env.MISE_S3_BUCKET || undefined,
    s3Prefix: env.MISE_S3_PREFIX || undefined,
    s3AccessKeyId: env.MISE_S3_ACCESS_KEY_ID || undefined,
    s3SecretAccessKey: env.MISE_S3_SECRET_ACCESS_KEY || undefined,
    s3ForcePathStyle: env.MISE_S3_FORCE_PATH_STYLE || undefined,
    s3Redirect: env.MISE_S3_REDIRECT || undefined,
    mediaImportAllowPrivate: env.MISE_MEDIA_IMPORT_ALLOW_PRIVATE || undefined,
    valkeyUrl: valkeyUrlFromEnv(env),
    valkeyPrefix: env.MISE_VALKEY_PREFIX || undefined,
    rateLimitMultiplier: env.MISE_RATE_LIMIT_MULTIPLIER || undefined,
    oidc: {
      enabled: env.MISE_OIDC_ENABLED || undefined,
      issuerUrl: env.MISE_OIDC_ISSUER_URL || undefined,
      clientId: env.MISE_OIDC_CLIENT_ID || undefined,
      clientSecret: env.MISE_OIDC_CLIENT_SECRET || undefined,
      scopes: env.MISE_OIDC_SCOPES || undefined,
      providerName: env.MISE_OIDC_PROVIDER_NAME || undefined,
      autoProvision: env.MISE_OIDC_AUTO_PROVISION || undefined,
      linkVerifiedEmail: env.MISE_OIDC_LINK_VERIFIED_EMAIL || undefined,
      claimUsername: env.MISE_OIDC_CLAIM_USERNAME || undefined,
      claimName: env.MISE_OIDC_CLAIM_NAME || undefined,
      claimEmail: env.MISE_OIDC_CLAIM_EMAIL || undefined,
      claimGroups: env.MISE_OIDC_CLAIM_GROUPS || undefined,
      allowedGroups: list(env.MISE_OIDC_ALLOWED_GROUPS),
      adminGroups: list(env.MISE_OIDC_ADMIN_GROUPS),
    },
  })
  if (parsed.success) {
    const o = parsed.data.oidc
    const problems: string[] = []
    if (o.enabled) {
      if (!o.issuerUrl) problems.push('MISE_OIDC_ISSUER_URL: required when MISE_OIDC_ENABLED=true')
      if (!o.clientId) problems.push('MISE_OIDC_CLIENT_ID: required when MISE_OIDC_ENABLED=true')
      if (!o.scopes.split(/\s+/).includes('openid'))
        problems.push('MISE_OIDC_SCOPES: must include "openid"')
    }
    // Never start without any way to sign in (recovery: MISE_AUTH_LOCAL_ENABLED=true).
    if (!parsed.data.localAuthEnabled && !o.enabled)
      problems.push('MISE_AUTH_LOCAL_ENABLED=false requires MISE_OIDC_ENABLED=true')
    if (problems.length)
      throw new Error(`Invalid Mise configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
  }
  if (parsed.success && parsed.data.storage === 's3') {
    const missing = (
      [
        ['MISE_S3_BUCKET', parsed.data.s3Bucket],
        ['MISE_S3_ACCESS_KEY_ID', parsed.data.s3AccessKeyId],
        ['MISE_S3_SECRET_ACCESS_KEY', parsed.data.s3SecretAccessKey],
      ] as const
    )
      .filter(([, v]) => !v)
      .map(([k]) => `  - ${k}: required when MISE_STORAGE=s3`)
    if (missing.length) throw new Error(`Invalid Mise configuration:\n${missing.join('\n')}`)
  }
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
