/**
 * Unit catalog (see docs/ARCHITECTURE.md, "Einheitenkatalog").
 *
 * Units are stored by stable code. Mass, volume and length units carry a factor to their base
 * unit (g, ml, mm). Count and approximate units are never converted.
 *
 * Note on volume: teaspoon, tablespoon, fluid ounce, cup, pint, quart and gallon use rounded
 * "metric-friendly" US values (5 / 15 / 30 / 240 ml …). They keep the customary ratios
 * (3 tsp = 1 tbsp, 16 tbsp = 1 cup, 2 cups = 1 pint …) and match German TL/EL conventions,
 * which is more useful for cooking than the legal US definitions (deviation < 2 %).
 */

export const UNIT_CODES = [
  // mass (g)
  'mg',
  'g',
  'kg',
  'oz',
  'lb',
  // volume (ml)
  'ml',
  'cl',
  'dl',
  'l',
  'tsp',
  'tbsp',
  'fl_oz',
  'cup',
  'pint',
  'quart',
  'gallon',
  'drop',
  // length (mm)
  'mm',
  'cm',
  'in',
  // count
  'piece',
  'clove',
  'slice',
  'bunch',
  'sprig',
  'stalk',
  'leaf',
  'head',
  'package',
  'sachet',
  'can',
  'jar',
  'bottle',
  'cube',
  'bag',
  'cup_de',
  // approximate
  'pinch',
  'knife_tip',
  'dash',
  'handful',
] as const

export type UnitCode = (typeof UNIT_CODES)[number]

export type UnitDimension = 'mass' | 'volume' | 'length' | 'count' | 'approx'
export type ConvertibleDimension = 'mass' | 'volume' | 'length'
export type UnitSystem = 'metric' | 'imperial' | 'neutral'
export type ScalingModeValue = 'linear' | 'discrete' | 'fixed'
export type UnitLocale = 'de' | 'en'

export type UnitLabel = {
  /** Singular label, e.g. "Zehe" / "clove". */
  one: string
  /** Plural label, e.g. "Zehen" / "cloves". */
  other: string
  /** Short form, e.g. "g", "TL", "Stk.". */
  abbr: string
}

export type UnitDefinition = {
  code: UnitCode
  dimension: UnitDimension
  /** Factor to the base unit of the dimension (g, ml, mm). Only for convertible dimensions. */
  toBase?: number
  system: UnitSystem
  defaultScaling: ScalingModeValue
  /** Whether amounts in this unit are displayed as fractions (½ TL) instead of decimals. */
  fractions: boolean
  /** Whether display uses the abbreviation ("250 g") or the pluralized word ("2 Zehen"). */
  display: 'abbr' | 'word'
  labels: Record<UnitLocale, UnitLabel>
  /** Additional lowercase spellings recognized by the parser (labels and code are implicit). */
  aliases: readonly string[]
}

type Entry = Omit<UnitDefinition, 'code'>

function label(one: string, other: string, abbr: string): UnitLabel {
  return { one, other, abbr }
}

const mass = (toBase: number, system: UnitSystem, fractions: boolean) =>
  ({
    dimension: 'mass',
    toBase,
    system,
    defaultScaling: 'linear',
    fractions,
    display: 'abbr',
  }) as const

const volume = (toBase: number, system: UnitSystem, fractions: boolean) =>
  ({
    dimension: 'volume',
    toBase,
    system,
    defaultScaling: 'linear',
    fractions,
    display: 'abbr',
  }) as const

const length = (toBase: number, system: UnitSystem, fractions: boolean) =>
  ({
    dimension: 'length',
    toBase,
    system,
    defaultScaling: 'linear',
    fractions,
    display: 'abbr',
  }) as const

const count = {
  dimension: 'count',
  system: 'neutral',
  defaultScaling: 'discrete',
  fractions: true,
  display: 'word',
} as const

const approx = {
  dimension: 'approx',
  system: 'neutral',
  defaultScaling: 'discrete',
  fractions: true,
  display: 'word',
} as const

