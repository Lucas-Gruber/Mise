import { describe, expect, it } from 'vitest'
import {
  editorFormatDuration,
  editorFormatNumber,
  editorFormatNumberRange,
  editorParseDuration,
  editorParseNumber,
  editorParseNumberRange,
  editorDraftStorageKey,
  readStoredEditorDraft,
} from '../../../app/composables/useRecipeEditor'

describe('editorParseDuration (minutes)', () => {
  it.each([
    ['90', { min: 90 }],
    ['1:30', { min: 90 }],
    ['1 Std. 30 Min.', { min: 90 }],
    ['1 h 30', { min: 90 }],
    ['1,5 h', { min: 90 }],
    ['20–25', { min: 20, max: 25 }],
    ['20 bis 25 Min.', { min: 20, max: 25 }],
    ['1-2 Std.', { min: 60, max: 120 }],
    ['45 Min. – 1 Std. 15 Min.', { min: 45, max: 75 }],
    ['2 Tage', { min: 2880 }],
    ['ca. 10 min', { min: 10 }],
  ])('%s', (text, expected) => {
    expect(editorParseDuration(text, 'minutes')).toEqual(expected)
  })

  it('returns null for empty and undefined for invalid input', () => {
    expect(editorParseDuration('  ', 'minutes')).toBeNull()
    expect(editorParseDuration('lange', 'minutes')).toBeUndefined()
    expect(editorParseDuration('10 Liter', 'minutes')).toBeUndefined()
    expect(editorParseDuration('30-20', 'minutes')).toBeUndefined()
  })
})

describe('editorParseDuration (seconds)', () => {
  it.each([
    ['10 Sek.', { min: 10 }],
    ['1:30', { min: 90 }],
    ['2 Min.', { min: 120 }],
    ['5', { min: 300 }],
    ['20–25 Min.', { min: 1200, max: 1500 }],
    ['1 Min. 30 Sek.', { min: 90 }],
  ])('%s', (text, expected) => {
    expect(editorParseDuration(text, 'seconds')).toEqual(expected)
  })
})

describe('editorFormatDuration', () => {
  it('formats values so they parse back', () => {
    const cases: [number, number | null, 'minutes' | 'seconds'][] = [
      [90, null, 'minutes'],
      [20, 25, 'minutes'],
      [60, 90, 'minutes'],
      [10, null, 'seconds'],
      [3600, 5400, 'seconds'],
      [90, null, 'seconds'],
    ]
    for (const locale of ['de', 'en'] as const) {
      for (const [min, max, base] of cases) {
        const text = editorFormatDuration(min, max, base, locale)
        expect(editorParseDuration(text, base), text).toEqual(max === null ? { min } : { min, max })
      }
    }
  })
})

describe('numbers', () => {
  it('parses localized numbers and fractions', () => {
    expect(editorParseNumber('1,5', 'de')).toBe(1.5)
    expect(editorParseNumber('1.5', 'en')).toBe(1.5)
    expect(editorParseNumber('½', 'de')).toBe(0.5)
    expect(editorParseNumber('', 'de')).toBeNull()
    expect(editorParseNumber('abc', 'de')).toBeUndefined()
    expect(editorParseNumber('5 g', 'de')).toBeUndefined()
  })

  it('parses ranges and temperatures', () => {
    expect(editorParseNumberRange('180', 'de')).toEqual({ min: 180 })
    expect(editorParseNumberRange('160–180 °C', 'de')).toEqual({ min: 160, max: 180 })
    expect(editorParseNumberRange('5 bis 10', 'de')).toEqual({ min: 5, max: 10 })
  })

  it('formats numbers for inputs', () => {
    expect(editorFormatNumber(1.5, 'de')).toBe('1,5')
    expect(editorFormatNumber(1000, 'de')).toBe('1000')
    expect(editorFormatNumberRange(160, 180, 'de')).toBe('160–180')
    expect(editorFormatNumberRange(null, null, 'de')).toBe('')
  })
})

describe('local draft storage', () => {
  it('builds per user and recipe keys', () => {
    expect(editorDraftStorageKey('u1', null)).toBe('mise-editor-draft:u1:new')
    expect(editorDraftStorageKey('u1', 'r1')).toBe('mise-editor-draft:u1:r1')
  })

  it('tolerates missing storage', () => {
    expect(readStoredEditorDraft('missing')).toBeNull()
  })
})
