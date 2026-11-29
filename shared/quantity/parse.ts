import type { Quantity } from '../schemas/quantity'
import { UNIT_ALIASES_BY_LENGTH } from '../units/catalog'
import type { UnitCode, UnitLocale } from '../units/catalog'

export type ParseResult = {
  quantity: Quantity
  /** Remaining text after the quantity, usually the ingredient name ("Mehl"). */
  rest: string
}

const UNICODE_FRACTIONS: Record<string, number> = {
  '¼': 1 / 4,
  '½': 1 / 2,
  '¾': 3 / 4,
  '⅐': 1 / 7,
  '⅑': 1 / 9,
  '⅒': 1 / 10,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '⅕': 1 / 5,
  '⅖': 2 / 5,
  '⅗': 3 / 5,
  '⅘': 4 / 5,
  '⅙': 1 / 6,
  '⅚': 5 / 6,
  '⅛': 1 / 8,
  '⅜': 3 / 8,
  '⅝': 5 / 8,
  '⅞': 7 / 8,
}
const FRACTION_CHARS = Object.keys(UNICODE_FRACTIONS).join('')

const NUMBER_WORDS: Record<string, number> = {
  ein: 1,
  eine: 1,
  einen: 1,
  einem: 1,
  einer: 1,
  eins: 1,
  zwei: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  sechs: 6,
  halbe: 0.5,
  halber: 0.5,
  halbes: 0.5,
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  half: 0.5,
}

/** Words that may stand before an amount and carry no numeric meaning. */
const APPROX_PREFIX = /^(?:ca\.?|circa|etwa|ungefähr|approx\.?|about|around|~)\s*/iu

const KEYWORDS: readonly { pattern: RegExp; kind: 'to_taste' | 'as_needed' }[] = [
  {
    pattern: /(?:^|[\s,(])(nach\s+geschmack|to\s+taste|n\.\s*g\.)(?=$|[\s,.)])/iu,
    kind: 'to_taste',
  },
  {
    pattern:
      /(?:^|[\s,(])(nach\s+bedarf|bei\s+bedarf|as\s+needed|as\s+required|n\.\s*b\.)(?=$|[\s,.)])/iu,
    kind: 'as_needed',
  },
]

const NUM = String.raw`\d+(?:[.,]\d+)*`
const SINGLE_AMOUNT = new RegExp(
  String.raw`^(?:` +
    // mixed number with slash fraction: "1 1/2"
    String.raw`(\d+)\s+(\d+)\s*[/⁄]\s*(\d+)` +
    // simple slash fraction: "1/2"
    String.raw`|(\d+)\s*[/⁄]\s*(\d+)` +
    // number with optional unicode fraction: "1½", "1 ½", "1,5"
    String.raw`|(${NUM})(?:\s*([${FRACTION_CHARS}]))?` +
    // unicode fraction alone: "½"
    String.raw`|([${FRACTION_CHARS}])` +
    String.raw`)`,
  'u',
)
const RANGE_SEPARATOR = /^\s*(?:-|–|—|(?:bis|to|or|oder)(?![\p{L}\p{N}]))\s*/iu

function parseDecimal(raw: string, locale: UnitLocale): number {
  const hasDot = raw.includes('.')
  const hasComma = raw.includes(',')
  let normalized: string
  if (hasDot && hasComma) {
    // The last separator is the decimal separator.
    const decimal = raw.lastIndexOf('.') > raw.lastIndexOf(',') ? '.' : ','
    const group = decimal === '.' ? ',' : '.'
    normalized = raw.split(group).join('').replace(decimal, '.')
  } else if (hasDot || hasComma) {
    const sep = hasDot ? '.' : ','
    const parts = raw.split(sep)
    const decimalSep = locale === 'de' ? ',' : '.'
    const looksGrouped = parts.length > 1 && parts.slice(1).every((p) => p.length === 3)
    if (sep !== decimalSep && looksGrouped) {
      normalized = parts.join('')
    } else if (parts.length > 2) {
      normalized = parts.join('')
    } else {
      normalized = parts.join('.')
    }
  } else {
    normalized = raw
  }
  return Number(normalized)
}

