<script setup lang="ts">
import { paletteFor } from '~/utils/cookbook-palettes'

const { t } = useI18n()
const { user } = useAuth()
useHead({ title: () => t('nav.home') })

const [{ data: cookbooks }, { data: recent }, { data: favorites }, { data: review }] =
  await Promise.all([
    useCookbookList(),
    useRecipeList({ sort: 'opened', opened: true, limit: 5 }, 'home-recent'),
    useRecipeList({ favorites: true, limit: 5 }, 'home-favorites'),
    useRecipeList({ needsReview: true, limit: 50 }, 'home-review'),
  ])

const greeting = computed(() => {
  const h = new Date().getHours()
  const key = h < 11 ? 'greetingMorning' : h < 18 ? 'greetingDay' : 'greetingEvening'
  const name = user.value?.displayName.split(' ')[0]
  return name ? `${t(`home.${key}`)}, ${name}` : t(`home.${key}`)
})

const shelf = computed(() =>
  cookbooks.value.items.slice(0, 6).map((c) => ({
    id: c.id,
    title: c.title,
    subtitle: c.subtitle,
    coverUrl: c.coverMediaId ? `/api/v1/media/${c.coverMediaId}/w640` : null,
    palette: c.coverStyle?.palette ?? paletteFor(c.id),
    recipeCount: c.recipeCount,
    shared: c.shared,
    to: `/cookbooks/${c.id}`,
  })),
)
const empty = computed(
  () =>
    !cookbooks.value.items.length && !recent.value.items.length && !favorites.value.items.length,
)
</script>

<template>
  <div>
    <header class="mb-6 flex items-center gap-3 pt-2 lg:hidden">
      <BrandMiseMark :size="36" decorative />
      <BrandMiseWordmark size="md" />
    </header>
    <ClientOnly>
      <AppPageHeader :title="greeting" :subtitle="t('app.tagline')" />
      <template #fallback>
        <AppPageHeader :title="t('home.greetingDay')" :subtitle="t('app.tagline')" />
      </template>
    </ClientOnly>
    <AppInstallHint />

    <NuxtLink
      v-if="review.items.length"
      to="/recipes?filter=review"
      class="mb-8 flex items-center gap-3 rounded-lg border border-default bg-muted p-4 hover:bg-hover"
    >
      <UIcon name="i-lucide-sparkles" class="size-5 shrink-0 text-secondary-text" />
      <span class="flex-1 text-sm text-toned">
        {{ t('home.toReview', { n: review.items.length }, review.items.length) }}
      </span>
      <span class="text-sm font-medium text-primary">{{ t('home.reviewNow') }}</span>
    </NuxtLink>

    <AppEmptyState
      v-if="empty"
      icon="i-lucide-chef-hat"
      :title="t('home.emptyTitle')"
      :description="t('home.emptyDescription')"
    >
      <UButton to="/cookbooks" icon="i-lucide-library-big" size="lg">{{
        t('nav.cookbooks')
      }}</UButton>
    </AppEmptyState>

    <section v-if="recent.items.length" aria-labelledby="recent-heading" class="mb-10">
      <h2 id="recent-heading" class="mb-2 font-serif text-xl font-semibold text-highlighted">
        {{ t('home.recentlyOpened') }}
      </h2>
      <ul class="divide-y divide-(--ui-border-muted)">
        <li v-for="r in recent.items" :key="r.id"><RecipeListItem :recipe="r" /></li>
      </ul>
    </section>

    <section v-if="shelf.length" aria-labelledby="cookbooks-heading" class="mb-10">
      <div class="mb-4 flex items-baseline justify-between">
        <h2 id="cookbooks-heading" class="font-serif text-xl font-semibold text-highlighted">
          {{ t('home.yourCookbooks') }}
        </h2>
        <NuxtLink to="/cookbooks" class="text-sm font-medium text-primary">{{
          t('home.showAll')
        }}</NuxtLink>
      </div>
      <CookbookShelf :items="shelf" />
    </section>

    <section v-if="favorites.items.length" aria-labelledby="favorites-heading" class="mb-10">
      <div class="mb-2 flex items-baseline justify-between">
        <h2 id="favorites-heading" class="font-serif text-xl font-semibold text-highlighted">
          {{ t('home.favorites') }}
        </h2>
        <NuxtLink to="/recipes?filter=favorites" class="text-sm font-medium text-primary">{{
          t('home.showAll')
        }}</NuxtLink>
      </div>
      <ul class="divide-y divide-(--ui-border-muted)">
        <li v-for="r in favorites.items" :key="r.id"><RecipeListItem :recipe="r" /></li>
      </ul>
    </section>
  </div>
</template>
