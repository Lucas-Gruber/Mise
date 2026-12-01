import type { CategoryInfo } from '#shared/schemas/recipe-api'

/** Fallback icon for categories without one (own categories). */
export const CATEGORY_FALLBACK_ICON = 'i-lucide-tag'

/**
 * Icons the app can render. Icons are bundled at build time by scanning for literal names
 * (`icon.provider: 'none'`), so a category icon is only shown when it is listed here; this
 * covers the built-in categories (server/db/migrations/0003_seed_categories.sql).
 */
const CATEGORY_ICONS: Readonly<Record<string, string>> = {
  'egg-fried': 'i-lucide-egg-fried',
  'utensils-crossed': 'i-lucide-utensils-crossed',
  soup: 'i-lucide-soup',
  salad: 'i-lucide-salad',
  beef: 'i-lucide-beef',
  leaf: 'i-lucide-leaf',
  fish: 'i-lucide-fish',
  carrot: 'i-lucide-carrot',
  droplets: 'i-lucide-droplets',
  sandwich: 'i-lucide-sandwich',
  'ice-cream-cone': 'i-lucide-ice-cream-cone',
  'cake-slice': 'i-lucide-cake-slice',
  cookie: 'i-lucide-cookie',
  croissant: 'i-lucide-croissant',
  'cup-soda': 'i-lucide-cup-soda',
  tag: 'i-lucide-tag',
}

export const categoryIcon = (c: Pick<CategoryInfo, 'icon'> | null | undefined) =>
  (c?.icon && CATEGORY_ICONS[c.icon]) || CATEGORY_FALLBACK_ICON

/**
 * Built-in and own categories (MASTERPROMPT §21), shared by editor, detail page and library via
 * one cached request. Built-in categories are shown translated by their slug.
 */
export function useCategories() {
  const { t, te } = useI18n()
  const { data, refresh, status } = useFetch<{ items: CategoryInfo[] }>('/api/v1/categories', {
    key: 'categories',
    default: () => ({ items: [] }),
  })
  const categories = computed(() => data.value?.items ?? [])
  const byId = computed(() => new Map(categories.value.map((c) => [c.id, c])))

  /** Display name: translated for built-in categories, else the stored name. */
  function categoryLabel(c: { id?: string | null; name?: string | null; slug?: string | null }) {
    const info = c.id ? byId.value.get(c.id) : undefined
    const slug = c.slug ?? info?.slug
    if (slug && te(`categories.builtin.${slug}`)) return t(`categories.builtin.${slug}`)
    return info?.name ?? c.name ?? ''
  }

  return { categories, byId, status, refresh, categoryLabel }
}

export const categoryApi = {
  create: (body: { name: string; icon?: string | null }) =>
    $fetch<CategoryInfo>('/api/v1/categories', { method: 'POST', body }),
  update: (id: string, body: { name?: string; icon?: string | null }) =>
    $fetch<CategoryInfo>(`/api/v1/categories/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => $fetch(`/api/v1/categories/${id}`, { method: 'DELETE' }),
}

/** True when a request failed because the category name already exists (409 "taken"). */
export function isCategoryNameTaken(e: unknown): boolean {
  const error = (e as { data?: { data?: { error?: { code?: string; reason?: string } } } })?.data
    ?.data?.error
  return error?.code === 'CONFLICT' && error.reason === 'taken'
}