const ENTRIES: { readonly [K in UnitCode]: Entry } = {
  mg: {
    ...mass(0.001, 'metric', false),
    labels: {
      de: label('Milligramm', 'Milligramm', 'mg'),
      en: label('milligram', 'milligrams', 'mg'),
    },
    aliases: ['milligramm', 'milligram', 'milligrams'],
  },
  g: {
    ...mass(1, 'metric', false),
    labels: { de: label('Gramm', 'Gramm', 'g'), en: label('gram', 'grams', 'g') },
    aliases: ['gr', 'gramm', 'gram', 'grams', 'gramme'],
  },
  kg: {
    ...mass(1000, 'metric', false),
    labels: { de: label('Kilogramm', 'Kilogramm', 'kg'), en: label('kilogram', 'kilograms', 'kg') },
    aliases: ['kilo', 'kilos', 'kilogramm', 'kilogram', 'kilograms'],
  },
  oz: {
    ...mass(28.349523125, 'imperial', true),
    labels: { de: label('Unze', 'Unzen', 'oz'), en: label('ounce', 'ounces', 'oz') },
    aliases: ['unze', 'unzen', 'ounce', 'ounces'],
  },
  lb: {
    ...mass(453.59237, 'imperial', true),
    labels: { de: label('Pfund (US)', 'Pfund (US)', 'lb'), en: label('pound', 'pounds', 'lb') },
    aliases: ['lbs', 'pound', 'pounds'],
  },
  ml: {
    ...volume(1, 'metric', false),
    labels: {
      de: label('Milliliter', 'Milliliter', 'ml'),
      en: label('milliliter', 'milliliters', 'ml'),
    },
    aliases: ['milliliter', 'millilitre', 'milliliters', 'millilitres'],
  },
  cl: {
    ...volume(10, 'metric', false),
    labels: {
      de: label('Zentiliter', 'Zentiliter', 'cl'),
      en: label('centiliter', 'centiliters', 'cl'),
    },
    aliases: ['zentiliter', 'centiliter', 'centilitre', 'centiliters', 'centilitres'],
  },
  dl: {
    ...volume(100, 'metric', false),
    labels: {
      de: label('Deziliter', 'Deziliter', 'dl'),
      en: label('deciliter', 'deciliters', 'dl'),
    },
    aliases: ['deziliter', 'deciliter', 'decilitre', 'deciliters', 'decilitres'],
  },
  l: {
    ...volume(1000, 'metric', false),
    labels: { de: label('Liter', 'Liter', 'l'), en: label('liter', 'liters', 'l') },
    aliases: ['ltr', 'liter', 'litre', 'liters', 'litres'],
  },
  tsp: {
    ...volume(5, 'neutral', true),
    labels: {
      de: label('Teelöffel', 'Teelöffel', 'TL'),
      en: label('teaspoon', 'teaspoons', 'tsp'),
    },
    aliases: ['tl', 'teelöffel', 'teaspoon', 'teaspoons', 'tsps'],
  },
  tbsp: {
    ...volume(15, 'neutral', true),
    labels: {
      de: label('Esslöffel', 'Esslöffel', 'EL'),
      en: label('tablespoon', 'tablespoons', 'tbsp'),
    },
    aliases: ['el', 'esslöffel', 'eßlöffel', 'tablespoon', 'tablespoons', 'tbsps', 'tbs', 'tbl'],
  },
  fl_oz: {
    ...volume(30, 'imperial', true),
    labels: {
      de: label('Flüssigunze', 'Flüssigunzen', 'fl oz'),
      en: label('fluid ounce', 'fluid ounces', 'fl oz'),
    },
    aliases: ['fl oz', 'fl. oz', 'floz', 'fluid ounce', 'fluid ounces'],
  },
  cup: {
    ...volume(240, 'imperial', true),
    display: 'word',
    labels: { de: label('Cup', 'Cups', 'Cup'), en: label('cup', 'cups', 'c') },
    aliases: ['cups'],
  },
  pint: {
    ...volume(480, 'imperial', true),
    display: 'word',
    labels: { de: label('Pint', 'Pints', 'pt'), en: label('pint', 'pints', 'pt') },
    aliases: ['pt', 'pints'],
  },
  quart: {
    ...volume(960, 'imperial', true),
    display: 'word',
    labels: { de: label('Quart', 'Quarts', 'qt'), en: label('quart', 'quarts', 'qt') },
    aliases: ['qt', 'quarts'],
  },
  gallon: {
    ...volume(3840, 'imperial', true),
    display: 'word',
    labels: { de: label('Gallone', 'Gallonen', 'gal'), en: label('gallon', 'gallons', 'gal') },
    aliases: ['gal', 'gallone', 'gallonen', 'gallons'],
  },
  drop: {
    ...volume(0.05, 'neutral', false),
    defaultScaling: 'discrete',
    display: 'word',
    labels: { de: label('Tropfen', 'Tropfen', 'Tr.'), en: label('drop', 'drops', 'dr.') },
    aliases: ['tr', 'tropfen', 'drop', 'drops'],
  },
  mm: {
    ...length(1, 'metric', false),
    labels: {
      de: label('Millimeter', 'Millimeter', 'mm'),
      en: label('millimeter', 'millimeters', 'mm'),
    },
    aliases: ['millimeter', 'millimetre', 'millimeters', 'millimetres'],
  },
  cm: {
    ...length(10, 'metric', false),
    labels: {
      de: label('Zentimeter', 'Zentimeter', 'cm'),
      en: label('centimeter', 'centimeters', 'cm'),
    },
    aliases: ['zentimeter', 'centimeter', 'centimetre', 'centimeters', 'centimetres'],
  },
  in: {
    ...length(25.4, 'imperial', true),
    labels: { de: label('Zoll', 'Zoll', 'Zoll'), en: label('inch', 'inches', 'in') },
    aliases: ['zoll', 'inch', 'inches'],
  },
  piece: {
    ...count,
    labels: { de: label('Stück', 'Stück', 'Stk.'), en: label('piece', 'pieces', 'pc.') },
    aliases: ['stk', 'st', 'stück', 'stueck', 'pc', 'pcs', 'piece', 'pieces'],
  },
  clove: {
    ...count,
    labels: { de: label('Zehe', 'Zehen', 'Zehe'), en: label('clove', 'cloves', 'clove') },
    aliases: ['zehe', 'zehen', 'knoblauchzehe', 'knoblauchzehen', 'clove', 'cloves'],
  },
  slice: {
    ...count,
    labels: { de: label('Scheibe', 'Scheiben', 'Sch.'), en: label('slice', 'slices', 'slice') },
    aliases: ['scheibe', 'scheiben', 'slice', 'slices'],
  },
  bunch: {
    ...count,
    labels: { de: label('Bund', 'Bund', 'Bd.'), en: label('bunch', 'bunches', 'bunch') },
    aliases: ['bd', 'bund', 'bunch', 'bunches'],
  },
  sprig: {
    ...count,
    labels: { de: label('Zweig', 'Zweige', 'Zweig'), en: label('sprig', 'sprigs', 'sprig') },
    aliases: ['zweig', 'zweige', 'zweiglein', 'sprig', 'sprigs'],
  },
  stalk: {
    ...count,
    labels: { de: label('Stange', 'Stangen', 'Stg.'), en: label('stalk', 'stalks', 'stalk') },
    aliases: ['stg', 'stange', 'stangen', 'stiel', 'stiele', 'stalk', 'stalks', 'stick', 'sticks'],
  },
  leaf: {
    ...count,
    labels: { de: label('Blatt', 'Blätter', 'Bl.'), en: label('leaf', 'leaves', 'leaf') },
    aliases: ['bl', 'blatt', 'blätter', 'leaf', 'leaves'],
  },
  head: {
    ...count,
    labels: { de: label('Kopf', 'Köpfe', 'Kopf'), en: label('head', 'heads', 'head') },
    aliases: ['kopf', 'köpfe', 'head', 'heads'],
  },
  package: {
    ...count,
    labels: {
      de: label('Packung', 'Packungen', 'Pkg.'),
      en: label('package', 'packages', 'pkg.'),
    },
    aliases: ['pkg', 'pack', 'packung', 'packungen', 'package', 'packages', 'pkgs'],
  },
  sachet: {
    ...count,
    labels: { de: label('Päckchen', 'Päckchen', 'Pck.'), en: label('sachet', 'sachets', 'sachet') },
    aliases: ['pck', 'päckchen', 'pä', 'tütchen', 'sachet', 'sachets', 'packet', 'packets'],
  },
  can: {
    ...count,
    labels: { de: label('Dose', 'Dosen', 'Dose'), en: label('can', 'cans', 'can') },
    aliases: ['dose', 'dosen', 'can', 'cans', 'tin', 'tins'],
  },
  jar: {
    ...count,
    labels: { de: label('Glas', 'Gläser', 'Glas'), en: label('jar', 'jars', 'jar') },
    aliases: ['glas', 'gläser', 'jar', 'jars'],
  },
  bottle: {
    ...count,
    labels: { de: label('Flasche', 'Flaschen', 'Fl.'), en: label('bottle', 'bottles', 'bottle') },
    aliases: ['flasche', 'flaschen', 'bottle', 'bottles'],
  },
  cube: {
    ...count,
    labels: { de: label('Würfel', 'Würfel', 'Würfel'), en: label('cube', 'cubes', 'cube') },
    aliases: ['würfel', 'cube', 'cubes'],
  },
  bag: {
    ...count,
    labels: { de: label('Beutel', 'Beutel', 'Btl.'), en: label('bag', 'bags', 'bag') },
    aliases: ['btl', 'beutel', 'tüte', 'tüten', 'bag', 'bags'],
  },
  cup_de: {
    ...count,
    labels: { de: label('Tasse', 'Tassen', 'Tasse'), en: label('teacup', 'teacups', 'teacup') },
    aliases: ['tasse', 'tassen', 'teacup', 'teacups'],
  },
  pinch: {
    ...approx,
    labels: { de: label('Prise', 'Prisen', 'Pr.'), en: label('pinch', 'pinches', 'pinch') },
    aliases: ['pr', 'prise', 'prisen', 'pinch', 'pinches'],
  },
  knife_tip: {
    ...approx,
    labels: {
      de: label('Messerspitze', 'Messerspitzen', 'Msp.'),
      en: label('knife tip', 'knife tips', 'knife tip'),
    },
    aliases: ['msp', 'messerspitze', 'messerspitzen', 'knife tip', 'knife tips'],
  },
  dash: {
    ...approx,
    labels: { de: label('Schuss', 'Schüsse', 'Schuss'), en: label('dash', 'dashes', 'dash') },
    aliases: ['schuss', 'schüsse', 'spritzer', 'dash', 'dashes', 'splash'],
  },
  handful: {
    ...approx,
    labels: {
      de: label('Handvoll', 'Handvoll', 'Handvoll'),
      en: label('handful', 'handfuls', 'handful'),
    },
    aliases: ['handvoll', 'hand voll', 'handful', 'handfuls'],
  },
}

