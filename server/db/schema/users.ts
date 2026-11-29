import { sql } from 'drizzle-orm'
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  uniqueIndex,
  uuid,
  check,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core'
import { createdAt, id, tstz, updatedAt } from './_columns'
import { userRole, userStatus } from './enums'
import { mediaObjects } from './media'
import { recipes } from './recipes'

export const users = pgTable(
  'users',
  {
    id: id(),
    email: text('email'),
    emailVerifiedAt: tstz('email_verified_at'),
    username: text('username'),
    displayName: text('display_name').notNull(),
    avatarMediaId: uuid('avatar_media_id').references((): AnyPgColumn => mediaObjects.id, {
      onDelete: 'set null',
    }),
    role: userRole('role').notNull().default('user'),
    status: userStatus('status').notNull().default('active'),
    lastLoginAt: tstz('last_login_at'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: tstz('deleted_at'),
  },
  (t) => [
    uniqueIndex('users_email_lower_uq')
      .on(sql`lower(${t.email})`)
      .where(sql`${t.email} is not null`),
    uniqueIndex('users_username_lower_uq')
      .on(sql`lower(${t.username})`)
      .where(sql`${t.username} is not null`),
  ],
)

export interface UserUiPreferences {
  recipeView?: 'grid' | 'list'
  cookbookView?: 'shelf' | 'list'
  convertUnits?: boolean
}

export const userPreferences = pgTable('user_preferences', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  locale: text('locale'), // null = system language
  theme: text('theme').notNull().default('system'), // light | dark | system
  fontScale: text('font_scale').notNull().default('md'), // xs | sm | md | lg | xl
  reducedMotion: text('reduced_motion').notNull().default('system'), // system | on | off
  unitSystem: text('unit_system').notNull().default('metric'), // metric | imperial
  temperatureUnit: text('temperature_unit').notNull().default('C'), // C | F
  preferredVariantKinds: text('preferred_variant_kinds')
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  defaultServings: integer('default_servings'),
  ui: jsonb('ui')
    .$type<UserUiPreferences>()
    .notNull()
    .default(sql`'{}'::jsonb`),
  updatedAt: updatedAt(),
})

export const userEquipment = pgTable(
  'user_equipment',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    equipmentKey: text('equipment_key').notNull(),
    label: text('label'),
    model: text('model'),
    attachments: text('attachments')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [index('user_equipment_user_idx').on(t.userId)],
)

export const recipeUserData = pgTable(
  'recipe_user_data',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    favorite: boolean('favorite').notNull().default(false),
    favoritedAt: tstz('favorited_at'),
    rating: smallint('rating'),
    personalNote: text('personal_note'),
    lastOpenedAt: tstz('last_opened_at'),
    lastCookedAt: tstz('last_cooked_at'),
    cookCount: integer('cook_count').notNull().default(0),
    preferredVariantId: uuid('preferred_variant_id'),
    preferredServings: integer('preferred_servings'),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.recipeId] }),
    index('recipe_user_data_favorite_idx')
      .on(t.userId, t.favorite)
      .where(sql`${t.favorite}`),
    index('recipe_user_data_opened_idx').on(t.userId, t.lastOpenedAt.desc()),
    index('recipe_user_data_cooked_idx').on(t.userId, t.lastCookedAt.desc()),
    check('recipe_user_data_rating_ck', sql`${t.rating} is null or ${t.rating} between 1 and 5`),
  ],
)
