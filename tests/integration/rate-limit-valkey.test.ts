import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { checkRateLimit, resetRateLimits } from '../../server/utils/rate-limit'
import { resetValkeyForTests, useValkey } from '../../server/utils/valkey'
import { testDatabaseUrl } from './helpers/db'

/** Needs a disposable Valkey/Redis database: TEST_VALKEY_URL, e.g. redis://localhost:6379/15. */
const url = process.env.TEST_VALKEY_URL

describe.skipIf(!url)('rate limits with Valkey', () => {
  beforeAll(async () => {
    // No database access in this file; the configuration only requires a database URL.
    Object.assign(process.env, {
      DATABASE_URL: testDatabaseUrl(),
      MISE_VALKEY_URL: url,
      MISE_VALKEY_PREFIX: 'mise-test:',
    })
    resetValkeyForTests()
    const valkey = useValkey()!
    if (valkey.status !== 'ready') await new Promise((r) => valkey.once('ready', r))
    await valkey.flushdb()
  })
  afterAll(async () => {
    resetValkeyForTests()
    delete process.env.MISE_VALKEY_URL
    delete process.env.MISE_VALKEY_PREFIX
  })

  it('shares counters across instances (no per-process state)', async () => {
    for (let i = 0; i < 3; i++) await checkRateLimit('login-ip:203.0.113.7', 3, 60_000)
    // Simulates another replica: its in-memory map is empty, the shared counter is not.
    resetRateLimits()
    const error = await checkRateLimit('login-ip:203.0.113.7', 3, 60_000).catch((e) => e)
    expect(error).toMatchObject({ code: 'RATE_LIMITED' })
    expect(error.details.retryAfterSeconds).toBeGreaterThan(0)
    expect(error.details.retryAfterSeconds).toBeLessThanOrEqual(60)
  })

  it('stores only hashed keys with the configured prefix', async () => {
    await checkRateLimit('login-id:ada@example.com', 10, 60_000)
    const keys = await useValkey()!.keys('*')
    expect(keys.every((k) => k.startsWith('mise-test:rl:'))).toBe(true)
    expect(keys.join(' ')).not.toContain('ada@example.com')
    const ttl = await useValkey()!.pttl(keys[0]!)
    expect(ttl).toBeGreaterThan(0)
  })

  it('falls back to per-instance counting when Valkey is unreachable', async () => {
    process.env.MISE_VALKEY_URL = 'redis://127.0.0.1:1'
    // Force the config and the client to be rebuilt with the unreachable address.
    const config = await import('../../server/config')
    Object.assign(config.useMiseConfig(), config.loadConfig())
    resetValkeyForTests()
    await checkRateLimit('fallback', 1, 60_000)
    await expect(checkRateLimit('fallback', 1, 60_000)).rejects.toMatchObject({
      code: 'RATE_LIMITED',
    })
  })
})
