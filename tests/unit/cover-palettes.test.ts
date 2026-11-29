import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { COVER_PALETTES, paletteFor, resolvePalette } from '../../app/utils/cookbook-palettes'

const css = readFileSync(
  fileURLToPath(new URL('../../app/assets/css/main.css', import.meta.url)),
  'utf8',
)

const section = css.slice(css.indexOf('/* Cookbook cover palettes'))

function tokens(selector: ':root' | '.dark'): Record<string, string> {
  const escaped = selector.replace('.', '\\.')
  const match = section.match(new RegExp(`^${escaped} \\{([\\s\\S]*?)^\\}`, 'm'))
  if (!match) throw new Error(`No cover palette block for ${selector}`)
  const out: Record<string, string> = {}
  for (const [, name, value] of match[1]!.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
    out[name!] = value!.trim().toLowerCase()
  }
  return out
}

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

function luminance([r, g, b]: [number, number, number]): number {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * lr! + 0.7152 * lg! + 0.0722 * lb!
}

function contrast(a: [number, number, number], b: [number, number, number]): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

describe('cover palette section', () => {
  it('exists in main.css', () => {
    expect(section.length).toBeGreaterThan(0)
    expect(css.includes('/* Cookbook cover palettes')).toBe(true)
  })
})

describe.each([
  ['light', ':root'],
  ['dark', '.dark'],
] as const)('%s cover palettes (WCAG 2.2 AA)', (_name, selector) => {
  const t = tokens(selector)

  it.each(COVER_PALETTES.map((p) => [p]))('%s defines all tokens', (p) => {
    for (const suffix of ['bg', 'ink', 'ink-soft', 'spine']) {
      expect(t[`--mise-cover-${p}-${suffix}`], `${p}-${suffix}`).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it.each(COVER_PALETTES.flatMap((p) => [[p, 'ink'] as const, [p, 'ink-soft'] as const]))(
    '%s %s on bg has >= 4.5:1 contrast',
    (p, ink) => {
      const fg = rgb(t[`--mise-cover-${p}-${ink}`]!)
      const bg = rgb(t[`--mise-cover-${p}-bg`]!)
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5)
    },
  )

  it('photo cover ink stays >= 4.5:1 on the scrim over a pure white image', () => {
    const scrim = t['--mise-cover-scrim']!.match(/rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)\)/)
    expect(scrim).not.toBeNull()
    const [, r, g, b, a] = scrim!.map(Number) as [number, number, number, number, number]
    const blended = [r, g, b].map((c) => c * a + 255 * (1 - a)) as [number, number, number]
    expect(contrast(rgb(t['--mise-cover-image-ink']!), blended)).toBeGreaterThanOrEqual(4.5)
  })
})

describe('paletteFor', () => {
  it('is deterministic and returns a known palette', () => {
    for (const id of ['a', 'b', '0190a6f2-7c1e-7b4e-9b1a-2f6d5e0c1a11', '']) {
      const p = paletteFor(id)
      expect(COVER_PALETTES).toContain(p)
      expect(paletteFor(id)).toBe(p)
    }
  })

  it('spreads ids across several palettes', () => {
    const used = new Set(Array.from({ length: 200 }, (_, i) => paletteFor(`cookbook-${i}`)))
    expect(used.size).toBeGreaterThanOrEqual(COVER_PALETTES.length - 1)
  })

  it('resolvePalette keeps valid names and falls back otherwise', () => {
    expect(resolvePalette('plum', 'x')).toBe('plum')
    expect(resolvePalette('neon', 'x')).toBe(paletteFor('x'))
    expect(resolvePalette(null, 'x')).toBe(paletteFor('x'))
  })
})