function readAmount(text: string, locale: UnitLocale): { value: number; length: number } | null {
  const match = SINGLE_AMOUNT.exec(text)
  if (match) {
    const [whole, mixedWhole, mixedNum, mixedDen, num, den, decimal, trailingFraction, fraction] =
      match
    let value: number | null = null
    if (mixedWhole && mixedNum && mixedDen) {
      value = Number(mixedNum) / Number(mixedDen)
      if (Number.isFinite(value)) value += Number(mixedWhole)
    } else if (num && den) {
      value = Number(num) / Number(den)
    } else if (decimal) {
      value = parseDecimal(decimal, locale)
      if (trailingFraction) value += UNICODE_FRACTIONS[trailingFraction] ?? 0
    } else if (fraction) {
      value = UNICODE_FRACTIONS[fraction] ?? null
    }
    if (value !== null && Number.isFinite(value) && whole) {
      return { value, length: whole.length }
    }
    return null
  }
  const word = /^([\p{L}]+)(?=$|[^\p{L}\p{N}])/u.exec(text)
  const wordValue = word?.[1] ? NUMBER_WORDS[word[1].toLocaleLowerCase('de')] : undefined
  if (word?.[1] && wordValue !== undefined) return { value: wordValue, length: word[1].length }
  return null
}

const isWordChar = (ch: string | undefined) => ch !== undefined && /[\p{L}\p{N}]/u.test(ch)

/** Words that are units in one language but ordinary words in the other. */
const LOCALE_EXCLUDED_ALIASES: Record<UnitLocale, ReadonlySet<string>> = {
  de: new Set(['in']),
  en: new Set(),
}

function readUnit(text: string, locale: UnitLocale): { unit: UnitCode; length: number } | null {
  const lower = text.toLocaleLowerCase('de')
  for (const [alias, code] of UNIT_ALIASES_BY_LENGTH) {
    if (LOCALE_EXCLUDED_ALIASES[locale].has(alias)) continue
    if (!lower.startsWith(alias)) continue
    let end = alias.length
    if (lower[end] === '.') end += 1
    else if (isWordChar(lower[end])) continue
    return { unit: code, length: end }
  }
  return null
}

function cleanRest(text: string): string {
  return text
    .replace(/^[\s,;:]+/u, '')
    .replace(/[\s,;:]+$/u, '')
    .replace(/\s+/gu, ' ')
}

function withText(quantity: Quantity, text: string): Quantity {
  const trimmed = text.trim().slice(0, 120)
  return trimmed ? { ...quantity, text: trimmed } : quantity
}

/**
 * Parses a free-text quantity at the start of an ingredient line.
 * Examples: "250 g", "½ TL", "1 1/2 EL", "1,5 kg", "100–150 g", "2 Eier", "eine Prise",
 * "nach Geschmack". Text without a recognizable amount yields `unspecified`.
 */
export function parseQuantity(input: string, locale: UnitLocale = 'de'): ParseResult {
  const text = input.replace(/\s+/gu, ' ').trim()

  for (const { pattern, kind } of KEYWORDS) {
    const match = pattern.exec(text)
    if (match?.[1]) {
      const start = match.index + match[0].length - match[1].length
      const rest = cleanRest(text.slice(0, start) + ' ' + text.slice(start + match[1].length))
      return { quantity: { kind, unit: null, text: match[1] }, rest }
    }
  }

  let pos = 0
  const prefix = APPROX_PREFIX.exec(text)
  if (prefix) pos += prefix[0].length

  const first = readAmount(text.slice(pos), locale)
  if (!first) {
    return { quantity: { kind: 'unspecified', unit: null }, rest: cleanRest(text) }
  }
  pos += first.length

  const skipSpaces = () => {
    while (text[pos] === ' ') pos += 1
  }
  skipSpaces()
  let unit: UnitCode | null = null
  const firstUnit = readUnit(text.slice(pos), locale)
  if (firstUnit) {
    unit = firstUnit.unit
    pos += firstUnit.length
  }
  let consumed = pos

  // Optional range: "100–150 g", "100 g – 150 g", "2 bis 3 EL".
  const separator = RANGE_SEPARATOR.exec(text.slice(consumed))
  let second: { value: number; end: number; unit: UnitCode | null } | null = null
  if (separator) {
    let p = consumed + separator[0].length
    const amount = readAmount(text.slice(p), locale)
    if (amount) {
      p += amount.length
      while (text[p] === ' ') p += 1
      const secondUnit = readUnit(text.slice(p), locale)
      if (secondUnit) p += secondUnit.length
      const secondUnitCode = secondUnit?.unit ?? null
      if (!unit || !secondUnitCode || unit === secondUnitCode) {
        second = { value: amount.value, end: p, unit: secondUnitCode }
      }
    }
  }

  let quantity: Quantity
  if (second) {
    unit = unit ?? second.unit
    consumed = second.end
    const min = Math.min(first.value, second.value)
    const max = Math.max(first.value, second.value)
    quantity = min === max ? { kind: 'exact', value: min, unit } : { kind: 'range', min, max, unit }
  } else {
    quantity = { kind: 'exact', value: first.value, unit }
  }

  const rest = cleanRest(text.slice(consumed))
  return { quantity: withText(quantity, text.slice(0, consumed)), rest }
}
