import type { InjectionKey, Ref } from 'vue'
import { computed, inject, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import type {
  AlertKind,
  Difficulty,
  EquipmentKey,
  OvenMode,
  PhaseKind,
  RackPosition,
  SourceType,
  VariantKind,
} from '#shared/constants'
import { VARIANT_KIND_LABELS } from '#shared/constants'
import { formatQuantity, parseQuantity } from '#shared/quantity'
import { formatSeconds, formatTimeSpan, semanticValidate } from '#shared/recipe'
import type { Quantity, QuantityKind, ScalingMode } from '#shared/schemas/quantity'
import {
  RecipeDocumentInput,
  type NUTRITION_BASES,
  type RECIPE_STATUSES,
  type RecipeDocumentInputRaw,
  type YIELD_UNITS,
} from '#shared/schemas/recipe'
import { UNIT_CODES, getUnit } from '#shared/units'
import type { UnitCode, UnitDimension, UnitLocale } from '#shared/units'
import type { RecipeView, RecipeWriteResult } from './useRecipes'

export type RecipeStatusValue = (typeof RECIPE_STATUSES)[number]
export type YieldUnitValue = (typeof YIELD_UNITS)[number]
export type NutritionBasisValue = (typeof NUTRITION_BASES)[number]

/**
 * Recipe editor state (MASTERPROMPT §12–19).
 *
 * The first part of this file is pure and framework-free (tested in tests/unit/recipe-editor):
 * it converts a canonical recipe document into an editable draft and back. Every draft entity
 * keeps the fields the editor does not manage in `extra`, so saving an existing recipe never
 * drops data such as provenance or images.
 *
 * Normalisations when converting back (documented in the editor tests):
 * - strings are trimmed; empty optional strings, empty arrays and `null` values are omitted;
 * - completely blank ingredient rows, ingredient groups, steps, alerts and step overrides
 *   (variant set, nothing changed) are dropped;
 * - a quantity's original `text` is dropped once the quantity was edited (it would be stale).
 */

// ------------------------------------------------------------------------------------------------
// Draft model
// ------------------------------------------------------------------------------------------------

export type EditorExtra = Record<string, unknown>
export type EditorLocale = UnitLocale

export interface DraftQuantity {
  kind: QuantityKind
  value: number | null
  min: number | null
  max: number | null
  unit: UnitCode | null
  /** Free unit outside the catalog ("Becher"). */
  unitText: string
  /** null = the unit's default scaling. */
  scaling: ScalingMode | null
  /** Original wording; dropped as soon as the quantity is edited. */
  text?: string
}

export interface DraftIngredient {
  id: string
  /** Fast-entry line ("250 g Mehl, gesiebt"); structured fields are the source of truth. */
  line: string
  name: string
  preparation: string
  note: string
  quantity: DraftQuantity
  optional: boolean
  variantId: string | null
  extra: EditorExtra
}

export interface DraftIngredientGroup {
  id: string
  title: string
  ingredients: DraftIngredient[]
  extra: EditorExtra
}

export type DraftAmountMode = 'full' | 'fraction' | 'quantity' | 'remaining'

export interface DraftStepIngredient {
  uid: string
  ingredientId: string
  mode: DraftAmountMode
  fraction: number | null
  /** Text input for mode "quantity" ("50 g"). */
  quantityLine: string
  quantity: DraftQuantity
  note: string
  extra: EditorExtra
}

export interface DraftTimer {
  uid: string
  id: string
  label: string
  seconds: number | null
  maxSeconds: number | null
  extra: EditorExtra
}

export interface DraftSettings {
  duration: { min: number | null; max: number | null; extra: EditorExtra }
  timers: DraftTimer[]
  temperature: {
    value: number | null
    min: number | null
    max: number | null
    unit: 'C' | 'F'
    extra: EditorExtra
  }
  oven: {
    mode: OvenMode | null
    preheat: boolean | null
    rack: RackPosition | null
    extra: EditorExtra
  }
  appliance: {
    equipmentKey: EquipmentKey | null
    attachment: string
    speed: number | null
    speedMax: number | null
    reverse: boolean | null
    extra: EditorExtra
  }
  extra: EditorExtra
}

export interface DraftAlert {
  uid: string
  /** Original id, only sent back when the alert had one. */
  id: string | null
  kind: AlertKind
  title: string
  body: string
  variantId: string | null
  extra: EditorExtra
}

/**
 * Variant-specific replacement of a shared step (`StepVariantOverride`). Empty title/body keep the
 * step's own text; `hasSettings` = the override replaces the step settings with `settings`
 * (possibly with none at all), otherwise the step settings apply unchanged.
 */
export interface DraftOverride {
  uid: string
  variantId: string
  omit: boolean
  title: string
  body: string
  hasSettings: boolean
  settings: DraftSettings
  extra: EditorExtra
}

export interface DraftStep {
  id: string
  title: string
  body: string
  variantId: string | null
  ingredients: DraftStepIngredient[]
  settings: DraftSettings
  alerts: DraftAlert[]
  overrides: DraftOverride[]
  extra: EditorExtra
}

export interface DraftPhase {
  id: string
  kind: PhaseKind | null
  title: string
  description: string
  steps: DraftStep[]
  alerts: DraftAlert[]
  extra: EditorExtra
}

export interface DraftVariant {
  id: string
  kind: VariantKind
  label: string
  isBase: boolean
  equipmentKey: EquipmentKey | null
  extra: EditorExtra
}

/** Category reference: an existing category (`id`) or a name the server resolves. */
export interface DraftCategory {
  id: string | null
  /** Display name; `null` when the reference carried only an id. */
  name: string | null
}

export interface DraftTool {
  uid: string
  name: string
  equipmentKey: EquipmentKey | null
  note: string
  extra: EditorExtra
}

export const EDITOR_NUTRIENT_KEYS = [
  'energyKcal',
  'energyKj',
  'protein',
  'carbohydrates',
  'sugar',
  'fat',
  'saturatedFat',
  'fiber',
  'salt',
] as const
export type EditorNutrientKey = (typeof EDITOR_NUTRIENT_KEYS)[number]

export interface DraftNutrition {
  basis: NutritionBasisValue
  values: Record<EditorNutrientKey, number | null>
  extra: EditorExtra
}

export const EDITOR_TIME_KEYS = ['prep', 'cook', 'bake', 'rest', 'chill', 'total'] as const
export type EditorTimeKey = (typeof EDITOR_TIME_KEYS)[number]
export type DraftSpan = { min: number | null; max: number | null }

export interface EditorDraft {
  title: string
  description: string
  status: RecipeStatusValue
  yield: {
    amount: number | null
    unit: YieldUnitValue
    label: string
    scalable: boolean
    extra: EditorExtra
  }
  difficulty: Difficulty | null
  times: Record<EditorTimeKey, DraftSpan>
  timesExtra: EditorExtra
  tags: string[]
  categories: DraftCategory[]
  tools: DraftTool[]
  nutrition: DraftNutrition
  source: {
    type: SourceType | null
    name: string
    url: string
    author: string
    extra: EditorExtra
  }
  storage: {
    instructions: string
    shelfLifeText: string
    shelfLifeDays: number | null
    extra: EditorExtra
  }
  variants: DraftVariant[]
  ingredientGroups: DraftIngredientGroup[]
  usePhases: boolean
  phases: DraftPhase[]
  steps: DraftStep[]
  alerts: DraftAlert[]
  /** Unmanaged top-level fields (language, images, provenance, authorName …). */
  extra: EditorExtra
}

/** Parsed recipe document (input or server output) the draft is built from. */
export type EditorSourceDocument = Partial<RecipeDocumentInput> & Record<string, unknown>

// ------------------------------------------------------------------------------------------------
// Select options
// ------------------------------------------------------------------------------------------------

/** Option of the editor select; `value: null` is the "none" choice, `type: 'label'` a heading. */
export type EditorSelectItem<T extends string> =
  { value: T | null; label: string; icon?: string } | { type: 'label'; label: string }

const UNIT_GROUPS: readonly UnitDimension[] = ['mass', 'volume', 'count', 'approx', 'length']

/** Unit choices grouped by dimension, labelled "Teelöffel (TL)". */
export function editorUnitOptions(
  locale: EditorLocale,
  groupLabel: (dimension: UnitDimension) => string,
  noneLabel: string,
): EditorSelectItem<UnitCode>[] {
  const items: EditorSelectItem<UnitCode>[] = [{ value: null, label: noneLabel }]
  for (const dimension of UNIT_GROUPS) {
    items.push({ type: 'label', label: groupLabel(dimension) })
    for (const code of UNIT_CODES) {
      const unit = getUnit(code)
      if (unit.dimension !== dimension) continue
      const { one, abbr } = unit.labels[locale]
      items.push({ value: code, label: one === abbr ? one : `${one} (${abbr})` })
    }
  }
  return items
}

/** Display name of a variant: its label, else the localized kind. */
export function variantLabel(
  v: Pick<DraftVariant, 'label' | 'kind'>,
  locale: EditorLocale,
): string {
  return v.label.trim() || VARIANT_KIND_LABELS[v.kind][locale]
}

/** Options from a `{ key: { de, en } }` label map. */
export function editorLabelOptions<T extends string>(
  keys: readonly T[],
  labels: Readonly<Record<T, { de: string; en: string }>>,
  locale: EditorLocale,
): EditorSelectItem<T>[] {
  return keys.map((key) => ({ value: key, label: labels[key][locale] }))
}

// ------------------------------------------------------------------------------------------------
// Small helpers
// ------------------------------------------------------------------------------------------------

let localCounter = 0
/** New agent-local key (matches LocalRef), mapped to a UUID by the server on save. */
export function editorLocalId(prefix = 'n'): string {
  localCounter = (localCounter + 1) % 1_000_000
  const random = Math.random().toString(36).slice(2, 8)
  return `${prefix}${Date.now().toString(36)}${localCounter.toString(36)}${random}`
}

function omit(source: object | null | undefined, keys: readonly string[]): EditorExtra {
  const out: EditorExtra = {}
  if (!source) return out
  for (const [k, v] of Object.entries(source)) {
    if (!keys.includes(k) && v !== undefined) out[k] = v
  }
  return out
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const isEmptyObject = (o: object) => Object.keys(o).length === 0

/** Copies `value` into `target[key]` unless it is empty. */
function put(target: Record<string, unknown>, key: string, value: unknown) {
  if (value === undefined || value === null) return
  if (typeof value === 'string' && value.trim() === '') return
  if (Array.isArray(value) && value.length === 0) return
  target[key] = typeof value === 'string' ? value.trim() : value
}

// ------------------------------------------------------------------------------------------------
// Quantities
// ------------------------------------------------------------------------------------------------

export function emptyDraftQuantity(): DraftQuantity {
  return {
    kind: 'unspecified',
    value: null,
    min: null,
    max: null,
    unit: null,
    unitText: '',
    scaling: null,
  }
}

export function draftQuantityFrom(q: Partial<Quantity> | null | undefined): DraftQuantity {
  const d = emptyDraftQuantity()
  if (!q || !q.kind) return d
  d.kind = q.kind
  d.unit = (q.unit ?? null) as UnitCode | null
  d.unitText = str(q.unitText)
  d.scaling = q.scaling ?? null
  if (q.text !== undefined) d.text = q.text
  const any = q as { value?: number; min?: number; max?: number }
  if (q.kind === 'exact') d.value = num(any.value)
  if (q.kind === 'range') {
    d.min = num(any.min)
    d.max = num(any.max)
  }
  return d
}

/** Converts a draft quantity back. Missing numbers stay missing so the schema reports them. */
export function quantityFromDraft(d: DraftQuantity): Record<string, unknown> {
  const q: Record<string, unknown> = { kind: d.kind }
  if (d.kind === 'exact') q.value = d.value ?? undefined
  if (d.kind === 'range') {
    q.min = d.min ?? undefined
    q.max = d.max ?? undefined
  }
  q.unit = d.unit
  put(q, 'unitText', d.unitText)
  if (d.text !== undefined) q.text = d.text
  if (d.scaling) q.scaling = d.scaling
  return Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined))
}

