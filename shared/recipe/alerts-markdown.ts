import type { AlertKind } from '../constants'

/**
 * Import / export of GitHub-style Markdown alerts (MASTERPROMPT §17):
 *
 * ```md
 * > [!TIP] Optional title
 * > Body text, may span
 * > several lines.
 * ```
 *
 * Alerts are stored structurally; this module only converts between both representations.
 */

export type MarkdownAlert = { kind: AlertKind; title?: string; body: string }

export type ParsedAlerts = {
  alerts: MarkdownAlert[]
  /** The Markdown without the alert blocks. */
  rest: string
}

const MARKER = /^ {0,3}>[ \t]?\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\][ \t]*(.*)$/i
const QUOTE_LINE = /^ {0,3}>/
const QUOTE_PREFIX = /^ {0,3}> ?/
const FENCE = /^ {0,3}(`{3,}|~{3,})/

function trimBlankLines(lines: string[]): string[] {
  let start = 0
  let end = lines.length
  while (start < end && lines[start]!.trim() === '') start++
  while (end > start && lines[end - 1]!.trim() === '') end--
  return lines.slice(start, end)
}

/**
 * Extracts top-level alert blocks (outside code fences). A title may follow the marker on the
 * same line. An alert with only a title uses it as body; an empty alert is dropped.
 */
export function parseAlerts(markdown: string): ParsedAlerts {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const alerts: MarkdownAlert[] = []
  const rest: string[] = []
  let fence: string | null = null

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    const fenceMatch = FENCE.exec(line)
    if (fenceMatch) {
      const marker = fenceMatch[1]!
      if (fence === null) fence = marker
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = null
      rest.push(line)
      continue
    }
    const match = fence === null ? MARKER.exec(line) : null
    if (!match) {
      rest.push(line)
      continue
    }

    const body: string[] = []
    while (i + 1 < lines.length && QUOTE_LINE.test(lines[i + 1]!)) {
      i++
      body.push(lines[i]!.replace(QUOTE_PREFIX, '').trimEnd())
    }
    let title: string | undefined = match[2]!.trim() || undefined
    let text = trimBlankLines(body).join('\n')
    if (!text) {
      if (!title) continue
      text = title
      title = undefined
    }
    const alert: MarkdownAlert = { kind: match[1]!.toLowerCase() as AlertKind, body: text }
    if (title) alert.title = title
    alerts.push(alert)
  }

  return {
    alerts,
    rest: rest
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim(),
  }
}

/** Serializes alerts as Markdown blocks separated by blank lines. */
export function alertsToMarkdown(
  alerts: readonly { kind: AlertKind; title?: string | null; body: string }[],
): string {
  return alerts
    .map((alert) => {
      const marker = `> [!${alert.kind.toUpperCase()}]${alert.title ? ` ${alert.title}` : ''}`
      const body = alert.body
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => (line.trim() === '' ? '>' : `> ${line}`))
      return [marker, ...body].join('\n')
    })
    .join('\n\n')
}