export const UNITS = Object.freeze(
  Object.fromEntries(UNIT_CODES.map((code) => [code, Object.freeze({ code, ...ENTRIES[code] })])),
) as { readonly [K in UnitCode]: Readonly<UnitDefinition> & { readonly code: K } }

const UNIT_CODE_SET: ReadonlySet<string> = new Set(UNIT_CODES)

export function isUnitCode(value: unknown): value is UnitCode {
  return typeof value === 'string' && UNIT_CODE_SET.has(value)
}

export function getUnit(code: UnitCode): Readonly<UnitDefinition> {
  return UNITS[code]
}

/** Normalizes a unit spelling for lookup: lowercase, trimmed, trailing dot removed. */
export function normalizeUnitAlias(text: string): string {
  return text.trim().toLocaleLowerCase('de').replace(/\s+/g, ' ').replace(/\.$/, '')
}

function buildAliasIndex(): Map<string, UnitCode> {
  const index = new Map<string, UnitCode>()
  const add = (alias: string, code: UnitCode) => {
    const key = normalizeUnitAlias(alias)
    // First registration wins, so explicit codes and earlier units take precedence.
    if (key && !index.has(key)) index.set(key, code)
  }
  for (const code of UNIT_CODES) add(code, code)
  for (const code of UNIT_CODES) {
    const unit = UNITS[code]
    for (const alias of unit.aliases) add(alias, code)
  }
  for (const code of UNIT_CODES) {
    const unit = UNITS[code]
    for (const locale of ['de', 'en'] as const) {
      const { one, other, abbr } = unit.labels[locale]
      add(abbr, code)
      add(one, code)
      add(other, code)
    }
  }
  return index
}

const ALIAS_INDEX = buildAliasIndex()

/** Every known spelling, longest first (useful for prefix matching in the parser). */
export const UNIT_ALIASES_BY_LENGTH: readonly (readonly [string, UnitCode])[] = [
  ...ALIAS_INDEX.entries(),
].sort((a, b) => b[0].length - a[0].length)

/** Looks up a unit by code, label, abbreviation or alias (case-insensitive). */
export function findUnitByAlias(text: string): UnitCode | null {
  return ALIAS_INDEX.get(normalizeUnitAlias(text)) ?? null
}