/** Display text of a draft quantity, e.g. "½ TL", "100–150 g", "nach Geschmack" or "". */
export function formatDraftQuantity(d: DraftQuantity, locale: EditorLocale): string {
  if (d.kind === 'exact' && d.value === null) return ''
  if (d.kind === 'range' && (d.min === null || d.max === null)) return ''
  const f = formatQuantity(
    {
      kind: d.kind,
      value: d.value ?? undefined,
      min: d.min ?? undefined,
      max: d.max ?? undefined,
      unit: d.unit,
      unitText: d.unitText || undefined,
      approximate: false,
    },
    { locale },
  )
  return [f.amount, f.unit].filter(Boolean).join(' ')
}

/** Parses a free quantity text such as "50 g" (step partial amounts). */
export function parseDraftQuantity(text: string, locale: EditorLocale): DraftQuantity {
  if (!text.trim()) return emptyDraftQuantity()
  const { quantity, rest } = parseQuantity(text, locale)
  const d = draftQuantityFrom({ ...quantity, text: undefined })
  if (rest && d.unit === null && (d.kind === 'exact' || d.kind === 'range')) d.unitText = rest
  return d
}

// ------------------------------------------------------------------------------------------------
// Fast ingredient entry
// ------------------------------------------------------------------------------------------------

export interface ParsedIngredientLine {
  quantity: DraftQuantity
  name: string
  preparation: string
  /** true when the line marks the ingredient as optional ("(optional)"). */
  optional: boolean
}

const OPTIONAL_MARKERS = [/\s*\((?:optional|opt\.)\)/iu, /\s*,\s*(?:optional|opt\.)\s*$/iu]

/**
 * Parses a fast-entry line: "250 g Mehl" → 250 g + "Mehl"; "½ TL Salz, fein" → ½ TL + "Salz" +
 * preparation "fein"; "Pfeffer nach Geschmack" → to taste + "Pfeffer"; "(optional)" marks the
 * ingredient as optional.
 */
export function parseIngredientLine(line: string, locale: EditorLocale): ParsedIngredientLine {
  let text = line.trim()
  let optional = false
  for (const marker of OPTIONAL_MARKERS) {
    if (marker.test(text)) {
      optional = true
      text = text.replace(marker, '').trim()
    }
  }
  const { quantity, rest } = parseQuantity(text, locale)
  const comma = rest.indexOf(',')
  const name = (comma >= 0 ? rest.slice(0, comma) : rest).trim()
  const preparation = comma >= 0 ? rest.slice(comma + 1).trim() : ''
  return {
    quantity: draftQuantityFrom({ ...quantity, text: undefined }),
    name,
    preparation,
    optional,
  }
}

/** Builds the fast-entry line shown for structured ingredient data. */
export function composeIngredientLine(
  i: Pick<DraftIngredient, 'name' | 'preparation' | 'quantity'>,
  locale: EditorLocale,
): string {
  const amount = formatDraftQuantity(i.quantity, locale)
  const named = [i.name.trim(), i.preparation.trim()].filter(Boolean).join(', ')
  if (i.quantity.kind === 'to_taste' || i.quantity.kind === 'as_needed') {
    return [named, amount].filter(Boolean).join(' ')
  }
  return [amount, named].filter(Boolean).join(' ')
}

/** Applies a parsed line to an ingredient (keeps an explicit scaling when the unit is unchanged). */
export function applyIngredientLine(
  ingredient: DraftIngredient,
  line: string,
  locale: EditorLocale,
) {
  const parsed = parseIngredientLine(line, locale)
  const previous = ingredient.quantity
  ingredient.line = line
  ingredient.name = parsed.name
  ingredient.preparation = parsed.preparation
  ingredient.quantity = {
    ...parsed.quantity,
    scaling: previous.unit === parsed.quantity.unit ? previous.scaling : null,
  }
  if (parsed.optional) ingredient.optional = true
}

// ------------------------------------------------------------------------------------------------
// Numbers and durations
// ------------------------------------------------------------------------------------------------

export type EditorRange = { min: number; max?: number }

/** Parses "1,5", "1.5", "½", "1 1/2" → number; "" → null; anything else → undefined. */
export function editorParseNumber(text: string, locale: EditorLocale): number | null | undefined {
  const range = editorParseNumberRange(text, locale)
  if (range === null || range === undefined) return range
  return range.max === undefined ? range.min : undefined
}

/** Parses "180", "160–180", "160 bis 180 °C" → { min, max? }; "" → null; invalid → undefined. */
export function editorParseNumberRange(
  text: string,
  locale: EditorLocale,
): EditorRange | null | undefined {
  const cleaned = text.replace(/°\s*[cf]?/giu, '').trim()
  if (!cleaned) return null
  const { quantity, rest } = parseQuantity(cleaned, locale)
  if (rest !== '' || quantity.unit !== null) return undefined
  if (quantity.kind === 'exact') return { min: quantity.value }
  if (quantity.kind === 'range') return { min: quantity.min, max: quantity.max }
  return undefined
}

/** Formats a number for an input field ("1,5" in German). */
export function editorFormatNumber(value: number | null, locale: EditorLocale): string {
  if (value === null) return ''
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 3, useGrouping: false }).format(
    value,
  )
}

export function editorFormatNumberRange(
  min: number | null,
  max: number | null,
  locale: EditorLocale,
): string {
  if (min === null) return ''
  if (max === null || max === min) return editorFormatNumber(min, locale)
  return `${editorFormatNumber(min, locale)}–${editorFormatNumber(max, locale)}`
}

export type DurationBase = 'minutes' | 'seconds'

const DURATION_UNITS: readonly [RegExp, number][] = [
  [/^(?:d|tag|tage|tagen|day|days)$/u, 86_400],
  [/^(?:h|std|stunde|stunden|hour|hours|hr|hrs)$/u, 3600],
  [/^(?:m|min|mins|minute|minuten|minutes)$/u, 60],
  [/^(?:s|sek|sec|secs|sekunde|sekunden|second|seconds)$/u, 1],
]

