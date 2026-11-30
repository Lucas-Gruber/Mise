import { describe, expect, it } from 'vitest'
import { databaseUrlFromEnv, loadConfig } from '../../server/config'

describe('runtime configuration', () => {
  it('prefers DATABASE_URL', () => {
    expect(databaseUrlFromEnv({ DATABASE_URL: 'postgres://a@b/c', DATABASE_HOST: 'x' })).toBe(
      'postgres://a@b/c',
    )
  })

  it('builds a URL from parts and encodes special characters', () => {
    const url = databaseUrlFromEnv({
      DATABASE_HOST: 'db.internal',
      DATABASE_PORT: '6543',
      DATABASE_NAME: 'mise',
      DATABASE_USER: 'mise',
      DATABASE_PASSWORD: 'p@ss:w/rd#?',
      DATABASE_SSLMODE: 'require',
    })!
    const parsed = new URL(url)
    expect(decodeURIComponent(parsed.password)).toBe('p@ss:w/rd#?')
    expect(parsed.host).toBe('db.internal:6543')
    expect(parsed.pathname).toBe('/mise')
    expect(parsed.searchParams.get('sslmode')).toBe('require')
  })

  it('fails fast with a readable message', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/)
    expect(() => loadConfig({ DATABASE_URL: 'postgres://x', MISE_REGISTRATION: 'nope' })).toThrow(
      /registration/,
    )
  })
})

describe('valkey configuration', () => {
  it('builds the URL from parts and validates it', async () => {
    const { loadConfig, valkeyUrlFromEnv } = await import('../../server/config')
    expect(valkeyUrlFromEnv({})).toBeUndefined()
    expect(valkeyUrlFromEnv({ MISE_VALKEY_URL: 'redis://v:6379' })).toBe('redis://v:6379')
    expect(
      valkeyUrlFromEnv({
        MISE_VALKEY_HOST: 'valkey',
        MISE_VALKEY_PASSWORD: 'p@ss:/w',
        MISE_VALKEY_TLS: 'true',
        MISE_VALKEY_DB: '2',
      }),
    ).toBe('rediss://:p%40ss%3A%2Fw@valkey:6379/2')
    const base = { DATABASE_URL: 'postgres://x@localhost/x' }
    expect(loadConfig(base).valkeyUrl).toBeUndefined()
    expect(() => loadConfig({ ...base, MISE_VALKEY_URL: 'http://valkey' })).toThrow(/redis/)
  })
})

describe('rate limit multiplier', () => {
  it('defaults to 1 and accepts positive integers only', () => {
    const base = { DATABASE_URL: 'postgres://x@localhost/x' }
    expect(loadConfig(base).rateLimitMultiplier).toBe(1)
    expect(loadConfig({ ...base, MISE_RATE_LIMIT_MULTIPLIER: '5' }).rateLimitMultiplier).toBe(5)
    expect(() => loadConfig({ ...base, MISE_RATE_LIMIT_MULTIPLIER: '0' })).toThrow()
  })
})
