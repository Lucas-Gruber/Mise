/**
 * Kitchen equipment and preparation variants (MASTERPROMPT §18, ARCHITECTURE.md
 * "recipe_variants"). Keys are stored as `text` and validated through Zod, so the catalog can
 * grow without database migrations.
 */

/** Label in every supported content language. */
export type LocalizedLabel = { de: string; en: string }

export const VARIANT_KINDS = [
  'manual',
  'thermomix',
  'monsieur_cuisine',
  'kitchen_machine',
  'hand_mixer',
  'airfryer',
  'oven',
  'stove',
  'pressure_cooker',
  'slow_cooker',
  'microwave',
  'grill',
  'other',
] as const
export type VariantKind = (typeof VARIANT_KINDS)[number]

export const VARIANT_KIND_LABELS: Readonly<Record<VariantKind, LocalizedLabel>> = {
  manual: { de: 'Manuell', en: 'Manual' },
  thermomix: { de: 'Thermomix', en: 'Thermomix' },
  monsieur_cuisine: { de: 'Monsieur Cuisine', en: 'Monsieur Cuisine' },
  kitchen_machine: { de: 'Küchenmaschine', en: 'Stand mixer' },
  hand_mixer: { de: 'Handmixer', en: 'Hand mixer' },
  airfryer: { de: 'Heißluftfritteuse', en: 'Air fryer' },
  oven: { de: 'Backofen', en: 'Oven' },
  stove: { de: 'Herd', en: 'Stove' },
  pressure_cooker: { de: 'Schnellkochtopf', en: 'Pressure cooker' },
  slow_cooker: { de: 'Slow Cooker', en: 'Slow cooker' },
  microwave: { de: 'Mikrowelle', en: 'Microwave' },
  grill: { de: 'Grill', en: 'Grill' },
  other: { de: 'Andere', en: 'Other' },
}

/** Broad device class, used for grouping in the UI and profile. */
export const EQUIPMENT_KINDS = [
  'multicooker',
  'kitchen_machine',
  'mixer',
  'airfryer',
  'oven',
  'stove',
  'pressure_cooker',
  'slow_cooker',
  'microwave',
  'grill',
  'other',
] as const
export type EquipmentKind = (typeof EQUIPMENT_KINDS)[number]

export type EquipmentAttachment = { key: string; labels: LocalizedLabel }

export type EquipmentDefinition = {
  key: EquipmentKey
  kind: EquipmentKind
  /** Variant kind a recipe variant for this device usually has. */
  variantKind: VariantKind
  labels: LocalizedLabel
  /** Typical attachments / accessories (`StepSettings.appliance.attachment` uses these keys). */
  attachments: readonly EquipmentAttachment[]
}

export const EQUIPMENT_KEYS = [
  'thermomix_tm5',
  'thermomix_tm6',
  'thermomix_tm7',
  'monsieur_cuisine',
  'kitchen_machine',
  'hand_mixer',
  'airfryer',
  'oven',
  'stove',
  'pressure_cooker',
  'slow_cooker',
  'microwave',
  'grill',
  'other',
] as const
export type EquipmentKey = (typeof EQUIPMENT_KEYS)[number]

const att = (key: string, de: string, en: string): EquipmentAttachment => ({
  key,
  labels: { de, en },
})

const THERMOMIX_ATTACHMENTS = [
  att('butterfly', 'Rühraufsatz (Schmetterling)', 'Butterfly whisk'),
  att('simmering_basket', 'Gareinsatz', 'Simmering basket'),
  att('varoma', 'Varoma', 'Varoma'),
  att('measuring_cup', 'Messbecher', 'Measuring cup'),
  att('spatula', 'Spatel', 'Spatula'),
] as const

const thermomix = (key: EquipmentKey, model: string): EquipmentDefinition => ({
  key,
  kind: 'multicooker',
  variantKind: 'thermomix',
  labels: { de: `Thermomix ${model}`, en: `Thermomix ${model}` },
  attachments: THERMOMIX_ATTACHMENTS,
})