function unitSeconds(token: string): number | undefined {
  const t = token.replace(/\.$/u, '')
  return DURATION_UNITS.find(([re]) => re.test(t))?.[1]
}

/** Parses one side of a duration, returning seconds and the last explicit unit (in seconds). */
function parseDurationPart(
  text: string,
  base: DurationBase,
  fallbackUnit: number,
): { seconds: number; unit: number | null } | undefined {
  const t = text.trim()
  const clock = /^(\d+):(\d{1,2})(?::(\d{1,2}))?$/u.exec(t)
  if (clock) {
    const [a, b, c] = [Number(clock[1]), Number(clock[2]), clock[3] ? Number(clock[3]) : null]
    if (c !== null) return { seconds: a * 3600 + b * 60 + c, unit: 1 }
    return base === 'minutes'
      ? { seconds: a * 3600 + b * 60, unit: 60 }
      : { seconds: a * 60 + b, unit: 1 }
  }
  const token = /(\d+(?:\.\d+)?|\.\d+)\s*([a-zäöü]+\.?)?/gu
  let pos = 0
  let seconds = 0
  let lastUnit: number | null = null
  let any = false
  for (let m = token.exec(t); m; m = token.exec(t)) {
    const between = t.slice(pos, m.index).trim()
    if (between && !/^(?:und|and|,)$/u.test(between)) return undefined
    const value = Number(m[1])
    let unit: number | undefined
    if (m[2]) {
      unit = unitSeconds(m[2])
      if (unit === undefined) return undefined
      lastUnit = unit
    } else {
      // A bare number after "1 Std." means minutes, after "2 Min." seconds.
      unit =
        lastUnit !== null ? (lastUnit === 86_400 ? 3600 : lastUnit === 3600 ? 60 : 1) : fallbackUnit
    }
    seconds += value * unit
    pos = m.index + m[0].length
    any = true
  }
  if (!any || t.slice(pos).trim()) return undefined
  return { seconds, unit: lastUnit }
}

/**
 * Friendly duration input: "90", "1:30", "1 Std. 30 Min.", "1,5 h", "20–25", "20 bis 25 Min.".
 * Bare numbers are minutes. With base "seconds", "1:30" means 1 min 30 s and "10 s" is allowed.
 * Returns the value in the base unit; "" → null; unparsable → undefined.
 */
export function editorParseDuration(
  text: string,
  base: DurationBase,
): EditorRange | null | undefined {
  const t = text
    .toLocaleLowerCase('de')
    .replace(/(\d),(\d)/gu, '$1.$2')
    .replace(/^(?:ca\.?|circa|etwa|about|approx\.?)\s*/u, '')
    .trim()
  if (!t) return null
  const parts = t.split(/\s*(?:–|—|-|\bbis\b|\bto\b)\s*/u).filter((p) => p !== '')
  if (parts.length === 0 || parts.length > 2) return undefined
  const toBase = (s: number) => Math.round(base === 'minutes' ? s / 60 : s)
  if (parts.length === 1) {
    const one = parseDurationPart(parts[0]!, base, 60)
    return one ? { min: toBase(one.seconds) } : undefined
  }
  const right = parseDurationPart(parts[1]!, base, 60)
  if (!right) return undefined
  const left = parseDurationPart(parts[0]!, base, right.unit ?? 60)
  if (!left) return undefined
  const min = toBase(left.seconds)
  const max = toBase(right.seconds)
  if (max < min) return undefined
  return max === min ? { min } : { min, max }
}

/** Formats a duration for an input field so that it parses back to the same value. */
export function editorFormatDuration(
  min: number | null,
  max: number | null,
  base: DurationBase,
  locale: EditorLocale,
): string {
  if (min === null) return ''
  if (base === 'minutes') return formatTimeSpan({ min, max: max ?? undefined }, locale)
  const one = (s: number) => formatSeconds(s, { style: 'text', locale })
  return max === null || max === min ? one(min) : `${one(min)} – ${one(max)}`
}

// ------------------------------------------------------------------------------------------------
// Factories
// ------------------------------------------------------------------------------------------------

export function newDraftIngredient(): DraftIngredient {
  return {
    id: editorLocalId('i'),
    line: '',
    name: '',
    preparation: '',
    note: '',
    quantity: emptyDraftQuantity(),
    optional: false,
    variantId: null,
    extra: {},
  }
}

export function newDraftIngredientGroup(withRow = true): DraftIngredientGroup {
  return {
    id: editorLocalId('g'),
    title: '',
    ingredients: withRow ? [newDraftIngredient()] : [],
    extra: {},
  }
}

export function emptyDraftSettings(): DraftSettings {
  return {
    duration: { min: null, max: null, extra: {} },
    timers: [],
    temperature: { value: null, min: null, max: null, unit: 'C', extra: {} },
    oven: { mode: null, preheat: null, rack: null, extra: {} },
    appliance: {
      equipmentKey: null,
      attachment: '',
      speed: null,
      speedMax: null,
      reverse: null,
      extra: {},
    },
    extra: {},
  }
}

export function newDraftStep(): DraftStep {
  return {
    id: editorLocalId('s'),
    title: '',
    body: '',
    variantId: null,
    ingredients: [],
    settings: emptyDraftSettings(),
    alerts: [],
    overrides: [],
    extra: {},
  }
}

export function newDraftOverride(variantId: string): DraftOverride {
  return {
    uid: editorLocalId('o'),
    variantId,
    omit: false,
    title: '',
    body: '',
    hasSettings: false,
    settings: emptyDraftSettings(),
    extra: {},
  }
}

/**
 * Deep copy of step settings for an override. Timers get new ids so that every timer in the
 * draft has a unique uid (DOM ids, error placement).
 */
export function cloneDraftSettings(settings: DraftSettings): DraftSettings {
  const copy = JSON.parse(JSON.stringify(settings)) as DraftSettings
  copy.timers = copy.timers.map((timer) => {
    const id = editorLocalId('t')
    return { ...timer, uid: id, id }
  })
  return copy
}

export function newDraftPhase(title = ''): DraftPhase {
  return {
    id: editorLocalId('p'),
    kind: null,
    title,
    description: '',
    steps: [newDraftStep()],
    alerts: [],
    extra: {},
  }
}

export function newDraftAlert(kind: AlertKind = 'tip'): DraftAlert {
  const uid = editorLocalId('a')
  return { uid, id: null, kind, title: '', body: '', variantId: null, extra: {} }
}

export function newDraftTimer(): DraftTimer {
  const id = editorLocalId('t')
  return { uid: id, id, label: '', seconds: null, maxSeconds: null, extra: {} }
}

export function newDraftStepIngredient(ingredientId: string): DraftStepIngredient {
  return {
    uid: editorLocalId('r'),
    ingredientId,
    mode: 'full',
    fraction: null,
    quantityLine: '',
    quantity: emptyDraftQuantity(),
    note: '',
    extra: {},
  }
}

export function newDraftVariant(kind: VariantKind = 'manual'): DraftVariant {
  return { id: editorLocalId('v'), kind, label: '', isBase: false, equipmentKey: null, extra: {} }
}

export function newDraftTool(): DraftTool {
  return { uid: editorLocalId('u'), name: '', equipmentKey: null, note: '', extra: {} }
}

export function emptyDraftNutrition(): DraftNutrition {
  return {
    basis: 'per_serving',
    values: Object.fromEntries(EDITOR_NUTRIENT_KEYS.map((k) => [k, null])) as Record<
      EditorNutrientKey,
      number | null
    >,
    extra: {},
  }
}

function emptyTimes(): Record<EditorTimeKey, DraftSpan> {
  return Object.fromEntries(EDITOR_TIME_KEYS.map((k) => [k, { min: null, max: null }])) as Record<
    EditorTimeKey,
    DraftSpan
  >
}

/** Draft of a new recipe: one untitled ingredient group with an empty row and one empty step. */
export function emptyEditorDraft(language?: string): EditorDraft {
  return {
    title: '',
    description: '',
    status: 'draft',
    yield: { amount: 4, unit: 'servings', label: '', scalable: true, extra: {} },
    difficulty: null,
    times: emptyTimes(),
    timesExtra: {},
    tags: [],
    categories: [],
    tools: [],
    nutrition: emptyDraftNutrition(),
    source: { type: null, name: '', url: '', author: '', extra: {} },
    storage: { instructions: '', shelfLifeText: '', shelfLifeDays: null, extra: {} },
    variants: [],
    ingredientGroups: [newDraftIngredientGroup()],
    usePhases: false,
    phases: [],
    steps: [newDraftStep()],
    alerts: [],
    extra: language ? { language } : {},
  }
}

// ------------------------------------------------------------------------------------------------
// Document → draft
// ------------------------------------------------------------------------------------------------

/** Server-side metadata that is never sent back. */
export const EDITOR_META_KEYS = [
  'id',
  'ownerId',
  'revision',
  'needsReview',
  'totalTimeMinutes',
  'duplicatedFromRecipeId',
  'createdAt',
  'updatedAt',
  'permissions',
] as const

