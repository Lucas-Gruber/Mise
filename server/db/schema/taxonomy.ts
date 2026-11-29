import { index, pgTable, primaryKey, text, unique, uuid } from 'drizzle-orm/pg-core'
import { createdAt, id } from './_columns'
import { recipes } from './recipes'
import { users } from './users'

/** System categories (owner_id null, managed by admins) or a user's own categories. */
export const categories = pgTable(
  'categories',
  {
    id: id(),
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    icon: text('icon'),
    sortKey: text('sort_key').notNull(),
    createdAt: createdAt(),
  },
  (t) => [unique('categories_owner_slug_uq').on(t.ownerId, t.slug).nullsNotDistinct()],
)

export const recipeCategories = pgTable(
  'recipe_categories',
  {
    recipeId: uuid('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
  },
  (t) => [
    primaryKey({ columns: [t.recipeId, t.categoryId] }),
    index('recipe_categories_category_idx').on(t.categoryId),
  ],
)
