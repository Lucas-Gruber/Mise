import type { LocalizedLabel } from './equipment'

/** Oven heating modes (MASTERPROMPT §19). */
export const OVEN_MODES = [
  'top_bottom',
  'convection',
  'hot_air',
  'grill',
  'fan_grill',
  'top',
  'bottom',
  'pizza',
  'steam',
  'steam_combi',
  'airfryer',
] as const
export type OvenMode = (typeof OVEN_MODES)[number]

export const OVEN_MODE_LABELS: Readonly<Record<OvenMode, LocalizedLabel>> = {
  top_bottom: { de: 'Ober-/Unterhitze', en: 'Top and bottom heat' },
  convection: { de: 'Umluft', en: 'Convection' },
  hot_air: { de: 'Heißluft', en: 'Hot air' },
  grill: { de: 'Grill', en: 'Grill' },
  fan_grill: { de: 'Umluftgrill', en: 'Fan grill' },
  top: { de: 'Oberhitze', en: 'Top heat' },
  bottom: { de: 'Unterhitze', en: 'Bottom heat' },
  pizza: { de: 'Pizzastufe', en: 'Pizza setting' },
  steam: { de: 'Dampfgaren', en: 'Steam' },
  steam_combi: { de: 'Kombidampf', en: 'Steam combination' },
  airfryer: { de: 'Airfry', en: 'Air fry' },
}

/** Rack position, counted from the bottom; exact rack numbers go into `rackNote`. */
export const RACK_POSITIONS = ['bottom', 'lower', 'middle', 'upper', 'top', 'multiple'] as const
export type RackPosition = (typeof RACK_POSITIONS)[number]

export const RACK_POSITION_LABELS: Readonly<Record<RackPosition, LocalizedLabel>> = {
  bottom: { de: 'Unterste Schiene', en: 'Bottom rack' },
  lower: { de: 'Untere Schiene', en: 'Lower rack' },
  middle: { de: 'Mittlere Schiene', en: 'Middle rack' },
  upper: { de: 'Obere Schiene', en: 'Upper rack' },
  top: { de: 'Oberste Schiene', en: 'Top rack' },
  multiple: { de: 'Mehrere Schienen', en: 'Multiple racks' },
}