const ROOT_MANAGED = [
  'title',
  'description',
  'status',
  'yield',
  'difficulty',
  'times',
  'tags',
  'categories',
  'tools',
  'nutrition',
  'source',
  'storage',
  'variants',
  'ingredientGroups',
  'phases',
  'steps',
  'alerts',
  ...EDITOR_META_KEYS,
] as const

type AnyRecord = Record<string, unknown>
const asRecord = (v: unknown): AnyRecord => (v && typeof v === 'object' ? (v as AnyRecord) : {})
const asArray = (v: unknown): AnyRecord[] => (Array.isArray(v) ? (v as AnyRecord[]) : [])

function alertToDraft(a: AnyRecord): DraftAlert {
  const id = typeof a.id === 'string' ? a.id : null
  return {
    uid: id ?? editorLocalId('a'),
    id,
    kind: (a.kind as AlertKind) ?? 'note',
    title: str(a.title),
    body: str(a.body),
    variantId: typeof a.variantId === 'string' ? a.variantId : null,
    extra: omit(a, ['id', 'kind', 'title', 'body', 'variantId']),
  }
}

/** `uidPrefix` keeps timer uids unique when an override reuses the step's timer ids. */
function settingsToDraft(raw: unknown, uidPrefix = ''): DraftSettings {
  const s = asRecord(raw)
  const d = emptyDraftSettings()
  const duration = asRecord(s.duration)
  d.duration = {
    min: num(duration.min),
    max: num(duration.max),
    extra: omit(duration, ['min', 'max']),
  }
  d.timers = asArray(s.timers).map((t) => {
    const id = str(t.id) || editorLocalId('t')
    return {
      uid: `${uidPrefix}${id}`,
      id,
      label: str(t.label),
      seconds: num(t.seconds),
      maxSeconds: num(t.maxSeconds),
      extra: omit(t, ['id', 'label', 'seconds', 'maxSeconds']),
    }
  })
  const temp = asRecord(s.temperature)
  d.temperature = {
    value: num(temp.value),
    min: num(temp.min),
    max: num(temp.max),
    unit: temp.unit === 'F' ? 'F' : 'C',
    extra: omit(temp, ['value', 'min', 'max', 'unit']),
  }
  const oven = asRecord(s.oven)
  d.oven = {
    mode: (oven.mode as OvenMode) ?? null,
    preheat: typeof oven.preheat === 'boolean' ? oven.preheat : null,
    rack: (oven.rack as RackPosition) ?? null,
    extra: omit(oven, ['mode', 'preheat', 'rack']),
  }
  const app = asRecord(s.appliance)
  d.appliance = {
    equipmentKey: (app.equipmentKey as EquipmentKey) ?? null,
    attachment: str(app.attachment),
    speed: num(app.speed),
    speedMax: num(app.speedMax),
    reverse: typeof app.reverse === 'boolean' ? app.reverse : null,
    extra: omit(app, ['equipmentKey', 'attachment', 'speed', 'speedMax', 'reverse']),
  }
  d.extra = omit(s, ['duration', 'timers', 'temperature', 'oven', 'appliance'])
  return d
}

function overrideToDraft(o: AnyRecord): DraftOverride {
  const uid = editorLocalId('o')
  return {
    uid,
    variantId: str(o.variantId),
    omit: o.omit === true,
    title: str(o.title),
    body: str(o.body),
    hasSettings: o.settings !== undefined && o.settings !== null,
    settings: settingsToDraft(o.settings, `${uid}-`),
    extra: omit(o, ['variantId', 'omit', 'title', 'body', 'settings']),
  }
}

function stepToDraft(s: AnyRecord, locale: EditorLocale): DraftStep {
  return {
    id: str(s.id) || editorLocalId('s'),
    title: str(s.title),
    body: str(s.body),
    variantId: typeof s.variantId === 'string' ? s.variantId : null,
    ingredients: asArray(s.ingredients).map((r) => {
      const amount = asRecord(r.amount)
      const mode = (amount.mode as DraftAmountMode) ?? 'full'
      const quantity = draftQuantityFrom(asRecord(amount.quantity) as Partial<Quantity>)
      return {
        uid: editorLocalId('r'),
        ingredientId: str(r.ingredientId),
        mode,
        fraction: mode === 'fraction' ? num(amount.fraction) : null,
        quantityLine: mode === 'quantity' ? formatDraftQuantity(quantity, locale) : '',
        quantity,
        note: str(r.note),
        extra: omit(r, ['ingredientId', 'amount', 'note']),
      }
    }),
    settings: settingsToDraft(s.settings),
    alerts: asArray(s.alerts).map(alertToDraft),
    overrides: asArray(s.overrides).map(overrideToDraft),
    extra: omit(s, [
      'id',
      'title',
      'body',
      'variantId',
      'ingredients',
      'settings',
      'alerts',
      'overrides',
    ]),
  }
}

/** Builds the editable draft of an existing (parsed) recipe document. */
export function draftFromDocument(source: EditorSourceDocument, locale: EditorLocale): EditorDraft {
  const doc = source as AnyRecord
  const draft = emptyEditorDraft()

  draft.title = str(doc.title)
  draft.description = str(doc.description)
  draft.status = doc.status === 'published' ? 'published' : 'draft'

  const y = doc.yield ? asRecord(doc.yield) : null
  draft.yield = y
    ? {
        amount: num(y.amount),
        unit: (y.unit as YieldUnitValue) ?? 'servings',
        label: str(y.label),
        scalable: y.scalable !== false,
        extra: omit(y, ['amount', 'unit', 'label', 'scalable']),
      }
    : { amount: null, unit: 'servings', label: '', scalable: true, extra: {} }

  draft.difficulty = (doc.difficulty as Difficulty) ?? null
  const times = asRecord(doc.times)
  for (const key of EDITOR_TIME_KEYS) {
    const span = asRecord(times[key])
    draft.times[key] = { min: num(span.min), max: num(span.max) }
  }
  draft.timesExtra = omit(times, EDITOR_TIME_KEYS)
  draft.tags = Array.isArray(doc.tags)
    ? doc.tags.filter((t): t is string => typeof t === 'string')
    : []

  draft.categories = (Array.isArray(doc.categories) ? (doc.categories as unknown[]) : []).flatMap(
    (c): DraftCategory[] => {
      if (typeof c === 'string') return c.trim() ? [{ id: null, name: c }] : []
      const ref = asRecord(c)
      if (typeof ref.id !== 'string') return []
      return [{ id: ref.id, name: typeof ref.name === 'string' ? ref.name : null }]
    },
  )
  draft.tools = asArray(doc.tools).map((tool) => ({
    uid: editorLocalId('u'),
    name: str(tool.name),
    equipmentKey: (tool.equipmentKey as EquipmentKey) ?? null,
    note: str(tool.note),
    extra: omit(tool, ['name', 'equipmentKey', 'note']),
  }))
  const nutrition = asRecord(doc.nutrition)
  draft.nutrition = emptyDraftNutrition()
  if (typeof nutrition.basis === 'string') {
    draft.nutrition.basis = nutrition.basis as NutritionBasisValue
  }
  for (const key of EDITOR_NUTRIENT_KEYS) draft.nutrition.values[key] = num(nutrition[key])
  draft.nutrition.extra = omit(nutrition, ['basis', ...EDITOR_NUTRIENT_KEYS])

  const source_ = asRecord(doc.source)
  draft.source = {
    type: (source_.type as SourceType) ?? null,
    name: str(source_.name),
    url: str(source_.url),
    author: str(source_.author),
    extra: omit(source_, ['type', 'name', 'url', 'author']),
  }
  const storage = asRecord(doc.storage)
  draft.storage = {
    instructions: str(storage.instructions),
    shelfLifeText: str(storage.shelfLifeText),
    shelfLifeDays: num(storage.shelfLifeDays),
    extra: omit(storage, ['instructions', 'shelfLifeText', 'shelfLifeDays']),
  }

  draft.variants = asArray(doc.variants).map((v) => ({
    id: str(v.id) || editorLocalId('v'),
    kind: (v.kind as VariantKind) ?? 'other',
    label: str(v.label),
    isBase: v.isBase === true,
    equipmentKey: (v.equipmentKey as EquipmentKey) ?? null,
    extra: omit(v, ['id', 'kind', 'label', 'isBase', 'equipmentKey']),
  }))

  draft.ingredientGroups = asArray(doc.ingredientGroups).map((g) => ({
    id: str(g.id) || editorLocalId('g'),
    title: str(g.title),
    ingredients: asArray(g.ingredients).map((i) => {
      const ingredient: DraftIngredient = {
        id: str(i.id) || editorLocalId('i'),
        line: '',
        name: str(i.name),
        preparation: str(i.preparation),
        note: str(i.note),
        quantity: draftQuantityFrom(asRecord(i.quantity) as Partial<Quantity>),
        optional: i.optional === true,
        variantId: typeof i.variantId === 'string' ? i.variantId : null,
        extra: omit(i, ['id', 'name', 'preparation', 'note', 'quantity', 'optional', 'variantId']),
      }
      ingredient.line = composeIngredientLine(ingredient, locale)
      return ingredient
    }),
    extra: omit(g, ['id', 'title', 'ingredients']),
  }))
  if (draft.ingredientGroups.length === 0) draft.ingredientGroups = [newDraftIngredientGroup()]

  const phases = asArray(doc.phases)
  draft.usePhases = phases.length > 0
  draft.phases = phases.map((p) => ({
    id: str(p.id) || editorLocalId('p'),
    kind: (p.kind as PhaseKind) ?? null,
    title: str(p.title),
    description: str(p.description),
    steps: asArray(p.steps).map((s) => stepToDraft(s, locale)),
    alerts: asArray(p.alerts).map(alertToDraft),
    extra: omit(p, ['id', 'kind', 'title', 'description', 'steps', 'alerts']),
  }))
  draft.steps = draft.usePhases ? [] : asArray(doc.steps).map((s) => stepToDraft(s, locale))
  if (!draft.usePhases && draft.steps.length === 0) draft.steps = [newDraftStep()]

  draft.alerts = asArray(doc.alerts).map(alertToDraft)
  draft.extra = omit(doc, ROOT_MANAGED)
  return draft
}

