import type { LocalizedLabel } from './equipment'

export * from './equipment'
export * from './oven'

// General recipe constants live here because they are small and shared by schema, UI and MCP.

/** Optional preparation phases (MASTERPROMPT §16). */
export const PHASE_KINDS = [
  'prep',
  'dough',
  'rest',
  'shape',
  'bake',
  'cool',
  'decorate',
  'serve',
  'custom',
] as const
export type PhaseKind = (typeof PHASE_KINDS)[number]

export const PHASE_KIND_LABELS: Readonly<Record<PhaseKind, LocalizedLabel>> = {
  prep: { de: 'Vorbereitung', en: 'Preparation' },
  dough: { de: 'Teig', en: 'Dough' },
  rest: { de: 'Ruhezeit', en: 'Resting' },
  shape: { de: 'Formen', en: 'Shaping' },
  bake: { de: 'Backen', en: 'Baking' },
  cool: { de: 'Abkühlen', en: 'Cooling' },
  decorate: { de: 'Dekorieren', en: 'Decorating' },
  serve: { de: 'Servieren', en: 'Serving' },
  custom: { de: 'Eigene Phase', en: 'Custom phase' },
}

/** GitHub-style alert kinds (MASTERPROMPT §17); mirrors the `alert_kind` pgEnum. */
export const ALERT_KINDS = ['note', 'tip', 'important', 'warning', 'caution'] as const
export type AlertKind = (typeof ALERT_KINDS)[number]

export const ALERT_KIND_META: Readonly<
  Record<AlertKind, { labels: LocalizedLabel; icon: string; marker: string }>
> = {
  note: { labels: { de: 'Hinweis', en: 'Note' }, icon: 'i-lucide-info', marker: 'NOTE' },
  tip: { labels: { de: 'Tipp', en: 'Tip' }, icon: 'i-lucide-lightbulb', marker: 'TIP' },
  important: {
    labels: { de: 'Wichtig', en: 'Important' },
    icon: 'i-lucide-message-square-exclamation-point',
    marker: 'IMPORTANT',
  },
  warning: {
    labels: { de: 'Warnung', en: 'Warning' },
    icon: 'i-lucide-triangle-exclamation-point',
    marker: 'WARNING',
  },
  caution: {
    labels: { de: 'Vorsicht', en: 'Caution' },
    icon: 'i-lucide-octagon-exclamation-point',
    marker: 'CAUTION',
  },
}

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

export const DIFFICULTY_LABELS: Readonly<Record<Difficulty, LocalizedLabel>> = {
  easy: { de: 'Einfach', en: 'Easy' },
  medium: { de: 'Mittel', en: 'Medium' },
  hard: { de: 'Anspruchsvoll', en: 'Hard' },
}

/** Where a recipe comes from (MASTERPROMPT §23: social media is stored as source). */
export const SOURCE_TYPES = [
  'website',
  'blog',
  'cookbook',
  'magazine',
  'tv',
  'video',
  'youtube',
  'tiktok',
  'instagram',
  'facebook',
  'pinterest',
  'family',
  'friend',
  'own',
  'ai',
  'other',
] as const
export type SourceType = (typeof SOURCE_TYPES)[number]

export const SOURCE_TYPE_LABELS: Readonly<Record<SourceType, LocalizedLabel>> = {
  website: { de: 'Website', en: 'Website' },
  blog: { de: 'Blog', en: 'Blog' },
  cookbook: { de: 'Kochbuch', en: 'Cookbook' },
  magazine: { de: 'Zeitschrift', en: 'Magazine' },
  tv: { de: 'Fernsehen', en: 'TV' },
  video: { de: 'Video', en: 'Video' },
  youtube: { de: 'YouTube', en: 'YouTube' },
  tiktok: { de: 'TikTok', en: 'TikTok' },
  instagram: { de: 'Instagram', en: 'Instagram' },
  facebook: { de: 'Facebook', en: 'Facebook' },
  pinterest: { de: 'Pinterest', en: 'Pinterest' },
  family: { de: 'Familienrezept', en: 'Family recipe' },
  friend: { de: 'Von Freunden', en: 'From friends' },
  own: { de: 'Eigenes Rezept', en: 'Own recipe' },
  ai: { de: 'KI-generiert', en: 'AI-generated' },
  other: { de: 'Sonstige', en: 'Other' },
}
