import { describe, expect, it } from 'vitest'
import {
  ARGON2_OPTIONS,
  databaseUrl,
  generatePassword,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '../../server/cli/admin'
import * as passwords from '../../server/domain/auth/passwords'
import { PASSWORD_MAX, PASSWORD_MIN } from '../../shared/schemas/auth'

describe('admin CLI', () => {
  it('hashes like the server and enforces the same password rules', () => {
    expect(ARGON2_OPTIONS).toEqual(passwords.ARGON2_OPTIONS)
    expect(PASSWORD_MIN_LENGTH).toBe(PASSWORD_MIN)
    expect(PASSWORD_MAX_LENGTH).toBe(PASSWORD_MAX)
  })

  it('generates long, unambiguous random passwords', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 200; i++) {
      const p = generatePassword()
      expect(p).toMatch(/^[A-HJ-NP-Za-km-z2-9]{20}$/)
      seen.add(p)
    }
    expect(seen.size).toBe(200)
  })

  it('builds the database URL like the server', () => {
    expect(databaseUrl({ DATABASE_URL: 'postgres://a@b/c' })).toBe('postgres://a@b/c')
    expect(
      databaseUrl({
        DATABASE_HOST: 'db',
        DATABASE_NAME: 'mise',
        DATABASE_USER: 'mise',
        DATABASE_PASSWORD: 'p@ss/word',
        DATABASE_SSLMODE: 'require',
      }),
    ).toBe('postgres://mise:p%40ss%2Fword@db:5432/mise?sslmode=require')
    expect(() => databaseUrl({})).toThrow(/DATABASE_URL/)
  })
})