// ------------------------------------------------------------------------------------------------
// Draft → document
// ------------------------------------------------------------------------------------------------

export type EditorTargetKind =
  | 'recipe'
  | 'group'
  | 'ingredient'
  | 'phase'
  | 'step'
  | 'stepIngredient'
  | 'timer'
  | 'alert'
  | 'variant'
  | 'tool'
  | 'override'

export interface EditorTarget {
  uid: string
  kind: EditorTargetKind
  /** 1-based position for messages ("Schritt 3"). */
  n: number
}

export interface EditorBuildResult {
  doc: RecipeDocumentInputRaw
  /** Document path ("phases.0.steps.1") → draft entity, used to place validation issues. */
  targets: Map<string, EditorTarget>
}

export const isBlankIngredient = (i: DraftIngredient) => !i.line.trim() && !i.name.trim()

/** An override that changes nothing (only the variant chosen) is dropped when saving. */
export const isBlankOverride = (o: DraftOverride) =>
  !o.omit && !o.title.trim() && !o.body.trim() && !o.hasSettings && isEmptyObject(o.extra)

export const isBlankStep = (s: DraftStep) =>
  !s.body.trim() &&
  !s.title.trim() &&
  s.ingredients.length === 0 &&
  s.alerts.length === 0 &&
  s.overrides.every(isBlankOverride) &&
  isEmptyObject(s.extra) &&
  JSON.stringify(s.settings) === JSON.stringify(emptyDraftSettings())

export const isBlankTool = (t: DraftTool) =>
  !t.name.trim() && !t.note.trim() && t.equipmentKey === null && isEmptyObject(t.extra)

export const isBlankAlert = (a: DraftAlert) => !a.title.trim() && !a.body.trim() && a.id === null

function spanFromDraft(span: DraftSpan) {
  if (span.min === null && span.max === null) return undefined
  const out: Record<string, unknown> = {}
  if (span.min !== null) out.min = span.min
  if (span.max !== null && span.max !== span.min) out.max = span.max
  else if (span.max !== null && span.min === null) out.max = span.max
  return out
}

function settingsFromDraft(d: DraftSettings, path: string, targets: Map<string, EditorTarget>) {
  const s: Record<string, unknown> = { ...d.extra }

  if (d.duration.min !== null || d.duration.max !== null) {
    const duration: Record<string, unknown> = { ...d.duration.extra }
    if (d.duration.min !== null) duration.min = d.duration.min
    if (d.duration.max !== null && d.duration.max !== d.duration.min) duration.max = d.duration.max
    s.duration = duration
  }

  const timers = d.timers.map((t, ti) => {
    targets.set(`${path}.timers.${ti}`, { uid: t.uid, kind: 'timer', n: ti + 1 })
    const timer: Record<string, unknown> = { ...t.extra, id: t.id }
    put(timer, 'label', t.label)
    if (t.seconds !== null) timer.seconds = t.seconds
    if (t.maxSeconds !== null && t.maxSeconds !== t.seconds) timer.maxSeconds = t.maxSeconds
    return timer
  })
  if (timers.length) s.timers = timers

  const temp = d.temperature
  if (temp.value !== null || temp.min !== null || temp.max !== null || !isEmptyObject(temp.extra)) {
    const t: Record<string, unknown> = { ...temp.extra }
    if (temp.value !== null) t.value = temp.value
    else if (temp.min !== null || temp.max !== null) {
      if (temp.min !== null) t.min = temp.min
      if (temp.max !== null) t.max = temp.max
    }
    t.unit = temp.unit
    s.temperature = t
  }

  const oven = d.oven
  if (
    oven.mode !== null ||
    oven.preheat !== null ||
    oven.rack !== null ||
    !isEmptyObject(oven.extra)
  ) {
    const o: Record<string, unknown> = { ...oven.extra }
    if (oven.mode) o.mode = oven.mode
    if (oven.preheat !== null) o.preheat = oven.preheat
    if (oven.rack) o.rack = oven.rack
    s.oven = o
  }

  const app = d.appliance
  if (
    app.equipmentKey !== null ||
    app.attachment.trim() ||
    app.speed !== null ||
    app.reverse !== null ||
    !isEmptyObject(app.extra)
  ) {
    const a: Record<string, unknown> = { ...app.extra }
    if (app.equipmentKey) a.equipmentKey = app.equipmentKey
    put(a, 'attachment', app.attachment)
    if (app.speed !== null) a.speed = app.speed
    if (app.speedMax !== null && app.speedMax !== app.speed) a.speedMax = app.speedMax
    if (app.reverse !== null) a.reverse = app.reverse
    s.appliance = a
  }

  return isEmptyObject(s) ? undefined : s
}

function alertsFromDraft(
  alerts: DraftAlert[],
  path: string,
  targets: Map<string, EditorTarget>,
): Record<string, unknown>[] {
  return alerts
    .filter((a) => !isBlankAlert(a))
    .map((a, ai) => {
      targets.set(`${path}.${ai}`, { uid: a.uid, kind: 'alert', n: ai + 1 })
      const out: Record<string, unknown> = { ...a.extra }
      if (a.id) out.id = a.id
      out.kind = a.kind
      put(out, 'title', a.title)
      out.body = a.body.trim()
      if (a.variantId) out.variantId = a.variantId
      return out
    })
}

function stepFromDraft(
  step: DraftStep,
  path: string,
  n: number,
  targets: Map<string, EditorTarget>,
): Record<string, unknown> {
  targets.set(path, { uid: step.id, kind: 'step', n })
  const out: Record<string, unknown> = { ...step.extra, id: step.id }
  put(out, 'title', step.title)
  out.body = step.body.trim()
  if (step.variantId) out.variantId = step.variantId
  const settings = settingsFromDraft(step.settings, `${path}.settings`, targets)
  if (settings) out.settings = settings
  out.ingredients = step.ingredients.map((r, ri) => {
    targets.set(`${path}.ingredients.${ri}`, { uid: r.uid, kind: 'stepIngredient', n: ri + 1 })
    const ref: Record<string, unknown> = { ...r.extra, ingredientId: r.ingredientId }
    if (r.mode === 'fraction') ref.amount = { mode: 'fraction', fraction: r.fraction ?? undefined }
    else if (r.mode === 'quantity') {
      ref.amount = { mode: 'quantity', quantity: quantityFromDraft(r.quantity) }
    } else ref.amount = { mode: r.mode }
    put(ref, 'note', r.note)
    return ref
  })
  const overrides = step.overrides
    .filter((o) => !isBlankOverride(o))
    .map((o, oi) => {
      const overridePath = `${path}.overrides.${oi}`
      targets.set(overridePath, { uid: o.uid, kind: 'override', n })
      const override: Record<string, unknown> = { ...o.extra, variantId: o.variantId }
      put(override, 'title', o.title)
      put(override, 'body', o.body)
      if (o.hasSettings) {
        // An empty replacement is meaningful: this variant uses no settings at all.
        override.settings = settingsFromDraft(o.settings, `${overridePath}.settings`, targets) ?? {}
      }
      override.omit = o.omit
      return override
    })
  // `overrides` defaults to [] in the schema; emitting it keeps round trips exact.
  out.overrides = overrides
  const alerts = alertsFromDraft(step.alerts, `${path}.alerts`, targets)
  if (alerts.length) out.alerts = alerts
  return out
}

