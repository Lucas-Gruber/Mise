import { z } from 'zod'
import {
  ALERT_KINDS,
  DIFFICULTIES,
  EQUIPMENT_KEYS,
  PHASE_KINDS,
  SOURCE_TYPES,
  VARIANT_KINDS,
} from '../constants'
import { LocalRef, Markdown, ProvenanceMap, ProvenanceStatus, Timestamp, Uuid } from './common'
import { Quantity } from './quantity'
import { StepSettings } from './step-settings'

/**
 * Canonical recipe document (docs/ARCHITECTURE.md, "Kanonisches Rezeptdokument").
 *
 * One schema serves the editor, REST and MCP (`get_recipe_schema` exports it via
 * `z.toJSONSchema()`), therefore no `.transform` is used. The `.describe()` texts double as the
 * MCP tool documentation for agents such as ChatGPT.
 *
 * `RecipeDocumentInput` is what clients send (ids may be agent-local keys), `RecipeDocument` is
 * what the server returns (all ids are UUIDs, plus metadata). The output is accepted as input
 * again, so "GET → edit → PUT" round-trips work.
 *
 * Top-level input fields intentionally have no defaults: `RecipePatch` is a `.partial()` of the
 * input, and Zod would otherwise apply defaults to omitted patch keys and overwrite data.
 */

export const RECIPE_LIMITS = {
  ingredientsTotal: 300,
  ingredientsPerGroup: 300,
  ingredientGroups: 30,
  stepsTotal: 200,
  phases: 30,
  variants: 10,
  alerts: 20,
  alertsPerEntity: 10,
  images: 20,
  stepImages: 10,
  stepIngredients: 50,
  categories: 20,
  tags: 30,
  tools: 30,
} as const

export const YIELD_UNITS = ['servings', 'pieces', 'custom'] as const
export const RECIPE_STATUSES = ['draft', 'published'] as const
export const IMAGE_ROLES = ['cover', 'gallery'] as const
export const NUTRITION_BASES = ['per_serving', 'per_piece', 'per_100g', 'total'] as const
export const STEP_AMOUNT_MODES = ['full', 'fraction', 'quantity', 'remaining'] as const

const MAX_MINUTES = 60 * 24 * 14

const text = (max: number) => z.string().min(1).max(max)

export const TimeSpan = z
  .object({
    min: z.number().int().min(0).max(MAX_MINUTES).describe('Minutes (lower bound for ranges).'),
    max: z
      .number()
      .int()
      .min(0)
      .max(MAX_MINUTES)
      .optional()
      .describe('Upper bound in minutes for ranges ("20–25 Min." = min 20, max 25).'),
  })
  .refine((t) => t.max === undefined || t.max >= t.min, {
    message: 'max must not be below min',
    path: ['max'],
  })
export type TimeSpan = z.infer<typeof TimeSpan>

export const RecipeTimes = z
  .object({
    prep: TimeSpan.optional().describe('Vorbereitungszeit (hands-on preparation).'),
    cook: TimeSpan.optional().describe('Kochzeit (stove / appliance).'),
    bake: TimeSpan.optional().describe('Backzeit.'),
    rest: TimeSpan.optional().describe('Ruhezeit (e.g. dough rising, marinating).'),
    chill: TimeSpan.optional().describe('Kühlzeit (fridge / freezer).'),
    total: TimeSpan.optional().describe('Gesamtzeit; omit to derive it from the other parts.'),
  })
  .describe('Times in MINUTES. Never scaled with servings. Only give times the source states.')
export type RecipeTimes = z.infer<typeof RecipeTimes>

export const RecipeYield = z
  .object({
    amount: z.number().positive().max(10_000).describe('Base yield, e.g. 4 servings or 12 pieces.'),
    unit: z
      .enum(YIELD_UNITS)
      .default('servings')
      .describe('servings = Portionen, pieces = Stück, custom = use `label`.'),
    label: text(80).optional().describe('Display label, e.g. "Muffins" or "Springform (26 cm)".'),
    scalable: z
      .boolean()
      .default(true)
      .describe('false when the recipe must not be scaled (e.g. fixed baking tin).'),
  })
  .describe('Yield used as the scaling base. Without a yield, ingredient scaling is disabled.')
export type RecipeYield = z.output<typeof RecipeYield>

