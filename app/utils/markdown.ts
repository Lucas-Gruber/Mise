import MarkdownIt from 'markdown-it'

/**
 * Safe, limited Markdown for recipe texts: paragraphs, emphasis, lists, links and headings.
 * Raw HTML is disabled (XSS), images are not rendered, and links only allow http(s)/mailto and
 * always open safely.
 */
const md = new MarkdownIt({ html: false, linkify: true, breaks: true, typographer: true })
md.disable(['image', 'table', 'code', 'fence', 'hr', 'html_block', 'html_inline'])

const SAFE_LINK = /^(https?:|mailto:)/i
md.validateLink = (url) => SAFE_LINK.test(url.trim())

const defaultLinkOpen =
  md.renderer.rules.link_open ??
  ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const token = tokens[idx]!
  token.attrSet('target', '_blank')
  token.attrSet('rel', 'noopener noreferrer nofollow')
  return defaultLinkOpen(tokens, idx, options, env, self)
}

// Recipe headings are part of the page hierarchy – shift Markdown headings down to h3–h6.
md.renderer.rules.heading_open = (tokens, idx) => {
  const level = Math.min(6, Number(tokens[idx]!.tag.slice(1)) + 2)
  return `<h${level} class="md-heading">`
}
md.renderer.rules.heading_close = (tokens, idx) => {
  const level = Math.min(6, Number(tokens[idx]!.tag.slice(1)) + 2)
  return `</h${level}>`
}

export function renderMarkdown(source: string | null | undefined): string {
  return source ? md.render(source) : ''
}

export function renderMarkdownInline(source: string | null | undefined): string {
  return source ? md.renderInline(source) : ''
}
