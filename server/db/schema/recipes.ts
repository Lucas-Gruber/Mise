import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import { createdAt, id, quantityColumns, tstz, tsvector, updatedAt } from './_columns'
import { alertKind, recipeStatus } from './enums'
import { mediaObjects } from './media'
import { users } from './users'

/** `{ status, note? }` per field path; a missing key means "confirmed". See ARCHITECTURE.md. */
export type ProvenanceMap = Record<
  string,
  { status: 'confirmed' | 'agent_added' | 'estimated' | 'unknown'; note?: string }
>

export interface TimeSpan {
  min: number
  max?: number
}

export interface RecipeTimes {
  prep?: TimeSpan
  cook?: TimeSpan
  bake?: TimeSpan
  rest?: TimeSpan
  chill?: TimeSpan
  total?: TimeSpan
}

export interface RecipeTool {
  name: string
  equipmentKey?: string
  note?: string
}

export interface RecipeImportMeta {
  channel: 'mcp' | 'rest' | 'web'
  clientId?: string
  clientName?: string
  importedAt: string
  idempotencyKey?: string
}

export const recipes = pgTable(
  'recipes',
  {
    id: id(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    description: text('description'),
    language: text('language').notNull().default('de'),
    status: recipeStatus('status').notNull().default('draft'),
    needsReview: boolean('needs_review').notNull().default(false),
    yieldAmount: doublePrecision('yield_amount'),
    yieldUnit: text('yield_unit'), // servings | pieces | custom
    yieldLabel: text('yield_label'),
    yieldScalable: boolean('yield_scalable').notNull().default(true),
    scalingNote: text('scaling_note'),
    difficulty: text('difficulty'), // easy | medium | hard
    times: jsonb('times').$type<RecipeTimes>(),
    totalTimeMinutes: integer('total_time_minutes'),
    tools: jsonb('tools').$type<RecipeTool[]>(),
    nutrition: jsonb('nutrition').$type<Record<string, unknown>>(),
    storageInstructions: text('storage_instructions'),
    shelfLifeText: text('shelf_life_text'),
    shelfLifeDays: integer('shelf_life_days'),
    sourceType: text('source_type'),
    sourceName: text('source_name'),
    sourceUrl: text('source_url'),
    sourceUrlNormalized: text('source_url_normalized'),
    sourceAuthor: text('source_author'),
    sourceNote: text('source_note'),
    authorName: text('author_name'),
    origin: text('origin'),
    duplicatedFromRecipeId: uuid('duplicated_from_recipe_id').references(
      (): AnyPgColumn => recipes.id,
      { onDelete: 'set null' },
    ),
    provenance: jsonb('provenance').$type<ProvenanceMap>(),
    importMeta: jsonb('import_meta').$type<RecipeImportMeta>(),
    equipmentKeys: text('equipment_keys')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    tags: text('tags')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    searchVector: tsvector('search_vector'),
    searchText: text('search_text'),
    contentFingerprint: text('content_fingerprint'),
    revision: integer('revision').notNull().default(1),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: tstz('deleted_at'),
  },
  (t) => [
    index('recipes_owner_updated_idx')
      .on(t.ownerId, t.updatedAt.desc())
      .where(sql`${t.deletedAt} is null`),
    index('recipes_search_vector_idx').using('gin', t.searchVector),
    index('recipes_search_text_trgm_idx').using('gin', sql`${t.searchText} gin_trgm_ops`),
    index('recipes_tags_idx').using('gin', t.tags),
    index('recipes_equipment_idx').using('gin', t.equipmentKeys),
    index('recipes_fingerprint_idx').on(t.ownerId, t.contentFingerprint),
    index('recipes_source_url_idx').on(t.ownerId, t.sourceUrlNormalized),
    index('recipes_total_time_idx').on(t.totalTimeMinutes),
  ],
)

const recipeIdColumn = () =>
  uuid('recipe_id')
    .notNull()
    .references(() => recipes.id, { onDelete: 'cascade' })

export const recipeIngredientGroups = pgTable(
  'recipe_ingredient_groups',
  {
    id: id(),
    recipeId: recipeIdColumn(),
    position: integer('position').notNull(),
    title: text('title'),
    note: text('note'),
  },
  (t) => [
    unique('recipe_ingredient_groups_id_recipe_uq').on(t.id, t.recipeId),
    index('recipe_ingredient_groups_pos_idx').on(t.recipeId, t.position),
  ],
)

export const recipeVariants = pgTable(
  'recipe_variants',
  {
    id: id(),
    recipeId: recipeIdColumn(),
    position: integer('position').notNull(),
    kind: text('kind').notNull(),
    equipmentKey: text('equipment_key'),
    label: text('label'),
    description: text('description'),
    isBase: boolean('is_base').notNull().default(false),
    provenance: jsonb('provenance').$type<ProvenanceMap>(),
  },
  (t) => [
    unique('recipe_variants_id_recipe_uq').on(t.id, t.recipeId),
    index('recipe_variants_pos_idx').on(t.recipeId, t.position),
    uniqueIndex('recipe_variants_one_base_uq')
      .on(t.recipeId)
      .where(sql`${t.isBase}`),
  ],
)

export const recipePhases = pgTable(
  'recipe_phases',
  {
    id: id(),
    recipeId: recipeIdColumn(),
    position: integer('position').notNull(),
    kind: text('kind'),
    title: text('title').notNull(),
    description: text('description'),
    provenance: jsonb('provenance').$type<ProvenanceMap>(),
  },
  (t) => [
    unique('recipe_phases_id_recipe_uq').on(t.id, t.recipeId),
    index('recipe_phases_pos_idx').on(t.recipeId, t.position),
  ],
)

export const recipeIngredients = pgTable(
  'recipe_ingredients',
  {
    id: id(),
    recipeId: recipeIdColumn(),
    position: integer('position').notNull(),
    groupId: uuid('group_id'),
    variantId: uuid('variant_id'),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull(),
    preparation: text('preparation'),
    note: text('note'),
    ...quantityColumns(),
    scaling: text('scaling').notNull().default('linear'),
    optional: boolean('optional').notNull().default(false),
    alternativeOfId: uuid('alternative_of_id'),
    shoppingCategory: text('shopping_category'),
    foodKey: text('food_key'),
    provenance: jsonb('provenance').$type<ProvenanceMap>(),
  },
  (t) => [
    unique('recipe_ingredients_id_recipe_uq').on(t.id, t.recipeId),
    index('recipe_ingredients_pos_idx').on(t.recipeId, t.position),
    index('recipe_ingredients_name_key_idx').on(t.nameKey),
    foreignKey({
      name: 'recipe_ingredients_group_fk',
      columns: [t.groupId, t.recipeId],
      foreignColumns: [recipeIngredientGroups.id, recipeIngredientGroups.recipeId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'recipe_ingredients_variant_fk',
      columns: [t.variantId, t.recipeId],
      foreignColumns: [recipeVariants.id, recipeVariants.recipeId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'recipe_ingredients_alternative_fk',
      columns: [t.alternativeOfId, t.recipeId],
      foreignColumns: [t.id, t.recipeId],
    }).onDelete('cascade'),
    check('recipe_ingredients_alt_self_ck', sql`${t.alternativeOfId} is distinct from ${t.id}`),
    ...quantityChecks('recipe_ingredients', t),
  ],
)

export const recipeSteps = pgTable(
  'recipe_steps',
  {
    id: id(),
    recipeId: recipeIdColumn(),
    position: integer('position').notNull(),
    phaseId: uuid('phase_id'),
    variantId: uuid('variant_id'),
    title: text('title'),
    body: text('body').notNull(),
    settings: jsonb('settings').$type<Record<string, unknown>>(),
    provenance: jsonb('provenance').$type<ProvenanceMap>(),
  },
  (t) => [
    unique('recipe_steps_id_recipe_uq').on(t.id, t.recipeId),
    index('recipe_steps_pos_idx').on(t.recipeId, t.position),
    foreignKey({
      name: 'recipe_steps_phase_fk',
      columns: [t.phaseId, t.recipeId],
      foreignColumns: [recipePhases.id, recipePhases.recipeId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'recipe_steps_variant_fk',
      columns: [t.variantId, t.recipeId],
      foreignColumns: [recipeVariants.id, recipeVariants.recipeId],
    }).onDelete('cascade'),
  ],
)

/** Step ↔ ingredient references with partial amounts. Composite FKs keep both in the same recipe. */
export const recipeStepIngredients = pgTable(
  'recipe_step_ingredients',
  {
    id: id(),
    recipeId: recipeIdColumn(),
    stepId: uuid('step_id').notNull(),
    ingredientId: uuid('ingredient_id').notNull(),
    position: integer('position').notNull(),
    amountMode: text('amount_mode').notNull().default('full'), // full | fraction | quantity | remaining
    fraction: doublePrecision('fraction'),
    qKind: text('q_kind'),
    qValue: doublePrecision('q_value'),
    qMin: doublePrecision('q_min'),
    qMax: doublePrecision('q_max'),
    unit: text('unit'),
    unitText: text('unit_text'),
    displayText: text('display_text'),
    note: text('note'),
  },
  (t) => [
    index('recipe_step_ingredients_step_idx').on(t.stepId, t.position),
    index('recipe_step_ingredients_ingredient_idx').on(t.ingredientId),
    foreignKey({
      name: 'recipe_step_ingredients_step_fk',
      columns: [t.stepId, t.recipeId],
      foreignColumns: [recipeSteps.id, recipeSteps.recipeId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'recipe_step_ingredients_ingredient_fk',
      columns: [t.ingredientId, t.recipeId],
      foreignColumns: [recipeIngredients.id, recipeIngredients.recipeId],
    }).onDelete('cascade'),
    check(
      'recipe_step_ingredients_fraction_ck',
      sql`(${t.amountMode} <> 'fraction') or (${t.fraction} > 0 and ${t.fraction} <= 1)`,
    ),
  ],
)

export const recipeStepVariantOverrides = pgTable(
  'recipe_step_variant_overrides',
  {
    recipeId: recipeIdColumn(),
    stepId: uuid('step_id').notNull(),
    variantId: uuid('variant_id').notNull(),
    title: text('title'),
    body: text('body'),
    settings: jsonb('settings').$type<Record<string, unknown>>(),
    omit: boolean('omit').notNull().default(false),
  },
  (t) => [
    primaryKey({ columns: [t.stepId, t.variantId] }),
    foreignKey({
      name: 'recipe_step_variant_overrides_step_fk',
      columns: [t.stepId, t.recipeId],
      foreignColumns: [recipeSteps.id, recipeSteps.recipeId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'recipe_step_variant_overrides_variant_fk',
      columns: [t.variantId, t.recipeId],
      foreignColumns: [recipeVariants.id, recipeVariants.recipeId],
    }).onDelete('cascade'),
  ],
)

/** NOTE / TIP / IMPORTANT / WARNING / CAUTION on recipe, phase or step level. */
export const recipeAlerts = pgTable(
  'recipe_alerts',
  {
    id: id(),
    recipeId: recipeIdColumn(),
    phaseId: uuid('phase_id'),
    stepId: uuid('step_id'),
    variantId: uuid('variant_id'),
    position: integer('position').notNull(),
    kind: alertKind('kind').notNull(),
    title: text('title'),
    body: text('body').notNull(),
  },
  (t) => [
    index('recipe_alerts_pos_idx').on(t.recipeId, t.position),
    foreignKey({
      name: 'recipe_alerts_phase_fk',
      columns: [t.phaseId, t.recipeId],
      foreignColumns: [recipePhases.id, recipePhases.recipeId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'recipe_alerts_step_fk',
      columns: [t.stepId, t.recipeId],
      foreignColumns: [recipeSteps.id, recipeSteps.recipeId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'recipe_alerts_variant_fk',
      columns: [t.variantId, t.recipeId],
      foreignColumns: [recipeVariants.id, recipeVariants.recipeId],
    }).onDelete('cascade'),
    check('recipe_alerts_level_ck', sql`num_nonnulls(${t.phaseId}, ${t.stepId}) <= 1`),
  ],
)

export const recipeMedia = pgTable(
  'recipe_media',
  {
    id: id(),
    recipeId: recipeIdColumn(),
    mediaId: uuid('media_id')
      .notNull()
      .references(() => mediaObjects.id, { onDelete: 'restrict' }),
    stepId: uuid('step_id'),
    role: text('role').notNull(), // cover | gallery | step
    position: integer('position').notNull(),
    caption: text('caption'),
    altText: text('alt_text'),
  },
  (t) => [
    index('recipe_media_pos_idx').on(t.recipeId, t.position),
    index('recipe_media_media_idx').on(t.mediaId),
    uniqueIndex('recipe_media_one_cover_uq')
      .on(t.recipeId)
      .where(sql`${t.role} = 'cover'`),
    foreignKey({
      name: 'recipe_media_step_fk',
      columns: [t.stepId, t.recipeId],
      foreignColumns: [recipeSteps.id, recipeSteps.recipeId],
    }).onDelete('cascade'),
    check('recipe_media_step_ck', sql`(${t.role} = 'step') = (${t.stepId} is not null)`),
  ],
)

export const recipeRevisions = pgTable(
  'recipe_revisions',
  {
    recipeId: recipeIdColumn(),
    revision: integer('revision').notNull(),
    document: jsonb('document').notNull(),
    savedBy: uuid('saved_by').references(() => users.id, { onDelete: 'set null' }),
    channel: text('channel').notNull(), // web | rest | mcp
    savedAt: tstz('saved_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.recipeId, t.revision] })],
)

/** CHECK constraints keeping structured quantity columns consistent. */
export function quantityChecks(
  table: string,
  t: {
    qKind: AnyPgColumn
    qValue: AnyPgColumn
    qMin: AnyPgColumn
    qMax: AnyPgColumn
  },
) {
  return [
    check(
      `${table}_q_kind_ck`,
      sql`${t.qKind} in ('exact', 'range', 'to_taste', 'as_needed', 'unspecified')`,
    ),
    check(
      `${table}_q_shape_ck`,
      sql`case ${t.qKind}
        when 'exact' then ${t.qValue} is not null and ${t.qMin} is null and ${t.qMax} is null
        when 'range' then ${t.qValue} is null and ${t.qMin} is not null and ${t.qMax} is not null and ${t.qMin} <= ${t.qMax}
        else ${t.qValue} is null and ${t.qMin} is null and ${t.qMax} is null
      end`,
    ),
    check(
      `${table}_q_nonneg_ck`,
      sql`coalesce(${t.qValue}, 0) >= 0 and coalesce(${t.qMin}, 0) >= 0 and coalesce(${t.qMax}, 0) >= 0`,
    ),
  ]
}
