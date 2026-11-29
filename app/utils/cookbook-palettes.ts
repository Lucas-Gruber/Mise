/**
 * Curated cover palettes for typographic cookbook covers.
 *
 * Each palette maps to semantic tokens in `app/assets/css/main.css`
 * (section "Cookbook cover palettes"): `--mise-cover-<name>-bg`, `-ink`, `-ink-soft`
 * and `-spine`, defined for the light and the dark theme. Contrast of ink on bg is
 * verified by `tests/unit/cover-palettes.test.ts`.
 */
export const COVER_PALETTES = [
  'sage',
  'olive',
  'terracotta',
  'linen',
  'plum',
  'ocean',
  'mustard',
  'charcoal',
  'rose',
  'forest',
] as const

export type CoverPalette = (typeof COVER_PALETTES)[number]

export function isCoverPalette(value: unknown): value is CoverPalette {
  return typeof value === 'string' && (COVER_PALETTES as readonly string[]).includes(value)
}

/** Deterministic default palette for an id (or any stable string), via a FNV-1a hash. */
export function paletteFor(id: string): CoverPalette {
  let hash = 0x811c9dc5
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return COVER_PALETTES[(hash >>> 0) % COVER_PALETTES.length]!
}

/** Returns the given palette if valid, otherwise the deterministic default for `fallbackId`. */
export function resolvePalette(
  palette: string | null | undefined,
  fallbackId: string,
): CoverPalette {
  return isCoverPalette(palette) ? palette : paletteFor(fallbackId)
}

/** One entry rendered by `CookbookShelf`. */
export interface CookbookShelfItem {
  id: string
  title: string
  subtitle?: string | null
  coverUrl?: string | null
  palette?: string | null
  recipeCount?: number | null
  shared?: boolean
  to: string
}
