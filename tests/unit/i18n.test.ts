import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const dir = fileURLToPath(new URL('../../i18n/locales/', import.meta.url))

/** Messages per locale, merged from all files (`de.json`, `recipe.de.json`, …). */
function load(locale: string): Record<string, unknown> {
  const files = readdirSync(dir).filter(
    (f) => f === `${locale}.json` || f.endsWith(`.${locale}.json`),
  )
  return Object.assign({}, ...files.map((f) => JSON.parse(readFileSync(dir + f, 'utf8'))))
}

function keys(obj: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? keys(value as Record<string, unknown>, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  )
}

const de = load('de')
const en = load('en')

describe('i18n locales', () => {
  it('de and en define exactly the same keys', () => {
    expect(keys(en).sort()).toEqual(keys(de).sort())
  })

  it('feature files do not redefine top-level keys of other files', () => {
    for (const locale of ['de', 'en']) {
      const files = readdirSync(dir).filter(
        (f) => f === `${locale}.json` || f.endsWith(`.${locale}.json`),
      )
      const seen = new Map<string, string>()
      for (const f of files) {
        for (const top of Object.keys(JSON.parse(readFileSync(dir + f, 'utf8')))) {
          expect(seen.get(top), `${top} in ${f}`).toBeUndefined()
          seen.set(top, f)
        }
      }
    }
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
