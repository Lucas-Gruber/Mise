import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const css = readFileSync(
  fileURLToPath(new URL('../../app/assets/css/main.css', import.meta.url)),
  'utf8',
)

function tokens(selector: ':root' | '.dark'): Record<string, string> {
  const escaped = selector.replace('.', '\\.')
  const match = css.match(new RegExp(`^${escaped} \\{([\\s\\S]*?)^\\}`, 'm'))
  if (!match) throw new Error(`No block for ${selector}`)
  const out: Record<string, string> = {}
  for (const [, name, value] of match[1]!.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    out[name!] = value!.toLowerCase()
  }
  return out
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi! + 0.05) / (lo! + 0.05)
}

describe.each([
  ['light', ':root'],
  ['dark', '.dark'],
] as const)('%s theme tokens (WCAG 2.2 AA)', (_name, selector) => {
  const t = tokens(selector)

  const textPairs: Array<[string, string]> = [
    ['--ui-text', '--ui-bg'],
    ['--ui-text', '--mise-surface'],
    ['--ui-text', '--ui-bg-muted'],
    ['--ui-text-toned', '--ui-bg'],
    ['--ui-text-toned', '--mise-surface'],
    ['--ui-text-muted', '--ui-bg'],
    ['--ui-text-muted', '--mise-surface'],
    ['--ui-text-muted', '--ui-bg-muted'],
    ['--ui-primary', '--ui-bg'],
    ['--mise-on-primary', '--ui-primary'],
    ['--mise-secondary-text', '--ui-bg'],
    ['--ui-error', '--ui-bg'],
    ['--ui-warning', '--ui-bg'],
    ['--ui-success', '--ui-bg'],
    ['--ui-info', '--ui-bg'],
    ['--mise-alert-note', '--mise-alert-note-bg'],
    ['--mise-alert-tip', '--mise-alert-tip-bg'],
    ['--mise-alert-important', '--mise-alert-important-bg'],
    ['--mise-alert-warning', '--mise-alert-warning-bg'],
    ['--mise-alert-caution', '--mise-alert-caution-bg'],
    ['--ui-text', '--mise-alert-warning-bg'],
  ]

  it.each(textPairs)('%s on %s has >= 4.5:1 contrast', (fg, bg) => {
    expect(t[fg], fg).toBeDefined()
    expect(t[bg], bg).toBeDefined()
    expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5)
  })

  it('focus ring has >= 3:1 contrast against the background', () => {
    expect(contrast(t['--mise-focus']!, t['--ui-bg']!)).toBeGreaterThanOrEqual(3)
  })
})