const nutrient = (what: string) => z.number().min(0).max(100_000).optional().describe(what)

export const RecipeNutrition = z
  .object({
    basis: z.enum(NUTRITION_BASES).default('per_serving'),
    energyKcal: nutrient('Energy in kcal.'),
    energyKj: nutrient('Energy in kJ.'),
    protein: nutrient('Protein in g.'),
    carbohydrates: nutrient('Carbohydrates in g.'),
    sugar: nutrient('Sugar in g.'),
    fat: nutrient('Fat in g.'),
    saturatedFat: nutrient('Saturated fat in g.'),
    fiber: nutrient('Fiber in g.'),
    salt: nutrient('Salt in g.'),
  })
  .describe('Nutrition facts. Mark computed values as "estimated" in provenance ("nutrition").')
export type RecipeNutrition = z.output<typeof RecipeNutrition>

export const RecipeSource = z
  .object({
    type: z.enum(SOURCE_TYPES).optional(),
    name: text(200).optional().describe('E.g. website, book or channel name.'),
    url: z
      .url({ protocol: /^https?$/ })
      .max(2048)
      .optional()
      .describe('Original URL.'),
    author: text(200).optional(),
    note: z.string().max(1000).optional(),
  })
  .describe('Where the recipe comes from (website, TikTok, Instagram, YouTube, book …).')
export type RecipeSource = z.infer<typeof RecipeSource>

export const RecipeStorage = z.object({
  instructions: Markdown.max(2000).optional().describe('Aufbewahrung, e.g. "Luftdicht, kühl".'),
  shelfLifeText: text(120).optional().describe('Haltbarkeit as text, e.g. "3–4 Tage".'),
  shelfLifeDays: z.number().int().min(0).max(3650).optional().describe('Shelf life in days.'),
})
export type RecipeStorage = z.infer<typeof RecipeStorage>

export const RecipeTool = z.object({
  name: text(120).describe('Utensil, e.g. "Springform (26 cm)" or "Spritzbeutel".'),
  equipmentKey: z.enum(EQUIPMENT_KEYS).optional(),
  note: z.string().max(300).optional(),
})
export type RecipeTool = z.infer<typeof RecipeTool>

const mediaFields = {
  mediaId: Uuid.optional().describe('Id of an uploaded media object.'),
  url: z
    .url({ protocol: /^https?$/ })
    .max(2048)
    .optional()
    .describe('Public image URL to import when no mediaId exists yet.'),
  caption: z.string().max(300).optional(),
  alt: z.string().max(300).optional().describe('Alternative text for screen readers.'),
}

const hasMedia = (i: { mediaId?: string; url?: string }) =>
  i.mediaId !== undefined || i.url !== undefined
const mediaRequired = { message: 'Either mediaId or url is required' }

export const RecipeImage = z
  .object({
    ...mediaFields,
    role: z.enum(IMAGE_ROLES).default('gallery').describe('At most one "cover" image.'),
  })
  .refine(hasMedia, mediaRequired)
export type RecipeImage = z.output<typeof RecipeImage>

export const StepImage = z.object(mediaFields).refine(hasMedia, mediaRequired)
export type StepImage = z.output<typeof StepImage>

export const CategoryRef = z
  .union([text(80), z.object({ id: Uuid, name: text(80).optional() })])
  .describe('Category UUID or name (names are matched case-insensitively).')
export type CategoryRef = z.infer<typeof CategoryRef>

export const QuantityField = Quantity.describe(
  'Structured amount. Examples: "250 g" → {kind:"exact",value:250,unit:"g"}; ' +
    '"100–150 g" → {kind:"range",min:100,max:150,unit:"g"}; "½ TL" → ' +
    '{kind:"exact",value:0.5,unit:"tsp"}; "2 Eier" → {kind:"exact",value:2,unit:null}; ' +
    '"2 Zehen" → unit "clove"; "1 Prise" → unit "pinch"; "nach Geschmack" → {kind:"to_taste"}; ' +
    '"etwas / nach Bedarf" → {kind:"as_needed"}; no amount → {kind:"unspecified"}; units outside ' +
    'the catalog ("1 Becher") → unit null + unitText "Becher". Unit codes: tsp = TL, tbsp = EL, ' +
    'piece = Stück, package = Packung, sachet = Päckchen, cup_de = Tasse, knife_tip = ' +
    'Messerspitze, dash = Schuss. Put the original wording into `text`. `scaling`: linear ' +
    '(default for g/ml), discrete (counts like eggs), fixed (never scaled, e.g. "1 Lorbeerblatt").',
)