export const EQUIPMENT: Readonly<Record<EquipmentKey, EquipmentDefinition>> = {
  thermomix_tm5: thermomix('thermomix_tm5', 'TM5'),
  thermomix_tm6: thermomix('thermomix_tm6', 'TM6'),
  thermomix_tm7: thermomix('thermomix_tm7', 'TM7'),
  monsieur_cuisine: {
    key: 'monsieur_cuisine',
    kind: 'multicooker',
    variantKind: 'monsieur_cuisine',
    labels: { de: 'Monsieur Cuisine', en: 'Monsieur Cuisine' },
    attachments: [
      att('stirring_attachment', 'Rühraufsatz', 'Stirring attachment'),
      att('cooking_basket', 'Garkorb', 'Cooking basket'),
      att('steamer', 'Dampfgaraufsatz', 'Steamer attachment'),
      att('measuring_cup', 'Messbecher', 'Measuring cup'),
      att('spatula', 'Spatel', 'Spatula'),
    ],
  },
  kitchen_machine: {
    key: 'kitchen_machine',
    kind: 'kitchen_machine',
    variantKind: 'kitchen_machine',
    labels: { de: 'Küchenmaschine', en: 'Stand mixer' },
    attachments: [
      att('dough_hook', 'Knethaken', 'Dough hook'),
      att('flat_beater', 'Flachrührer', 'Flat beater'),
      att('whisk', 'Schneebesen', 'Whisk'),
      att('flex_beater', 'Flexi-Rührer', 'Flex beater'),
      att('meat_grinder', 'Fleischwolf', 'Meat grinder'),
      att('pasta_roller', 'Nudelwalze', 'Pasta roller'),
    ],
  },
  hand_mixer: {
    key: 'hand_mixer',
    kind: 'mixer',
    variantKind: 'hand_mixer',
    labels: { de: 'Handmixer', en: 'Hand mixer' },
    attachments: [
      att('beaters', 'Rührbesen', 'Beaters'),
      att('dough_hooks', 'Knethaken', 'Dough hooks'),
      att('immersion_blender', 'Pürierstab', 'Immersion blender'),
    ],
  },
  airfryer: {
    key: 'airfryer',
    kind: 'airfryer',
    variantKind: 'airfryer',
    labels: { de: 'Heißluftfritteuse', en: 'Air fryer' },
    attachments: [
      att('basket', 'Korb', 'Basket'),
      att('baking_pan', 'Backeinsatz', 'Baking pan'),
      att('rack', 'Grillrost', 'Rack'),
    ],
  },
  oven: {
    key: 'oven',
    kind: 'oven',
    variantKind: 'oven',
    labels: { de: 'Backofen', en: 'Oven' },
    attachments: [
      att('baking_tray', 'Backblech', 'Baking tray'),
      att('wire_rack', 'Gitterrost', 'Wire rack'),
      att('baking_stone', 'Pizzastein', 'Baking stone'),
      att('dutch_oven', 'Gusseisentopf', 'Dutch oven'),
    ],
  },
  stove: {
    key: 'stove',
    kind: 'stove',
    variantKind: 'stove',
    labels: { de: 'Herd', en: 'Stove' },
    attachments: [att('pot', 'Topf', 'Pot'), att('pan', 'Pfanne', 'Pan'), att('wok', 'Wok', 'Wok')],
  },
  pressure_cooker: {
    key: 'pressure_cooker',
    kind: 'pressure_cooker',
    variantKind: 'pressure_cooker',
    labels: { de: 'Schnellkochtopf', en: 'Pressure cooker' },
    attachments: [att('steamer_insert', 'Dämpfeinsatz', 'Steamer insert')],
  },
  slow_cooker: {
    key: 'slow_cooker',
    kind: 'slow_cooker',
    variantKind: 'slow_cooker',
    labels: { de: 'Slow Cooker', en: 'Slow cooker' },
    attachments: [],
  },
  microwave: {
    key: 'microwave',
    kind: 'microwave',
    variantKind: 'microwave',
    labels: { de: 'Mikrowelle', en: 'Microwave' },
    attachments: [att('turntable', 'Drehteller', 'Turntable')],
  },
  grill: {
    key: 'grill',
    kind: 'grill',
    variantKind: 'grill',
    labels: { de: 'Grill', en: 'Grill' },
    attachments: [att('grill_grate', 'Grillrost', 'Grill grate'), att('lid', 'Deckel', 'Lid')],
  },
  other: {
    key: 'other',
    kind: 'other',
    variantKind: 'other',
    labels: { de: 'Anderes Gerät', en: 'Other appliance' },
    attachments: [],
  },
}

export function isEquipmentKey(value: unknown): value is EquipmentKey {
  return typeof value === 'string' && Object.hasOwn(EQUIPMENT, value)
}
