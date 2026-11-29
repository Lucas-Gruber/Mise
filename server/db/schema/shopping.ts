import { sql } from 'drizzle-orm'
import {
  bigint,
  boolean,
  doublePrecision,
  index,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'
import { createdAt, id, quantityColumns, tstz, updatedAt } from './_columns'
import { listRole } from './enums'
import { quantityChecks, recipes } from './recipes'
import { users } from './users'

export const shoppingLists = pgTable('shopping_lists', {
  id: id(),
  ownerId: uuid('owner_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  // Incremented in every mutating transaction; clients pull changes with ?sinceSeq=.
  changeSeq: bigint('change_seq', { mode: 'number' }).notNull().default(0),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  archivedAt: tstz('archived_at'),
})

export const shoppingListMembers = pgTable(
  'shopping_list_members',
  {
    listId: uuid('list_id')
      .notNull()
      .references(() => shoppingLists.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: listRole('role').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.listId, t.userId] }),
    uniqueIndex('shopping_list_members_one_owner_uq')
      .on(t.listId)
      .where(sql`${t.role} = 'owner'`),
    index('shopping_list_members_user_idx').on(t.userId),
  ],
)

export const shoppingListItems = pgTable(
  'shopping_list_items',
  {
    // Client-generated (UUIDv7) so items can be created offline.
    id: uuid('id').primaryKey(),
    listId: uuid('list_id')
      .notNull()
      .references(() => shoppingLists.id, { onDelete: 'cascade' }),
    sortKey: text('sort_key').notNull(),
    name: text('name').notNull(),
    nameKey: text('name_key').notNull(),
    ...quantityColumns(),
    mergeGroup: text('merge_group').notNull(),
    category: text('category'),
    note: text('note'),
    checked: boolean('checked').notNull().default(false),
    checkedAt: tstz('checked_at'),
    checkedBy: uuid('checked_by').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    changeSeq: bigint('change_seq', { mode: 'number' }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: tstz('deleted_at'),
  },
  (t) => [
    index('shopping_list_items_seq_idx').on(t.listId, t.changeSeq),
    index('shopping_list_items_order_idx').on(t.listId, t.checked, t.category, t.sortKey),
    index('shopping_list_items_merge_idx')
      .on(t.listId, t.nameKey, t.mergeGroup)
      .where(sql`not ${t.checked} and ${t.deletedAt} is null`),
    ...quantityChecks('shopping_list_items', t),
  ],
)

/** Which recipe contributed how much – lets a recipe be removed from the list again. */
export const shoppingListItemSources = pgTable(
  'shopping_list_item_sources',
  {
    id: id(),
    itemId: uuid('item_id')
      .notNull()
      .references(() => shoppingListItems.id, { onDelete: 'cascade' }),
    recipeId: uuid('recipe_id').references(() => recipes.id, { onDelete: 'set null' }),
    ingredientId: uuid('ingredient_id'),
    recipeTitleSnapshot: text('recipe_title_snapshot').notNull(),
    servings: doublePrecision('servings'),
    scaleFactor: doublePrecision('scale_factor').notNull().default(1),
    qKind: text('q_kind').notNull(),
    qValue: doublePrecision('q_value'),
    qMin: doublePrecision('q_min'),
    qMax: doublePrecision('q_max'),
    unit: text('unit'),
    addedBy: uuid('added_by').references(() => users.id, { onDelete: 'set null' }),
    addedAt: tstz('added_at').notNull().defaultNow(),
  },
  (t) => [index('shopping_list_item_sources_item_idx').on(t.itemId)],
)