const buildContentSchemas = (id: z.ZodType<string, string>, ref: z.ZodType<string, string>) => {
  const Alert = z
    .object({
      id: id.optional(),
      kind: z
        .enum(ALERT_KINDS)
        .describe(
          'note = Hinweis, tip = Tipp, important = Wichtig, warning = Warnung, caution = Vorsicht.',
        ),
      title: text(120).optional(),
      body: Markdown.min(1).max(4000),
      variantId: ref.optional().describe('Only shown for this variant.'),
    })
    .describe('Highlighted note (like GitHub "> [!TIP]" alerts). Use instead of inline notes.')

  const Ingredient = z.object({
    id: id.describe('Unique id referenced by steps: a UUID or a local key such as "flour".'),
    name: text(200).describe('Ingredient name without amount, e.g. "Weizenmehl Type 405".'),
    preparation: text(200).optional().describe('E.g. "gewürfelt", "zimmerwarm", "geschmolzen".'),
    note: z.string().max(500).optional(),
    quantity: QuantityField,
    optional: z.boolean().default(false).describe('true for "optional" ingredients.'),
    alternativeOf: ref
      .optional()
      .describe(
        'Set on an ALTERNATIVE ingredient: id of the primary ingredient it can replace ' +
          '("200 g Butter oder Margarine" → Margarine has alternativeOf "butter"). One level only.',
      ),
    variantId: ref.optional().describe('Only needed for this variant; omit = all variants.'),
    shoppingCategory: text(60).optional().describe('Shopping list aisle, e.g. "Backwaren".'),
    provenance: ProvenanceMap.optional(),
  })

  const IngredientGroup = z.object({
    id: id,
    title: text(120).optional().describe('E.g. "Für den Teig"; omit for a single group.'),
    note: z.string().max(500).optional(),
    ingredients: z.array(Ingredient).max(RECIPE_LIMITS.ingredientsPerGroup),
  })

  const Variant = z
    .object({
      id: id,
      kind: z.enum(VARIANT_KINDS),
      equipmentKey: z.enum(EQUIPMENT_KEYS).optional().describe('E.g. "thermomix_tm6".'),
      label: text(80).optional().describe('E.g. "Mit dem Thermomix".'),
      description: Markdown.max(2000).optional(),
      isBase: z.boolean().default(false).describe('The default variant; at most one.'),
      provenance: ProvenanceMap.optional(),
    })
    .describe(
      'Alternative preparation (manual, Thermomix, airfryer …) within the same recipe. Steps ' +
        'and ingredients without variantId apply to all variants.',
    )

  const StepIngredientAmount = z
    .discriminatedUnion('mode', [
      z.object({ mode: z.literal('full') }),
      z.object({
        mode: z.literal('fraction'),
        fraction: z.number().gt(0).lte(1).describe('Share of the ingredient, 0.5 = half.'),
      }),
      z.object({ mode: z.literal('quantity'), quantity: QuantityField }),
      z.object({ mode: z.literal('remaining') }),
    ])
    .describe(
      'How much of the ingredient this step uses: full = everything; fraction = share ' +
        '("die Hälfte des Zuckers" → 0.5); quantity = explicit amount ("50 g vom Zucker", scales ' +
        'with servings); remaining = what earlier steps did not use ("den restlichen Zucker").',
    )

  const StepIngredientRef = z.object({
    ingredientId: ref.describe('Id of an ingredient in ingredientGroups.'),
    amount: StepIngredientAmount.default({ mode: 'full' }),
    note: z.string().max(200).optional(),
  })

  const StepVariantOverride = z
    .object({
      variantId: ref,
      title: text(200).optional(),
      body: Markdown.min(1).max(10_000).optional(),
      settings: StepSettings.optional().describe('Replaces the step settings for this variant.'),
      omit: z.boolean().default(false).describe('true = skip this step in this variant.'),
    })
    .describe('Variant-specific replacement of title, body or settings of a shared step.')

  const Step = z.object({
    id: id,
    title: text(200).optional(),
    body: Markdown.min(1)
      .max(10_000)
      .describe('Instruction text. Mention amounts via `ingredients`, not only in the text.'),
    variantId: ref.optional().describe('Only for this variant; omit = all variants.'),
    settings: StepSettings.optional(),
    ingredients: z
      .array(StepIngredientRef)
      .max(RECIPE_LIMITS.stepIngredients)
      .default([])
      .describe('Ingredients used in this step, with partial amounts.'),
    overrides: z.array(StepVariantOverride).max(RECIPE_LIMITS.variants).default([]),
    images: z.array(StepImage).max(RECIPE_LIMITS.stepImages).optional(),
    alerts: z.array(Alert).max(RECIPE_LIMITS.alertsPerEntity).optional(),
    provenance: ProvenanceMap.optional(),
  })

  const Phase = z
    .object({
      id: id,
      kind: z.enum(PHASE_KINDS).optional(),
      title: text(120).describe('E.g. "Teig", "Backen".'),
      description: Markdown.max(4000).optional(),
      steps: z.array(Step).max(RECIPE_LIMITS.stepsTotal),
      alerts: z.array(Alert).max(RECIPE_LIMITS.alertsPerEntity).optional(),
      provenance: ProvenanceMap.optional(),
    })
    .describe('Optional preparation phase; simple recipes use top-level `steps` instead.')

  const content = {
    title: text(200),
    description: Markdown.max(5000).nullish().describe('Short teaser shown below the title.'),
    language: z
      .string()
      .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/)
      .nullish()
      .describe('Content language as BCP 47 tag, e.g. "de" or "en".'),
    status: z
      .enum(RECIPE_STATUSES)
      .nullish()
      .describe('draft (default for new recipes) or published.'),
    yield: RecipeYield.nullish(),
    scalingNote: z.string().max(500).nullish().describe('E.g. "Für 2 Bleche verdoppeln".'),
    difficulty: z.enum(DIFFICULTIES).nullish(),
    times: RecipeTimes.nullish(),
    categories: z.array(CategoryRef).max(RECIPE_LIMITS.categories).optional(),
    tags: z.array(text(50)).max(RECIPE_LIMITS.tags).optional(),
    tools: z.array(RecipeTool).max(RECIPE_LIMITS.tools).optional(),
    source: RecipeSource.nullish(),
    authorName: text(120).nullish(),
    origin: text(200).nullish().describe('Herkunft, e.g. "Omas Rezept" or "Süditalien".'),
    storage: RecipeStorage.nullish(),
    nutrition: RecipeNutrition.nullish(),
    images: z.array(RecipeImage).max(RECIPE_LIMITS.images).optional(),
    variants: z.array(Variant).max(RECIPE_LIMITS.variants).optional(),
    ingredientGroups: z
      .array(IngredientGroup)
      .max(RECIPE_LIMITS.ingredientGroups)
      .optional()
      .describe('Ingredient groups; use one untitled group for simple recipes.'),
    phases: z
      .array(Phase)
      .max(RECIPE_LIMITS.phases)
      .optional()
      .describe('Use EITHER phases (each with steps) OR top-level steps, never both.'),
    steps: z
      .array(Step)
      .max(RECIPE_LIMITS.stepsTotal)
      .optional()
      .describe('Steps of a recipe without phases.'),
    alerts: z.array(Alert).max(RECIPE_LIMITS.alerts).optional().describe('Recipe-level alerts.'),
    provenance: ProvenanceMap.nullish().describe(
      'Origin of recipe-level fields, e.g. {"times.bake":{"status":"estimated"}}. Nested ' +
        'entities (ingredients, steps, variants, phases) carry their own `provenance`.',
    ),
  }

  return {
    Alert,
    Ingredient,
    IngredientGroup,
    Variant,
    StepIngredientAmount,
    StepIngredientRef,
    StepVariantOverride,
    Step,
    Phase,
    content,
  }
}

