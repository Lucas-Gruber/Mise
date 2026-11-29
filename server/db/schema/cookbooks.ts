import { sql } from 'drizzle-orm'
import {
  boolean,
  foreignKey,
  index,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { createdAt, id, tstz, updatedAt } from './_columns'
import { cookbookRole, cookbookVisibility } from './enums'
import { mediaObjects } from './media'
import { recipes } from './recipes'
import { users } from './users'

export interface CookbookCoverStyle {
  /** Name of a curated cover palette (resolved to design tokens in the UI). */
  palette?: string
  pattern?: string
  typography?: 'serif' | 'sans'
}

export const cookbooks = pgTable(
  'cookbooks',
  {
    id: id(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    title: text('title').notNull(),
    subtitle: text('subtitle'),
    description: text('description'),
    coverMediaId: uuid('cover_media_id').references(() => mediaObjects.id, {
      onDelete: 'set null',
    }),
    coverStyle: jsonb('cover_style').$type<CookbookCoverStyle>(),
    visibility: cookbookVisibility('visibility').notNull().default('members'),
    sortMode: text('sort_mode').notNull().default('manual'), // manual | title | created | updated
    language: text('language'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: tstz('deleted_at'),
  },
  (t) => [index('cookbooks_owner_idx').on(t.ownerId)],
)

export const cookbookMembers = pgTable(
  'cookbook_members',
  {
    cookbookId: uuid('cookbook_id')
      .notNull()
      .references(() => cookbooks.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: cookbookRole('role').notNull(),
    addedBy: uuid('added_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.cookbookId, t.userId] }),
    // Exactly one owner per cookbook.
    uniqueIndex('cookbook_members_one_owner_uq')
      .on(t.cookbookId)
      .where(sql`${t.role} = 'owner'`),
    index('cookbook_members_user_idx').on(t.userId, t.cookbookId),
  ],
)

export const cookbookChapters = pgTable(
  'cookbook_chapters',
  {
    id: id(),
    cookbookId: uuid('cookbook_id')
      .notNull()
      .references(() => cookbooks.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    description: text('description'),
    sortKey: text('sort_key').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('cookbook_chapters_id_cookbook_uq').on(t.id, t.cookbookId),
    index('cookbook_chapters_sort_idx').on(t.cookbookId, t.sortKey),
  ],
)

export const cookbookRecipes = pgTable(
  'cookbook_recipes',
  {
    cookbookId: uuid('cookbook_id')
      .notNull()
      .references(() => cookbooks.id, { onDelete: 'cascade' }),
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    chapterId: uuid('chapter_id'),
    // Fractional index (see `fractional-indexing`): reordering touches a single row.
    sortKey: text('sort_key').notNull(),
    addedBy: uuid('added_by').references(() => users.id, { onDelete: 'set null' }),
    addedAt: tstz('added_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.cookbookId, t.recipeId] }),
    // A chapter can never belong to a different cookbook.
    foreignKey({
      name: 'cookbook_recipes_chapter_fk',
      columns: [t.chapterId, t.cookbookId],
      foreignColumns: [cookbookChapters.id, cookbookChapters.cookbookId],
    }),
    index('cookbook_recipes_recipe_idx').on(t.recipeId),
    index('cookbook_recipes_sort_idx').on(t.cookbookId, t.chapterId, t.sortKey),
  ],
)

export const cookbookUserState = pgTable(
  'cookbook_user_state',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    cookbookId: uuid('cookbook_id')
      .notNull()
      .references(() => cookbooks.id, { onDelete: 'cascade' }),
    lastOpenedAt: tstz('last_opened_at'),
    pinned: boolean('pinned').notNull().default(false),
    librarySortKey: text('library_sort_key'),
  },
  (t) => [primaryKey({ columns: [t.userId, t.cookbookId] })],
)
