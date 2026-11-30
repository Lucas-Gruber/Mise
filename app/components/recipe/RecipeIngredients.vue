<script setup lang="ts">
import type { ViewIngredient } from '~/utils/recipe-view'

defineProps<{
  groups: { id: string; title?: string; note?: string; ingredients: ViewIngredient[] }[]
}>()
const checked = defineModel<string[]>('checked', { default: () => [] })
const { t } = useI18n()

function toggle(id: string) {
  checked.value = checked.value.includes(id)
    ? checked.value.filter((x) => x !== id)
    : [...checked.value, id]
}
</script>

<template>
  <div class="space-y-6">
    <section
      v-for="group in groups"
      :key="group.id"
      :aria-label="group.title ?? t('recipe.ingredients')"
    >
      <h3 v-if="group.title" class="mb-2 text-sm font-semibold tracking-wide text-muted uppercase">
        {{ group.title }}
      </h3>
      <p v-if="group.note" class="mb-2 text-sm text-toned">{{ group.note }}</p>
      <ul class="divide-y divide-(--ui-border-muted)">
        <li v-for="ing in group.ingredients" :key="ing.id">
          <label
            class="flex min-h-11 cursor-pointer items-baseline gap-3 py-2.5 has-focus-visible:outline-2 has-focus-visible:outline-focus"
          >
            <input
              type="checkbox"
              class="peer sr-only"
              :checked="checked.includes(ing.id)"
              @change="toggle(ing.id)"
            />
            <span
              aria-hidden="true"
              class="relative top-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border border-accented transition-colors peer-checked:border-primary peer-checked:bg-primary"
            >
              <UIcon
                v-if="checked.includes(ing.id)"
                name="i-lucide-check"
                class="size-3.5 text-on-primary"
              />
            </span>
            <span
              class="min-w-0 flex-1 leading-snug"
              :class="checked.includes(ing.id) ? 'text-muted line-through decoration-1' : ''"
            >
              <RecipeAmount :amount="ing.amount" />
              {{ ing.name
              }}<span v-if="ing.preparation" class="text-toned">, {{ ing.preparation }}</span>
              <span v-if="ing.optional" class="text-sm text-muted">
                ({{ t('recipe.optional') }})</span
              >
              <span v-if="ing.note" class="block text-sm text-toned">{{ ing.note }}</span>
              <span v-for="alt in ing.alternatives" :key="alt.id" class="block text-sm text-toned">
                {{ t('recipe.or') }} <RecipeAmount :amount="alt.amount" /> {{ alt.name }}
              </span>
            </span>
          </label>
        </li>
      </ul>
    </section>
  </div>
</template>