const input = buildContentSchemas(LocalRef, LocalRef)
const output = buildContentSchemas(Uuid, Uuid)

export const RecipeAlert = input.Alert
export type RecipeAlert = z.output<typeof RecipeAlert>
export const RecipeIngredient = input.Ingredient
export type RecipeIngredient = z.output<typeof RecipeIngredient>
export const RecipeIngredientGroup = input.IngredientGroup
export type RecipeIngredientGroup = z.output<typeof RecipeIngredientGroup>
export const RecipeVariant = input.Variant
export type RecipeVariant = z.output<typeof RecipeVariant>
export const StepIngredientAmount = input.StepIngredientAmount
export type StepIngredientAmount = z.output<typeof StepIngredientAmount>
export const StepIngredientRef = input.StepIngredientRef
export type StepIngredientRef = z.output<typeof StepIngredientRef>
export const StepVariantOverride = input.StepVariantOverride
export type StepVariantOverride = z.output<typeof StepVariantOverride>
export const RecipeStep = input.Step
export type RecipeStep = z.output<typeof RecipeStep>
export const RecipePhase = input.Phase
export type RecipePhase = z.output<typeof RecipePhase>

/** Recipe document as sent by editor, REST and MCP for create / full update. */
export const RecipeDocumentInput = z
  .object({
    ...input.content,
    provenanceDefault: ProvenanceStatus.optional().describe(
      'Status for every field without an explicit provenance entry. MCP imports default to ' +
        '"agent_added"; send "confirmed" only when the user or source confirmed the content.',
    ),
  })
  .describe(
    'Complete recipe. Never invent missing information: leave fields empty or mark them in ' +
      'provenance as "unknown" / "estimated".',
  )
