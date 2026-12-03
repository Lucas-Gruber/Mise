<script setup lang="ts">
import { formatDuration } from '#shared/recipe'
import type { RecipeSummary } from '~/composables/useRecipes'

const props = defineProps<{ recipe: RecipeSummary }>()
const { t, locale } = useI18n()

const meta = computed(() => {
  const parts: string[] = []
  if (props.recipe.totalTimeMinutes) {
    parts.push(formatDuration(props.recipe.totalTimeMinutes, locale.value as 'de' | 'en'))
  }
  if (props.recipe.yieldAmount) {
    const unit = props.recipe.yieldUnit === 'pieces' ? 'pieces' : 'servings'
    parts.push(
      `${props.recipe.yieldAmount.toLocaleString()} ${t(`recipe.yieldUnits.${unit}`, props.recipe.yieldAmount)}`,
    )
  }
  return parts.join(' · ')
})
const imageFailed = ref(false)
watch(
  () => props.recipe.coverMediaId,
  () => (imageFailed.value = false),
)
const initial = computed(() => props.recipe.title.trim().slice(0, 1).toUpperCase())
</script>

<template>
  <NuxtLink
    :to="`/recipes/${recipe.id}`"
    class="group flex items-center gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-hover focus-visible:outline-2 focus-visible:outline-focus"
  >
    <span class="relative size-16 shrink-0 overflow-hidden rounded-md bg-primary-subtle">
      <img
        v-if="recipe.coverMediaId && !imageFailed"
        :src="mediaUrl(recipe.coverMediaId, 'w320') ?? undefined"
        :srcset="mediaSrcset(recipe.coverMediaId)"
        sizes="4rem"
        alt=""
        loading="lazy"
        decoding="async"
        class="size-full object-cover"
        @error="imageFailed = true"
      />
      <span
        v-else
        aria-hidden="true"
        class="flex size-full items-center justify-center font-serif text-2xl font-semibold text-primary"
      >
        {{ initial }}
      </span>
    </span>
    <span class="min-w-0 flex-1">
      <span class="flex items-center gap-2">
        <span class="truncate font-serif text-lg leading-snug font-semibold text-highlighted">
          {{ recipe.title }}
        </span>
        <UIcon
          v-if="recipe.favorite"
          name="i-lucide-heart"
          class="size-4 shrink-0 text-secondary"
          :aria-label="t('recipes.favorite')"
        />
      </span>
      <span class="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-toned">
        <span v-if="meta">{{ meta }}</span>
        <UBadge v-if="recipe.status === 'draft'" color="neutral" variant="subtle" size="sm">{{
          t('recipe.draft')
        }}</UBadge>
        <UBadge
          v-if="recipe.needsReview"
          color="secondary"
          variant="subtle"
          size="sm"
          class="text-secondary-text"
          >{{ t('recipes.toReview') }}</UBadge
        >
      </span>
    </span>
    <UIcon name="i-lucide-chevron-right" class="size-5 shrink-0 text-dimmed" />
  </NuxtLink>
</template>