/** Converts the draft into a recipe document for create / full update. */
export function documentFromDraft(draft: EditorDraft): EditorBuildResult {
  const targets = new Map<string, EditorTarget>()
  const doc: Record<string, unknown> = { ...draft.extra }

  doc.title = draft.title.trim()
  put(doc, 'description', draft.description)
  doc.status = draft.status

  const y = draft.yield
  if (y.amount !== null || y.label.trim()) {
    const out: Record<string, unknown> = { ...y.extra }
    if (y.amount !== null) out.amount = y.amount
    out.unit = y.unit
    put(out, 'label', y.label)
    out.scalable = y.scalable
    doc.yield = out
  }
  if (draft.difficulty) doc.difficulty = draft.difficulty

  const times: Record<string, unknown> = { ...draft.timesExtra }
  for (const key of EDITOR_TIME_KEYS) {
    const span = spanFromDraft(draft.times[key])
    if (span) times[key] = span
  }
  if (!isEmptyObject(times)) doc.times = times

  const tags = [...new Set(draft.tags.map((t) => t.trim()).filter(Boolean))]
  if (tags.length) doc.tags = tags

  const seenCategories = new Set<string>()
  const categories = draft.categories.flatMap((c): (string | { id: string; name?: string })[] => {
    const key = c.id ?? `name:${(c.name ?? '').trim().toLowerCase()}`
    if (seenCategories.has(key) || (c.id === null && !c.name?.trim())) return []
    seenCategories.add(key)
    if (c.id === null) return [c.name!.trim()]
    return [c.name === null ? { id: c.id } : { id: c.id, name: c.name }]
  })
  if (categories.length) doc.categories = categories

  const tools = draft.tools
    .filter((tool) => !isBlankTool(tool))
    .map((tool, ti) => {
      targets.set(`tools.${ti}`, { uid: tool.uid, kind: 'tool', n: ti + 1 })
      const out: Record<string, unknown> = { ...tool.extra, name: tool.name.trim() }
      if (tool.equipmentKey) out.equipmentKey = tool.equipmentKey
      put(out, 'note', tool.note)
      return out
    })
  if (tools.length) doc.tools = tools

  const n = draft.nutrition
  const nutrients = EDITOR_NUTRIENT_KEYS.filter((k) => n.values[k] !== null)
  if (nutrients.length || !isEmptyObject(n.extra)) {
    const out: Record<string, unknown> = { ...n.extra, basis: n.basis }
    for (const key of nutrients) out[key] = n.values[key]
    doc.nutrition = out
  }

  const src: Record<string, unknown> = { ...draft.source.extra }
  if (draft.source.type) src.type = draft.source.type
  put(src, 'name', draft.source.name)
  put(src, 'url', draft.source.url)
  put(src, 'author', draft.source.author)
  if (!isEmptyObject(src)) doc.source = src

  const storage: Record<string, unknown> = { ...draft.storage.extra }
  put(storage, 'instructions', draft.storage.instructions)
  put(storage, 'shelfLifeText', draft.storage.shelfLifeText)
  if (draft.storage.shelfLifeDays !== null) storage.shelfLifeDays = draft.storage.shelfLifeDays
  if (!isEmptyObject(storage)) doc.storage = storage

  const variants = draft.variants.map((v, vi) => {
    targets.set(`variants.${vi}`, { uid: v.id, kind: 'variant', n: vi + 1 })
    const out: Record<string, unknown> = { ...v.extra, id: v.id, kind: v.kind }
    if (v.equipmentKey) out.equipmentKey = v.equipmentKey
    put(out, 'label', v.label)
    out.isBase = v.isBase
    return out
  })
  if (variants.length) doc.variants = variants

  const groups = draft.ingredientGroups
    .map((g) => ({ g, ingredients: g.ingredients.filter((i) => !isBlankIngredient(i)) }))
    .filter(
      ({ g, ingredients }) => ingredients.length > 0 || g.title.trim() || !isEmptyObject(g.extra),
    )
    .map(({ g, ingredients }, gi) => {
      targets.set(`ingredientGroups.${gi}`, { uid: g.id, kind: 'group', n: gi + 1 })
      const out: Record<string, unknown> = { ...g.extra, id: g.id }
      put(out, 'title', g.title)
      out.ingredients = ingredients.map((i, ii) => {
        targets.set(`ingredientGroups.${gi}.ingredients.${ii}`, {
          uid: i.id,
          kind: 'ingredient',
          n: ii + 1,
        })
        const ing: Record<string, unknown> = { ...i.extra, id: i.id, name: i.name.trim() }
        put(ing, 'preparation', i.preparation)
        put(ing, 'note', i.note)
        ing.quantity = quantityFromDraft(i.quantity)
        ing.optional = i.optional
        if (i.variantId) ing.variantId = i.variantId
        return ing
      })
      return out
    })
  if (groups.length) doc.ingredientGroups = groups

  let stepNo = 0
  if (draft.usePhases) {
    const phases = draft.phases
      .map((p) => ({ p, steps: p.steps.filter((s) => !isBlankStep(s)) }))
      .filter(
        ({ p, steps }) =>
          steps.length > 0 ||
          p.title.trim() ||
          p.description.trim() ||
          p.alerts.some((a) => !isBlankAlert(a)) ||
          !isEmptyObject(p.extra),
      )
      .map(({ p, steps }, pi) => {
        const path = `phases.${pi}`
        targets.set(path, { uid: p.id, kind: 'phase', n: pi + 1 })
        const out: Record<string, unknown> = { ...p.extra, id: p.id }
        if (p.kind) out.kind = p.kind
        out.title = p.title.trim()
        put(out, 'description', p.description)
        out.steps = steps.map((s, si) => stepFromDraft(s, `${path}.steps.${si}`, ++stepNo, targets))
        const alerts = alertsFromDraft(p.alerts, `${path}.alerts`, targets)
        if (alerts.length) out.alerts = alerts
        return out
      })
    if (phases.length) doc.phases = phases
  } else {
    const steps = draft.steps
      .filter((s) => !isBlankStep(s))
      .map((s, si) => stepFromDraft(s, `steps.${si}`, ++stepNo, targets))
    if (steps.length) doc.steps = steps
  }

  const alerts = alertsFromDraft(draft.alerts, 'alerts', targets)
  if (alerts.length) doc.alerts = alerts

  return { doc: doc as RecipeDocumentInputRaw, targets }
}

// ------------------------------------------------------------------------------------------------
// Structural edits (pure, mutate the draft in place)
// ------------------------------------------------------------------------------------------------

/** Moves an array item by `delta`; returns false when it would leave the array. */
export function editorMove<T>(list: T[], index: number, delta: number): boolean {
  const target = index + delta
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return false
  const [item] = list.splice(index, 1)
  list.splice(target, 0, item!)
  return true
}

export function allDraftSteps(draft: EditorDraft): DraftStep[] {
  return draft.usePhases ? draft.phases.flatMap((p) => p.steps) : draft.steps
}

export function allDraftIngredients(draft: EditorDraft): DraftIngredient[] {
  return draft.ingredientGroups.flatMap((g) => g.ingredients)
}

/** Removes an ingredient and every reference to it (step amounts, alternatives). */
export function removeDraftIngredient(draft: EditorDraft, ingredientId: string) {
  for (const group of draft.ingredientGroups) {
    group.ingredients = group.ingredients.filter((i) => i.id !== ingredientId)
  }
  for (const step of allDraftSteps(draft)) {
    step.ingredients = step.ingredients.filter((r) => r.ingredientId !== ingredientId)
  }
  for (const ingredient of allDraftIngredients(draft)) {
    if (ingredient.extra.alternativeOf === ingredientId) delete ingredient.extra.alternativeOf
  }
}

/** Removes a whole ingredient group including references to its ingredients. */
export function removeDraftIngredientGroup(draft: EditorDraft, groupId: string) {
  const group = draft.ingredientGroups.find((g) => g.id === groupId)
  if (!group) return
  for (const ingredient of [...group.ingredients]) removeDraftIngredient(draft, ingredient.id)
  draft.ingredientGroups = draft.ingredientGroups.filter((g) => g.id !== groupId)
  if (draft.ingredientGroups.length === 0) draft.ingredientGroups = [newDraftIngredientGroup()]
}

/** Removes a variant and clears every assignment to it. */
export function removeDraftVariant(draft: EditorDraft, variantId: string) {
  draft.variants = draft.variants.filter((v) => v.id !== variantId)
  const clearAlerts = (alerts: DraftAlert[]) =>
    alerts.forEach((a) => {
      if (a.variantId === variantId) a.variantId = null
    })
  for (const ingredient of allDraftIngredients(draft)) {
    if (ingredient.variantId === variantId) ingredient.variantId = null
  }
  for (const step of allDraftSteps(draft)) {
    if (step.variantId === variantId) step.variantId = null
    step.overrides = step.overrides.filter((o) => o.variantId !== variantId)
    clearAlerts(step.alerts)
  }
  draft.phases.forEach((p) => clearAlerts(p.alerts))
  clearAlerts(draft.alerts)
}

/** Marks one variant as base variant (at most one). */
export function setDraftBaseVariant(draft: EditorDraft, variantId: string, isBase: boolean) {
  for (const v of draft.variants) {
    if (v.id === variantId) v.isBase = isBase
    else if (isBase) v.isBase = false
  }
}

