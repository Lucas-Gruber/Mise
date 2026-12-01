import type {
  RecipeDocument,
  RecipeDocumentInputRaw,
  RecipeWriteOptions,
} from '#shared/schemas/recipe'

export type RecipeView = RecipeDocument & {
  permissions: { edit: boolean; delete: boolean; duplicate: boolean }
}

export interface RecipeSummary {
  id: string
  title: string
  description: string | null
  status: 'draft' | 'published'
  needsReview: boolean
  totalTimeMinutes: number | null
  yieldAmount: number | null
  yieldUnit: string | null
  difficulty: string | null
  tags: string[]
  coverMediaId: string | null
  ownerId: string
  favorite: boolean
  rating: number | null
  updatedAt: string
}

export interface RecipeUserData {
  favorite: boolean
  rating: number | null
  personalNote: string | null
  lastOpenedAt: string | null
  lastCookedAt: string | null
  cookCount: number
  preferredServings: number | null
  preferredVariantId: string | null
}

export interface RecipeWriteResult {
  recipe: RecipeView
  revision: number
  warnings: { path: (string | number)[]; code: string; message: string }[]
  duplicates: { id: string; title: string }[]
  skipped?: boolean
}

export interface RecipeListParams {
  q?: string
  cookbookId?: string
  category?: string
  favorites?: boolean
  opened?: boolean
  tags?: string
  sort?: 'updated' | 'title' | 'created' | 'opened'
  status?: 'draft' | 'published'
  needsReview?: boolean
  limit?: number
  cursor?: string
}

export function useRecipe(id: MaybeRefOrGetter<string>) {
  return useFetch<RecipeView>(() => `/api/v1/recipes/${toValue(id)}`, {
    key: `recipe:${toValue(id)}`,
  })
}

export function useRecipeList(params: MaybeRefOrGetter<RecipeListParams>, key = 'recipes') {
  return useFetch<{ items: RecipeSummary[]; nextCursor: string | null }>('/api/v1/recipes', {
    key,
    query: computed(() => toValue(params)),
    default: () => ({ items: [], nextCursor: null }),
  })
}

export const recipeApi = {
  create: (recipe: RecipeDocumentInputRaw, options?: Partial<RecipeWriteOptions>) =>
    $fetch<RecipeWriteResult>('/api/v1/recipes', { method: 'POST', body: { recipe, options } }),
  update: (id: string, recipe: RecipeDocumentInputRaw, options?: Partial<RecipeWriteOptions>) =>
    $fetch<RecipeWriteResult>(`/api/v1/recipes/${id}`, {
      method: 'PUT',
      body: { recipe, options },
    }),
  patch: (
    id: string,
    patch: Partial<RecipeDocumentInputRaw>,
    options?: Partial<RecipeWriteOptions>,
  ) =>
    $fetch<RecipeWriteResult>(`/api/v1/recipes/${id}`, {
      method: 'PATCH',
      body: { patch, options },
    }),
  remove: (id: string) => $fetch(`/api/v1/recipes/${id}`, { method: 'DELETE' }),
  duplicate: (id: string) =>
    $fetch<RecipeView>(`/api/v1/recipes/${id}/duplicate`, { method: 'POST' }),
  me: (id: string) => $fetch<RecipeUserData>(`/api/v1/recipes/${id}/me`),
  updateMe: (id: string, patch: Partial<RecipeUserData> & { opened?: boolean; cooked?: boolean }) =>
    $fetch<RecipeUserData>(`/api/v1/recipes/${id}/me`, { method: 'PATCH', body: patch }),
  cookbooks: (id: string) =>
    $fetch<{ items: { id: string; title: string }[] }>(`/api/v1/recipes/${id}/cookbooks`),
  addToCookbook: (cookbookId: string, recipeId: string) =>
    $fetch(`/api/v1/cookbooks/${cookbookId}/recipes`, { method: 'POST', body: { recipeId } }),
  removeFromCookbook: (cookbookId: string, recipeId: string) =>
    $fetch(`/api/v1/cookbooks/${cookbookId}/recipes/${recipeId}`, { method: 'DELETE' }),
}

/** URL of a stored media object (permission-checked by the server). */
export const mediaUrl = (mediaId: string | null | undefined, rendition = 'w1280') =>
  mediaId ? `/api/v1/media/${mediaId}/${rendition}` : null
