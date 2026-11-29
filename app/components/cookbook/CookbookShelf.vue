<script setup lang="ts">
import type { CookbookShelfItem } from '~/utils/cookbook-palettes'

/**
 * Responsive library grid of cookbooks. Renders `items` as links, or arbitrary content via the
 * default slot (each slotted child becomes one grid cell). `loading` shows skeleton books.
 */
withDefaults(
  defineProps<{
    items?: CookbookShelfItem[]
    loading?: boolean
    skeletonCount?: number
    /** Accessible label for the list, e.g. the section heading. */
    label?: string
  }>(),
  { items: () => [], loading: false, skeletonCount: 6, label: undefined },
)

const { t } = useI18n()
</script>

<template>
  <!-- Columns follow the available width (container queries), not the viewport -->
  <div class="@container">
    <ul
      class="grid grid-cols-2 gap-x-5 gap-y-7 @lg:grid-cols-3 @lg:gap-x-6 @3xl:grid-cols-4 @4xl:grid-cols-5 @4xl:gap-y-9 @5xl:grid-cols-6"
      :aria-label="label"
      :aria-busy="loading || undefined"
    >
      <template v-if="loading">
        <li v-for="n in skeletonCount" :key="`skeleton-${n}`" aria-hidden="true">
          <CookbookCover title="" loading />
          <div class="mt-3 h-3.5 w-3/4 animate-pulse rounded-sm bg-accented" />
          <div class="mt-2 h-3 w-1/3 animate-pulse rounded-sm bg-accented" />
        </li>
      </template>

      <slot v-else-if="$slots.default" />

      <template v-else>
        <li v-for="item in items" :key="item.id">
          <NuxtLink
            :to="item.to"
            class="group block rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-focus"
          >
            <CookbookCover
              :title="item.title"
              :subtitle="item.subtitle"
              :cover-url="item.coverUrl"
              :palette="item.palette ?? paletteFor(item.id)"
              :recipe-count="item.recipeCount"
              :shared="item.shared"
              decorative
            />
            <div class="mt-3 min-w-0 px-0.5">
              <p
                class="line-clamp-2 text-[0.95rem] leading-snug font-medium text-highlighted group-hover:text-primary"
              >
                {{ item.title }}
              </p>
              <p class="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[0.8rem] text-muted">
                <span v-if="typeof item.recipeCount === 'number'" class="tabular-nums">
                  {{ t('cookbook.recipeCount', item.recipeCount) }}
                </span>
                <span
                  v-if="typeof item.recipeCount === 'number' && item.shared"
                  aria-hidden="true"
                  class="text-dimmed"
                  >·</span
                >
                <span v-if="item.shared" class="inline-flex items-center gap-1">
                  <UIcon name="i-lucide-users" class="size-3.5" aria-hidden="true" />
                  {{ t('cookbook.shared') }}
                </span>
              </p>
            </div>
          </NuxtLink>
        </li>
      </template>
    </ul>
  </div>
</template>