/** True when switching phases off would drop phase titles, descriptions or alerts. */
export function phasesHoldContent(draft: EditorDraft): boolean {
  return draft.phases.some(
    (p) =>
      p.description.trim() || p.alerts.some((a) => !isBlankAlert(a)) || !isEmptyObject(p.extra),
  )
}

/** Switches between a flat step list and phases without losing any step. */
export function setDraftUsePhases(draft: EditorDraft, usePhases: boolean, defaultTitle: string) {
  if (usePhases === draft.usePhases) return
  if (usePhases) {
    const phase = newDraftPhase(defaultTitle)
    phase.steps = draft.steps.length ? draft.steps : [newDraftStep()]
    draft.phases = [phase]
    draft.steps = []
  } else {
    const steps = draft.phases.flatMap((p) => p.steps)
    draft.steps = steps.length ? steps : [newDraftStep()]
    draft.phases = []
  }
  draft.usePhases = usePhases
}

/**
 * Moves a step up/down. In phase mode a step at the edge of a phase moves into the neighbouring
 * phase, so steps can travel between phases with the same two buttons.
 */
export function moveDraftStep(draft: EditorDraft, stepId: string, delta: -1 | 1): boolean {
  if (!draft.usePhases) {
    return editorMove(
      draft.steps,
      draft.steps.findIndex((s) => s.id === stepId),
      delta,
    )
  }
  const pi = draft.phases.findIndex((p) => p.steps.some((s) => s.id === stepId))
  if (pi < 0) return false
  const phase = draft.phases[pi]!
  const si = phase.steps.findIndex((s) => s.id === stepId)
  if (editorMove(phase.steps, si, delta)) return true
  const neighbour = draft.phases[pi + delta]
  if (!neighbour) return false
  const [step] = phase.steps.splice(si, 1)
  if (delta < 0) neighbour.steps.push(step!)
  else neighbour.steps.unshift(step!)
  return true
}

export function removeDraftStep(draft: EditorDraft, stepId: string) {
  if (draft.usePhases) {
    for (const p of draft.phases) p.steps = p.steps.filter((s) => s.id !== stepId)
  } else {
    draft.steps = draft.steps.filter((s) => s.id !== stepId)
  }
}

// ------------------------------------------------------------------------------------------------
// Validation issues → draft fields
// ------------------------------------------------------------------------------------------------

export interface EditorIssueInput {
  path: (string | number)[]
  code: string
  message: string
}

export interface LocatedIssue {
  uid: string
  kind: EditorTargetKind
  n: number
  /** Remaining path inside the entity, e.g. "quantity.value" or "title". */
  field: string
  code: string
  message: string
}

/** Maps an issue (client Zod, semantic or server 422) to the draft entity it belongs to. */
export function locateIssue(
  issue: EditorIssueInput,
  targets: Map<string, EditorTarget>,
): LocatedIssue {
  const path = issue.path[0] === 'recipe' ? issue.path.slice(1) : issue.path
  for (let len = path.length; len > 0; len--) {
    const target = targets.get(path.slice(0, len).join('.'))
    if (target) {
      return {
        ...target,
        field: path.slice(len).join('.'),
        code: issue.code,
        message: issue.message,
      }
    }
  }
  return {
    uid: 'recipe',
    kind: 'recipe',
    n: 0,
    field: path.join('.'),
    code: issue.code,
    message: issue.message,
  }
}

/** Client-side validation: schema first, then the shared semantic checks. */
export function validateEditorDocument(doc: RecipeDocumentInputRaw): EditorIssueInput[] {
  const parsed = RecipeDocumentInput.safeParse(doc)
  if (!parsed.success) {
    return parsed.error.issues.map((i) => ({
      path: i.path.map((p) => (typeof p === 'number' ? p : String(p))),
      code: i.code,
      message: i.message,
    }))
  }
  return semanticValidate(parsed.data).errors
}

// ------------------------------------------------------------------------------------------------
// Local draft storage
// ------------------------------------------------------------------------------------------------

export interface StoredEditorDraft {
  version: 1
  savedAt: string
  baseRevision: number | null
  draft: EditorDraft
}

export const editorDraftStorageKey = (userId: string | null | undefined, recipeId: string | null) =>
  `mise-editor-draft:${userId ?? 'anonymous'}:${recipeId ?? 'new'}`

/**
 * Drafts stored before categories, tools and nutrition were editable keep them in `extra`; drafts
 * stored before step overrides were editable keep them in `step.extra.overrides`.
 */
export function migrateStoredDraft(draft: EditorDraft) {
  const steps = [
    ...(Array.isArray(draft.steps) ? draft.steps : []),
    ...(Array.isArray(draft.phases) ? draft.phases.flatMap((p) => p.steps ?? []) : []),
  ]
  for (const step of steps) {
    if (Array.isArray(step.overrides)) continue
    const stepExtra = asRecord(step.extra)
    step.overrides = asArray(stepExtra.overrides).map(overrideToDraft)
    step.extra = omit(stepExtra, ['overrides'])
  }
  if (Array.isArray(draft.categories) && Array.isArray(draft.tools) && draft.nutrition?.values) {
    return
  }
  const extra = asRecord(draft.extra)
  const managed = draftFromDocument(
    {
      categories: extra.categories,
      tools: extra.tools,
      nutrition: extra.nutrition,
    } as EditorSourceDocument,
    'de',
  )
  draft.categories = Array.isArray(draft.categories) ? draft.categories : managed.categories
  draft.tools = Array.isArray(draft.tools) ? draft.tools : managed.tools
  draft.nutrition = draft.nutrition?.values ? draft.nutrition : managed.nutrition
  draft.extra = omit(extra, ['categories', 'tools', 'nutrition'])
}

export function readStoredEditorDraft(key: string): StoredEditorDraft | null {
  try {
    const raw = globalThis.localStorage?.getItem(key)
    if (!raw) return null
    const value = JSON.parse(raw) as StoredEditorDraft
    if (value?.version !== 1 || typeof value.draft?.title !== 'string') return null
    if (!Array.isArray(value.draft.ingredientGroups)) return null
    migrateStoredDraft(value.draft)
    return value
  } catch {
    return null
  }
}

