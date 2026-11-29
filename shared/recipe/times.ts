/**
 * Recipe times (minutes) and timer durations (seconds). Times are never scaled with servings.
 */

export type TimeSpanLike = { min: number; max?: number }

export type TimesLike = {
  prep?: TimeSpanLike
  cook?: TimeSpanLike
  bake?: TimeSpanLike
  rest?: TimeSpanLike
  chill?: TimeSpanLike
  total?: TimeSpanLike
}

export type TimeLocale = 'de' | 'en'

const PARTS = ['prep', 'cook', 'bake', 'rest', 'chill'] as const

/**
 * Total time in minutes: the explicit total (`max ?? min`), else the sum of all parts using the
 * upper bound where present. Null when no time is known.
 */
export function totalMinutes(times: TimesLike | null | undefined): number | null {
  if (!times) return null
  if (times.total) return times.total.max ?? times.total.min
  let sum = 0
  let any = false
  for (const part of PARTS) {
    const span = times[part]
    if (!span) continue
    sum += span.max ?? span.min
    any = true
  }
  return any ? sum : null
}

const UNITS = {
  de: {
    day: (n: number) => (n === 1 ? 'Tag' : 'Tage'),
    hour: 'Std.',
    minute: 'Min.',
    second: 'Sek.',
  },
  en: { day: () => 'd', hour: 'h', minute: 'min', second: 's' },
} as const

/** Formats minutes as "1 Std. 15 Min." (de) or "1 h 15 min" (en); days from 24 h on. */
export function formatDuration(minutes: number, locale: TimeLocale = 'de'): string {
  const u = UNITS[locale]
  const total = Math.max(0, Math.round(minutes))
  if (total === 0) return `0 ${u.minute}`
  const days = Math.floor(total / 1440)
  const hours = Math.floor((total % 1440) / 60)
  const mins = total % 60
  const parts: string[] = []
  if (days) parts.push(`${days} ${u.day(days)}`)
  if (hours) parts.push(`${hours} ${u.hour}`)
  if (mins) parts.push(`${mins} ${u.minute}`)
  return parts.join(' ')
}

/** Formats a time span: "20–25 Min.", "1–2 Std." or "45 Min. – 1 Std. 15 Min.". */
export function formatTimeSpan(span: TimeSpanLike, locale: TimeLocale = 'de'): string {
  const { min, max } = span
  if (max === undefined || max === min) return formatDuration(min, locale)
  const u = UNITS[locale]
  if (max < 60) return `${min}–${max} ${u.minute}`
  if (min > 0 && min % 60 === 0 && max % 60 === 0 && max < 1440) {
    return `${min / 60}–${max / 60} ${u.hour}`
  }
  return `${formatDuration(min, locale)} – ${formatDuration(max, locale)}`
}

export type FormatSecondsOptions = {
  /** clock = "05:00" / "1:15:00" (default, for running timers); text = "1 Min. 30 Sek.". */
  style?: 'clock' | 'text'
  locale?: TimeLocale
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Formats timer seconds; negative values (overtime) get a leading minus in clock style. */
export function formatSeconds(seconds: number, options: FormatSecondsOptions = {}): string {
  const { style = 'clock', locale = 'de' } = options
  const rounded = Math.round(seconds)
  const sign = rounded < 0 ? '-' : ''
  const abs = Math.abs(rounded)
  const h = Math.floor(abs / 3600)
  const m = Math.floor((abs % 3600) / 60)
  const s = abs % 60

  if (style === 'clock') {
    return h > 0 ? `${sign}${h}:${pad(m)}:${pad(s)}` : `${sign}${pad(m)}:${pad(s)}`
  }

  const u = UNITS[locale]
  if (abs === 0) return `0 ${u.second}`
  const parts: string[] = []
  if (h) parts.push(`${h} ${u.hour}`)
  if (m) parts.push(`${m} ${u.minute}`)
  if (s) parts.push(`${s} ${u.second}`)
  return sign + parts.join(' ')
}
