<script setup lang="ts">
import type { ViewSection, ViewStep } from '~/utils/recipe-view'
import type { MediaImageRef } from '~/utils/media'

defineProps<{ sections: ViewSection[] }>()
const done = defineModel<string[]>('done', { default: () => [] })
const { t } = useI18n()

function stepImages(step: ViewStep): MediaImageRef[] {
  return step.images.flatMap((i) =>
    i.mediaId ? [{ mediaId: i.mediaId, alt: i.alt, caption: i.caption }] : [],
  )
}

function toggle(id: string) {
  done.value = done.value.includes(id) ? done.value.filter((x) => x !== id) : [...done.value, id]
}
</script>

<template>
  <div class="space-y-8">
    <section v-for="section in sections" :key="section.id">
      <header v-if="section.title" class="mb-4">
        <h3 class="font-serif text-xl font-semibold text-highlighted">{{ section.title }}</h3>
        <AppMarkdown
          v-if="section.description"
          :source="section.description"
          class="mt-1 text-toned"
        />
      </header>
      <div v-if="section.alerts.length" class="mb-4 space-y-3">
        <RecipeAlert
          v-for="(a, i) in section.alerts"
          :key="a.id ?? i"
          :kind="a.kind"
          :title="a.title"
          :body="a.body"
        />
      </div>

      <ol class="space-y-6">
        <li v-for="step in section.steps" :key="step.id" class="flex gap-4">
          <button
            type="button"
            class="flex size-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold tabular-nums transition-colors"
            :class="
              done.includes(step.id)
                ? 'border-primary bg-primary text-on-primary'
                : 'border-accented text-highlighted hover:bg-hover'
            "
            :aria-pressed="done.includes(step.id)"
            :aria-label="t('recipe.markStepDone', { n: step.number })"
            @click="toggle(step.id)"
          >
            <UIcon v-if="done.includes(step.id)" name="i-lucide-check" class="size-4" />
            <span v-else>{{ step.number }}</span>
          </button>

          <div
            class="min-w-0 flex-1 space-y-3 pt-1"
            :class="done.includes(step.id) ? 'opacity-60' : ''"
          >
            <p v-if="step.title" class="font-semibold text-highlighted">{{ step.title }}</p>

            <ul
              v-if="step.ingredients.length"
              class="flex flex-wrap gap-x-3 gap-y-1 text-sm"
              :aria-label="t('recipe.stepIngredients')"
            >
              <li v-for="ref in step.ingredients" :key="ref.ingredientId" class="text-toned">
                <RecipeAmount :amount="ref.amount" /> {{ ref.name }}
                <span v-if="ref.note" class="text-muted">({{ ref.note }})</span>
              </li>
            </ul>

            <AppMarkdown :source="step.body" class="leading-relaxed text-default" />
            <RecipeStepSettings :settings="step.settings" />

            <MediaImageGallery
              v-if="step.images.some((i) => i.mediaId)"
              variant="inline"
              :images="stepImages(step)"
              :title="step.title || t('media.stepTitle', { n: step.number })"
            />

            <div v-if="step.alerts?.length" class="space-y-3">
              <RecipeAlert
                v-for="(a, i) in step.alerts"
                :key="a.id ?? i"
                :kind="a.kind"
                :title="a.title"
                :body="a.body"
              />
            </div>
          </div>
        </li>
      </ol>
    </section>
  </div>
</template>