export function writeStoredEditorDraft(key: string, value: StoredEditorDraft): boolean {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function removeStoredEditorDraft(key: string) {
  try {
    globalThis.localStorage?.removeItem(key)
  } catch {
    // Storage unavailable (private mode) – nothing to remove.
  }
}

// ------------------------------------------------------------------------------------------------
// Composable (Nuxt runtime)
// ------------------------------------------------------------------------------------------------

export interface EditorConfirmRequest {
  title: string
  message: string
  confirmLabel: string
  danger?: boolean
}

export interface EditorIssue extends LocatedIssue {
  /** Translated message. */
  text: string
}

interface FetchErrorLike {
  statusCode?: number
  status?: number
  response?: { status?: number }
  data?: { data?: { error?: { code?: string; reason?: string; issues?: EditorIssueInput[] } } }
}

const statusOf = (e: unknown) => {
  const err = e as FetchErrorLike
  return err?.statusCode ?? err?.status ?? err?.response?.status
}

const stripMeta = (view: Record<string, unknown>) => omit(view, EDITOR_META_KEYS)

export function useRecipeEditor(
  recipe: RecipeView | null,
  options: { cookbookId?: string | null } = {},
) {
  const { t, te, locale: i18nLocale } = useI18n()
  const toast = useToast()
  const { user } = useAuth()
  const locale = computed<EditorLocale>(() => (i18nLocale.value === 'en' ? 'en' : 'de'))

  const recipeId = recipe?.id ?? null
  const isNew = recipeId === null
  const storageKey = computed(() => editorDraftStorageKey(user.value?.id, recipeId))

  const initialDraft = (view: RecipeView | null): EditorDraft => {
    if (!view) return emptyEditorDraft(locale.value)
    const content = stripMeta(view as unknown as Record<string, unknown>)
    const parsed = RecipeDocumentInput.safeParse(content)
    return draftFromDocument(
      (parsed.success ? parsed.data : content) as EditorSourceDocument,
      locale.value,
    )
  }

  const draft = ref(initialDraft(recipe)) as Ref<EditorDraft>
  const snapshot = ref(JSON.stringify(draft.value))
  const baseRevision = ref<number | null>(recipe?.revision ?? null)
  const needsReview = ref(recipe?.needsReview ?? false)
  const markReviewed = ref(false)
  const dirty = computed(() => JSON.stringify(draft.value) !== snapshot.value)

  const saving = ref(false)
  const conflict = ref(false)
  const generalError = ref<string | null>(null)
  const issues = ref<EditorIssue[]>([])
  const restorable = ref<StoredEditorDraft | null>(null)
  let idempotencyKey = editorLocalId('editor-')

  // ---- confirmation sheet (rendered by <RecipeEditor>) -----------------------------------------
  const confirmState = ref<(EditorConfirmRequest & { resolve: (ok: boolean) => void }) | null>(null)
  function askConfirm(request: EditorConfirmRequest): Promise<boolean> {
    confirmState.value?.resolve(false)
    return new Promise((resolve) => {
      confirmState.value = { ...request, resolve }
    })
  }
  function answerConfirm(ok: boolean) {
    const state = confirmState.value
    confirmState.value = null
    state?.resolve(ok)
  }
  let leaving = false

  // ---- issues ---------------------------------------------------------------------------------
  function translateIssue(issue: LocatedIssue): string {
    if (te(`editor.issues.${issue.code}`)) return t(`editor.issues.${issue.code}`)
    const field = issue.field.split('.').pop() ?? ''
    if (issue.code === 'invalid_type' || issue.code === 'invalid_union') {
      return t('editor.issues.required')
    }
    if ((issue.code === 'too_small' || issue.code === 'invalid_type') && field === 'name') {
      return t('editor.issues.nameRequired')
    }
    if (issue.code === 'too_small') {
      return ['name', 'title', 'body'].includes(field) || field === ''
        ? t('editor.issues.required')
        : t('editor.issues.tooSmall')
    }
    if (issue.code === 'too_big') return t('editor.issues.tooBig')
    if (issue.code === 'invalid_format') return t('editor.issues.invalidFormat')
    if (issue.code === 'custom') return t('editor.issues.range')
    return issue.message
  }

  function setIssues(list: EditorIssueInput[], targets: Map<string, EditorTarget>) {
    issues.value = list.map((i) => {
      const located = locateIssue(i, targets)
      return { ...located, text: translateIssue(located) }
    })
  }

  function errorFor(uid: string, field?: string): string | undefined {
    return issues.value.find(
      (i) =>
        i.uid === uid &&
        (field === undefined || i.field === field || i.field.startsWith(`${field}.`)),
    )?.text
  }

  // Remove an inline error as soon as the user edits the draft again.
  watch(
    draft,
    () => {
      if (issues.value.length && !saving.value) {
        const { doc, targets } = documentFromDraft(draft.value)
        const still = validateEditorDocument(doc).map((i) => locateIssue(i, targets))
        issues.value = issues.value.filter((old) =>
          still.some((s) => s.uid === old.uid && s.field === old.field && s.code === old.code),
        )
      }
    },
    { deep: true },
  )

  // ---- local draft ---------------------------------------------------------------------------
  function persistNow() {
    if (!import.meta.client) return
    if (!dirty.value) return
    writeStoredEditorDraft(storageKey.value, {
      version: 1,
      savedAt: new Date().toISOString(),
      baseRevision: baseRevision.value,
      draft: draft.value,
    })
  }

  let autosaveTimer: ReturnType<typeof setTimeout> | null = null
  watch(
    draft,
    () => {
      if (!import.meta.client || restorable.value) return
      if (autosaveTimer) clearTimeout(autosaveTimer)
      autosaveTimer = setTimeout(() => {
        if (dirty.value) persistNow()
        else removeStoredEditorDraft(storageKey.value)
      }, 600)
    },
    { deep: true },
  )

  function checkStoredDraft() {
    const stored = readStoredEditorDraft(storageKey.value)
    if (!stored) return
    if (JSON.stringify(stored.draft) === snapshot.value) {
      removeStoredEditorDraft(storageKey.value)
      return
    }
    restorable.value = stored
  }

  function restoreDraft() {
    const stored = restorable.value
    if (!stored) return
    draft.value = stored.draft
    if (!isNew && stored.baseRevision !== null) baseRevision.value = stored.baseRevision
    restorable.value = null
  }

  function discardStoredDraft() {
    removeStoredEditorDraft(storageKey.value)
    restorable.value = null
  }

  // ---- guards --------------------------------------------------------------------------------
  onBeforeRouteLeave(() => {
    if (leaving || !dirty.value) return true
    const ok = window.confirm(t('editor.leave.confirm'))
    if (ok) removeStoredEditorDraft(storageKey.value)
    return ok
  })

  const onBeforeUnload = (event: BeforeUnloadEvent) => {
    if (leaving || !dirty.value) return
    persistNow()
    event.preventDefault()
    event.returnValue = ''
  }
  onMounted(() => {
    window.addEventListener('beforeunload', onBeforeUnload)
    checkStoredDraft()
  })
  onBeforeUnmount(() => {
    window.removeEventListener('beforeunload', onBeforeUnload)
    if (autosaveTimer) clearTimeout(autosaveTimer)
  })

  registerUpdateGuard({
    blockingReason: () => (dirty.value ? t('editor.updateGuard') : null),
    persist: persistNow,
  })

  // ---- save ----------------------------------------------------------------------------------
  function showWarnings(result: RecipeWriteResult) {
    const lines = result.warnings.map((w) =>
      w.code === 'possible_duplicate' && result.duplicates[0]
        ? t('editor.warnings.possible_duplicate', { title: result.duplicates[0].title })
        : te(`editor.warnings.${w.code}`)
          ? t(`editor.warnings.${w.code}`)
          : w.message,
    )
    const unique = [...new Set(lines)]
    if (!unique.length) return
    toast.add({
      title: t('editor.save.warningsTitle'),
      description: unique.slice(0, 3).join(' · '),
      color: 'warning',
      icon: 'i-lucide-triangle-alert',
      duration: 8000,
    })
  }

  async function save(): Promise<boolean> {
    if (saving.value) return false
    generalError.value = null
    conflict.value = false
    const { doc, targets } = documentFromDraft(draft.value)
    const clientIssues = validateEditorDocument(doc)
    if (clientIssues.length) {
      setIssues(clientIssues, targets)
      return false
    }
    issues.value = []
    saving.value = true
    try {
      const result = isNew
        ? await recipeApi.create(doc, {
            idempotencyKey,
            ...(options.cookbookId ? { cookbookId: options.cookbookId } : {}),
          })
        : await recipeApi.update(recipeId!, doc, {
            expectedRevision: baseRevision.value ?? undefined,
            ...(markReviewed.value ? { markReviewed: true } : {}),
          })
      leaving = true
      snapshot.value = JSON.stringify(draft.value)
      removeStoredEditorDraft(storageKey.value)
      idempotencyKey = editorLocalId('editor-')
      toast.add({
        title: isNew ? t('editor.save.created') : t('editor.save.updated'),
        color: 'success',
        icon: 'i-lucide-check',
      })
      showWarnings(result)
      await refreshNuxtData(`recipe:${result.recipe.id}`).catch(() => {})
      await navigateTo(`/recipes/${result.recipe.id}`)
      return true
    } catch (e) {
      leaving = false
      const status = statusOf(e)
      const body = (e as FetchErrorLike)?.data?.data?.error
      if (status === 409) {
        conflict.value = true
      } else if (status === 422 && body?.issues?.length) {
        setIssues(body.issues, targets)
      } else if (status === undefined) {
        persistNow()
        generalError.value = t('editor.save.offline')
      } else {
        generalError.value = apiErrorMessage(e, t('auth.errors.generic'))
      }
      return false
    } finally {
      saving.value = false
    }
  }

  async function fetchLatest() {
    return $fetch<RecipeView>(`/api/v1/recipes/${recipeId}`)
  }

  /** Conflict: keep my changes and save them over the newer version. */
  async function overwrite() {
    if (!recipeId) return
    try {
      const latest = await fetchLatest()
      baseRevision.value = latest.revision
      conflict.value = false
      await save()
    } catch (e) {
      generalError.value = apiErrorMessage(e, t('auth.errors.generic'))
    }
  }

  /** Conflict: discard my changes and load the newest version. */
  async function reloadLatest() {
    if (!recipeId) return
    try {
      const latest = await fetchLatest()
      draft.value = initialDraft(latest)
      snapshot.value = JSON.stringify(draft.value)
      baseRevision.value = latest.revision
      needsReview.value = latest.needsReview
      removeStoredEditorDraft(storageKey.value)
      conflict.value = false
      issues.value = []
    } catch (e) {
      generalError.value = apiErrorMessage(e, t('auth.errors.generic'))
    }
  }

  /** Cancel: back to the recipe (or the list); the leave guard asks about unsaved changes. */
  async function cancel() {
    await navigateTo(recipeId ? `/recipes/${recipeId}` : '/recipes')
  }

  return {
    draft,
    locale,
    isNew,
    recipeId,
    baseRevision,
    needsReview,
    markReviewed,
    dirty,
    saving,
    conflict,
    generalError,
    issues,
    restorable,
    errorFor,
    confirmState,
    askConfirm,
    answerConfirm,
    restoreDraft,
    discardStoredDraft,
    save,
    overwrite,
    reloadLatest,
    cancel,
  }
}

export type RecipeEditorContext = ReturnType<typeof useRecipeEditor>

const RECIPE_EDITOR_KEY: InjectionKey<RecipeEditorContext> = Symbol('mise-recipe-editor')

export function provideRecipeEditor(context: RecipeEditorContext) {
  provide(RECIPE_EDITOR_KEY, context)
}

export function useRecipeEditorContext(): RecipeEditorContext {
  const context = inject(RECIPE_EDITOR_KEY)
  if (!context) throw new Error('useRecipeEditorContext() used outside of <RecipeEditor>')
  return context
}