/** Parsed input document (nested defaults applied). */
export type RecipeDocumentInput = z.output<typeof RecipeDocumentInput>
/** Raw input document as accepted on the wire. */
export type RecipeDocumentInputRaw = z.input<typeof RecipeDocumentInput>

/** Partial update: any subset of the top-level keys; omitted keys stay unchanged. */
export const RecipePatch = RecipeDocumentInput.partial().describe(
  'Subset of top-level recipe keys to replace; omitted keys stay unchanged, null clears a value. ' +
    'Arrays (e.g. ingredientGroups) are replaced as a whole.',
)
export type RecipePatch = z.output<typeof RecipePatch>

/** Recipe document as returned by the server: UUIDs everywhere plus metadata. */
export const RecipeDocument = z.object({
  ...output.content,
  id: Uuid,
  ownerId: Uuid,
  revision: z.number().int().min(1).describe('Send as expectedRevision when updating.'),
  status: z.enum(RECIPE_STATUSES),
  language: z.string(),
  needsReview: z.boolean().describe('true while unconfirmed (agent-added/estimated) data exists.'),
  totalTimeMinutes: z.number().int().min(0).nullable(),
  duplicatedFromRecipeId: Uuid.nullable().optional(),
  categories: z.array(z.object({ id: Uuid, name: z.string() })),
  tags: z.array(z.string()),
  tools: z.array(RecipeTool),
  images: z.array(RecipeImage),
  variants: z.array(output.Variant),
  ingredientGroups: z.array(output.IngredientGroup),
  phases: z.array(output.Phase),
  steps: z.array(output.Step),
  alerts: z.array(output.Alert),
  createdAt: Timestamp,
  updatedAt: Timestamp,
})
export type RecipeDocument = z.output<typeof RecipeDocument>

export const DUPLICATE_POLICIES = ['warn', 'skip', 'create'] as const

export const RecipeWriteOptions = z.object({
  cookbookId: Uuid.optional().describe('Add the recipe to this cookbook.'),
  chapterId: Uuid.optional().describe('Chapter of `cookbookId`.'),
  idempotencyKey: z
    .string()
    .regex(/^[A-Za-z0-9_.:-]{8,128}$/)
    .optional()
    .describe('Unique key per logical write; retries with the same key return the first result.'),
  expectedRevision: z
    .number()
    .int()
    .min(1)
    .optional()
    .describe('Required for updates: the revision you read. A mismatch is reported as conflict.'),
  duplicatePolicy: z
    .enum(DUPLICATE_POLICIES)
    .default('warn')
    .describe(
      'When a similar recipe exists: warn = save and report it, skip = do not save, ' +
        'create = save without warning.',
    ),
  markReviewed: z
    .boolean()
    .optional()
    .describe('true = the user reviewed everything; clears needsReview.'),
})
export type RecipeWriteOptions = z.output<typeof RecipeWriteOptions>
