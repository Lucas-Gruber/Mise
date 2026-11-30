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
