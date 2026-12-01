import { z } from 'zod'
import { RecipeDocumentInput, RecipePatch, RecipeWriteOptions } from './recipe'
import { Uuid } from './common'

/** REST body for creating / fully replacing a recipe. */
export const RecipeWriteBody = z.object({
  recipe: RecipeDocumentInput,
  options: RecipeWriteOptions.partial().optional(),
})

export const RecipePatchBody = z.object({
  patch: RecipePatch,
  options: RecipeWriteOptions.partial().optional(),
})

export const RecipeListQuery = z.object({
  q: z.string().max(200).optional(),
  cookbookId: Uuid.optional(),
  category: Uuid.optional().describe('Only recipes in this category.'),
  favorites: z.stringbool().optional(),
  opened: z.stringbool().optional(),
  tags: z
    .union([z.string(), z.array(z.string())])
    .transform((v) => (Array.isArray(v) ? v : v.split(',')).filter(Boolean).slice(0, 20))
    .optional(),
  equipment: z
    .union([z.string(), z.array(z.string())])
    .transform((v) => (Array.isArray(v) ? v : v.split(',')).filter(Boolean).slice(0, 20))
    .optional(),
  maxTotalMinutes: z.coerce.number().int().min(1).max(100_000).optional(),
  minRating: z.coerce.number().int().min(1).max(5).optional(),
  status: z.enum(['draft', 'published']).optional(),
  needsReview: z.stringbool().optional(),
  sort: z.enum(['updated', 'title', 'created', 'opened']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  cursor: z.string().max(100).optional(),
})

export const RecipeUserDataPatch = z.object({
  favorite: z.boolean().optional(),
  rating: z.number().int().min(1).max(5).nullable().optional(),
  personalNote: z.string().max(10_000).nullable().optional(),
  opened: z.boolean().optional(),
  cooked: z.boolean().optional(),
  preferredServings: z.number().int().min(1).max(10_000).nullable().optional(),
  preferredVariantId: Uuid.nullable().optional(),
})

export const AddCookbookRecipeBody = z.object({
  recipeId: Uuid,
  chapterId: Uuid.nullish(),
})

export const CategoryInput = z.object({
  name: z.string().trim().min(1).max(80),
  icon: z.string().max(60).nullish(),
})

export interface CategoryInfo {
  id: string
  name: string
  /** Stable key of built-in categories (translated in the app); null for own categories. */
  slug: string | null
  icon: string | null
  /** true for categories created by the user (editable), false for built-in ones. */
  own: boolean
}
