import { describe, expect, it } from 'vitest'
import {
  formatDuration,
  formatSeconds,
  formatTimeSpan,
  totalMinutes,
} from '../../../shared/recipe/times'

describe('totalMinutes', () => {
  it('prefers the explicit total', () => {
    expect(totalMinutes({ prep: { min: 10 }, total: { min: 60, max: 75 } })).toBe(75)
    expect(totalMinutes({ total: { min: 45 } })).toBe(45)
  })

  it('sums parts using upper bounds', () => {
    expect(
      totalMinutes({ prep: { min: 30 }, rest: { min: 60, max: 90 }, bake: { min: 20, max: 25 } }),
    ).toBe(145)
  })

  it('returns null without times', () => {
    expect(totalMinutes(null)).toBeNull()
    expect(totalMinutes(undefined)).toBeNull()
    expect(totalMinutes({})).toBeNull()
  })
})

describe('formatDuration', () => {
  it('formats German durations', () => {
    expect(formatDuration(75)).toBe('1 Std. 15 Min.')
    expect(formatDuration(45, 'de')).toBe('45 Min.')
    expect(formatDuration(120, 'de')).toBe('2 Std.')
    expect(formatDuration(0, 'de')).toBe('0 Min.')
    expect(formatDuration(1500, 'de')).toBe('1 Tag 1 Std.')
    expect(formatDuration(2880, 'de')).toBe('2 Tage')
  })

  it('formats English durations', () => {
    expect(formatDuration(75, 'en')).toBe('1 h 15 min')
    expect(formatDuration(5, 'en')).toBe('5 min')
    expect(formatDuration(1441, 'en')).toBe('1 d 1 min')
  })

  it('formats spans', () => {
    expect(formatTimeSpan({ min: 20, max: 25 })).toBe('20–25 Min.')
    expect(formatTimeSpan({ min: 60, max: 120 })).toBe('1–2 Std.')
    expect(formatTimeSpan({ min: 45, max: 75 })).toBe('45 Min. – 1 Std. 15 Min.')
    expect(formatTimeSpan({ min: 30 }, 'en')).toBe('30 min')
    expect(formatTimeSpan({ min: 30, max: 30 }, 'en')).toBe('30 min')
  })
})

describe('formatSeconds', () => {
  it('formats clock style', () => {
    expect(formatSeconds(300)).toBe('05:00')
    expect(formatSeconds(65)).toBe('01:05')
    expect(formatSeconds(4500)).toBe('1:15:00')
    expect(formatSeconds(0)).toBe('00:00')
    expect(formatSeconds(-15)).toBe('-00:15')
  })

  it('formats text style', () => {
    expect(formatSeconds(10, { style: 'text' })).toBe('10 Sek.')
    expect(formatSeconds(90, { style: 'text' })).toBe('1 Min. 30 Sek.')
    expect(formatSeconds(3600, { style: 'text', locale: 'en' })).toBe('1 h')
    expect(formatSeconds(0, { style: 'text', locale: 'en' })).toBe('0 s')
  })
})
