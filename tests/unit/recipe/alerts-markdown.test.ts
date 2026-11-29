import { describe, expect, it } from 'vitest'
import { alertsToMarkdown, parseAlerts } from '../../../shared/recipe/alerts-markdown'
import { RecipeAlert } from '../../../shared/schemas/recipe'

describe('parseAlerts', () => {
  it('extracts alerts and keeps the rest', () => {
    const md = [
      'Den Teig gut kneten.',
      '',
      '> [!TIP]',
      '> Mit **kalter** Butter wird er mürber.',
      '>',
      '> Zweiter Absatz.',
      '',
      '> [!warning] Heiß!',
      '> Vorsicht beim Öffnen des Deckels.',
      'Danach servieren.',
      '',
      '> Ein normales Zitat bleibt.',
    ].join('\n')
    const { alerts, rest } = parseAlerts(md)
    expect(alerts).toEqual([
      { kind: 'tip', body: 'Mit **kalter** Butter wird er mürber.\n\nZweiter Absatz.' },
      { kind: 'warning', title: 'Heiß!', body: 'Vorsicht beim Öffnen des Deckels.' },
    ])
    expect(rest).toBe('Den Teig gut kneten.\n\nDanach servieren.\n\n> Ein normales Zitat bleibt.')
  })

  it('supports all kinds, title-only alerts and CRLF', () => {
    const md =
      '> [!NOTE]\r\n> a\r\n\r\n> [!IMPORTANT] Nur Titel\r\n\r\n> [!CAUTION]\r\n> c\r\n> [!NOTE]'
    const { alerts, rest } = parseAlerts(md)
    expect(alerts).toEqual([
      { kind: 'note', body: 'a' },
      { kind: 'important', body: 'Nur Titel' },
      // The second marker inside the quote continues the caution body.
      { kind: 'caution', body: 'c\n[!NOTE]' },
    ])
    expect(rest).toBe('')
  })

  it('ignores markers inside code fences', () => {
    const md = '```md\n> [!NOTE]\n> code\n```\n\n> [!TIP]\n> real'
    const { alerts, rest } = parseAlerts(md)
    expect(alerts).toEqual([{ kind: 'tip', body: 'real' }])
    expect(rest).toBe('```md\n> [!NOTE]\n> code\n```')
  })

  it('drops empty alerts', () => {
    expect(parseAlerts('> [!NOTE]\n\nText')).toEqual({ alerts: [], rest: 'Text' })
  })
})

describe('alertsToMarkdown', () => {
  const alerts = [
    { kind: 'note', title: 'Vorab', body: 'Zutaten bereitstellen.' },
    { kind: 'tip', body: 'Erste Zeile\n\n- Liste\n- mit Punkten' },
    { kind: 'caution', body: 'Heißer Dampf!' },
  ] as const

  it('serializes alerts', () => {
    expect(alertsToMarkdown(alerts)).toBe(
      [
        '> [!NOTE] Vorab',
        '> Zutaten bereitstellen.',
        '',
        '> [!TIP]',
        '> Erste Zeile',
        '>',
        '> - Liste',
        '> - mit Punkten',
        '',
        '> [!CAUTION]',
        '> Heißer Dampf!',
      ].join('\n'),
    )
  })

  it('round-trips', () => {
    const parsed = parseAlerts(alertsToMarkdown(alerts))
    expect(parsed.alerts).toEqual(alerts)
    expect(parsed.rest).toBe('')
    for (const alert of parsed.alerts) expect(RecipeAlert.safeParse(alert).success).toBe(true)
  })
})
