<script setup lang="ts">
import type { RecipeListParams, RecipeSummary } from '~/composables/useRecipes'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
useHead({ title: () => t('nav.recipes') })

type Filter = 'all' | 'favorites' | 'drafts' | 'review'
const search = ref(typeof route.query.q === 'string' ? route.query.q : '')
const filter = ref<Filter>(
  (['all', 'favorites', 'drafts', 'review'] as const).find((f) => f === route.query.filter) ??
    'all',
)
const ALL_CATEGORIES = 'all'
const category = ref<string>(
  typeof route.query.category === 'string' && route.query.category
    ? route.query.category
    : ALL_CATEGORIES,
)
const sort = ref<NonNullable<RecipeListParams['sort']>>('updated')
const debounced = refDebounced(search, 250)

const params = computed<RecipeListParams>(() => ({
  q: debounced.value.trim() || undefined,
  favorites: filter.value === 'favorites' || undefined,
  status: filter.value === 'drafts' ? 'draft' : undefined,
  needsReview: filter.value === 'review' || undefined,
  category: category.value !== ALL_CATEGORIES ? category.value : undefined,
  sort: sort.value,
  limit: 30,
}))

watch([debounced, filter, category], () => {
  router.replace({
    query: {
      ...(debounced.value ? { q: debounced.value } : {}),
      ...(filter.value !== 'all' ? { filter: filter.value } : {}),
      ...(category.value !== ALL_CATEGORIES ? { category: category.value } : {}),
    },
  })
})
// Category links on the recipe page navigate here with a new query.
watch(
  () => route.query.category,
  (value) => {
    category.value = typeof value === 'string' && value ? value : ALL_CATEGORIES
  },
)

const { data, status } = await useRecipeList(params)
const extra = ref<RecipeSummary[]>([])
const cursor = ref<string | null>(null)
watch(
  data,
  (d) => {
    extra.value = []
    cursor.value = d.nextCursor
  },
  { immediate: true },
)
const items = computed(() => [...data.value.items, ...extra.value])
const loadingMore = ref(false)

async function loadMore() {
  if (!cursor.value) return
  loadingMore.value = true
  try {
    const page = await $fetch<{ items: RecipeSummary[]; nextCursor: string | null }>(
      '/api/v1/recipes',
      {
        query: { ...params.value, cursor: cursor.value },
      },
    )
    extra.value.push(...page.items)
    cursor.value = page.nextCursor
  } finally {
    loadingMore.value = false
  }
}

const filters = computed(() =>
  (['all', 'favorites', 'drafts', 'review'] as const).map((value) => ({
    value,
    label: t(`recipes.filters.${value}`),
  })),
)
const sortOptions = computed(() =>
  (['updated', 'title', 'created', 'opened'] as const).map((value) => ({
    value,
    label: t(`recipes.sort.${value}`),
  })),
)
const { categories, categoryLabel } = useCategories()
const categoryOptions = computed(() => [
  { value: ALL_CATEGORIES, label: t('recipes.allCategories'), icon: 'i-lucide-shapes' },
  ...categories.value.map((c) => ({ value: c.id, label: categoryLabel(c), icon: categoryIcon(c) })),
])
const categoryIconName = computed(
  () => categoryOptions.value.find((o) => o.value === category.value)?.icon ?? 'i-lucide-shapes',
)
const filtered = computed(
  () => Boolean(params.value.q) || filter.value !== 'all' || category.value !== ALL_CATEGORIES,
)
</script>

<template>
  <div>
    <AppPageHeader :title="t('nav.recipes')">
      <template #actions>
        <UButton to="/recipes/new" icon="i-lucide-plus" size="lg">
          <span class="max-sm:sr-only">{{ t('nav.newRecipe') }}</span>
        </UButton>
      </template>
    </AppPageHeader>

    <div
      class="sticky top-0 z-20 -mx-4 mb-4 space-y-3 bg-default/95 px-4 pt-2 pb-3 backdrop-blur-md sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:bg-transparent lg:px-0 lg:backdrop-blur-none"
    >
      <UInput
        v-model="search"
        type="search"
        icon="i-lucide-search"
        size="xl"
        :placeholder="t('recipes.searchPlaceholder')"
        :aria-label="t('common.search')"
        class="w-full"
      />
      <div
        class="flex items-center gap-2 overflow-x-auto pb-1"
        role="radiogroup"
        :aria-label="t('recipes.filter')"
      >
        <USelect
          v-model="category"
          :items="categoryOptions"
          :icon="categoryIconName"
          :aria-label="t('recipes.category')"
          variant="none"
          class="min-h-9 max-w-56 shrink-0 rounded-full text-sm font-medium"
          :class="
            category === ALL_CATEGORIES
              ? 'border border-default text-toned hover:bg-hover'
              : 'border border-primary bg-primary-subtle text-highlighted'
          "
          :content="{ align: 'start' }"
          data-testid="category-filter"
        />
        <button
          v-for="f in filters"
          :key="f.value"
          type="button"
          role="radio"
          :aria-checked="filter === f.value"
          class="min-h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium transition-colors"
          :class="
            filter === f.value
              ? 'border-primary bg-primary-subtle text-highlighted'
              : 'border-default text-toned hover:bg-hover'
          "
          @click="filter = f.value"
        >
          {{ f.label }}
        </button>
        <USelect
          v-model="sort"
          :items="sortOptions"
          :aria-label="t('recipes.sortLabel')"
          variant="ghost"
          class="ml-auto shrink-0"
          :disabled="Boolean(params.q)"
        />
      </div>
    </div>

    <ul
      v-if="items.length"
      class="divide-y divide-(--ui-border-muted)"
      :aria-busy="status === 'pending'"
    >
      <li v-for="r in items" :key="r.id">
        <RecipeListItem :recipe="r" />
      </li>
    </ul>
    <AppEmptyState
      v-else-if="status !== 'pending'"
      :icon="filtered ? 'i-lucide-search-x' : 'i-lucide-book-open-text'"
      :title="filtered ? t('recipes.noResults') : t('recipes.emptyTitle')"
      :description="filtered ? t('recipes.noResultsHint') : t('recipes.emptyDescription')"
    >
      <UButton v-if="!filtered" to="/recipes/new" icon="i-lucide-plus" size="lg">
        {{ t('nav.newRecipe') }}
      </UButton>
    </AppEmptyState>

    <div v-if="cursor" class="mt-6 flex justify-center">
      <UButton variant="outline" color="neutral" :loading="loadingMore" @click="loadMore">
        {{ t('recipes.loadMore') }}
      </UButton>
    </div>
  </div>
</template>
