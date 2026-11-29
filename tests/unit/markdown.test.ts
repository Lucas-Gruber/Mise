import { describe, expect, it } from 'vitest'
import { renderMarkdown, renderMarkdownInline } from '../../app/utils/markdown'

describe('safe markdown rendering', () => {
  it('renders basic formatting', () => {
    expect(renderMarkdown('**Butter** und *Zucker*\n\n- eins\n- zwei')).toContain(
      '<strong>Butter</strong>',
    )
    expect(renderMarkdown('- eins\n- zwei')).toContain('<ul>')
  })

  it('escapes raw HTML', () => {
    const html = renderMarkdown('<script>alert(1)</script><img src=x onerror=alert(1)>')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;script&gt;')
  })

  it('rejects dangerous links and hardens safe ones', () => {
    expect(renderMarkdown('[x](javascript:alert(1))')).not.toContain('href')
    expect(renderMarkdown('[x](data:text/html,hi)')).not.toContain('href')
    const safe = renderMarkdown('[Quelle](https://example.com)')
    expect(safe).toContain('href="https://example.com"')
    expect(safe).toContain('rel="noopener noreferrer nofollow"')
  })

  it('does not render images and shifts headings below the page hierarchy', () => {
    expect(renderMarkdown('![a](https://example.com/a.jpg)')).not.toContain('<img')
    expect(renderMarkdown('# Teig')).toContain('<h3')
  })

  it('renders inline markdown without paragraphs', () => {
    expect(renderMarkdownInline('**fein** gehackt')).toBe('<strong>fein</strong> gehackt')
  })
})
