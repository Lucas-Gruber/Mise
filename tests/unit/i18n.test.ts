import { describe, expect, it } from 'vitest'
import de from '../../i18n/locales/de.json'
import en from '../../i18n/locales/en.json'

function keys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? keys(value as Record<string, unknown>, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )
}

describe('i18n locales', () => {
  it('de and en define exactly the same keys', () => {
    expect(keys(en).sort()).toEqual(keys(de).sort())
  })

  it('has no empty translations', () => {
    for (const messages of [de, en]) {
      for (const key of keys(messages)) {
        const value = key
          .split('.')
          .reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], messages)
        expect(String(value).trim(), key).not.toBe('')
      }
    }
  })
})
