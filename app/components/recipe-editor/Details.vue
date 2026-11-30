<script setup lang="ts">
import { DIFFICULTIES, DIFFICULTY_LABELS, type Difficulty } from '#shared/constants'
import { totalMinutes, formatDuration } from '#shared/recipe'

/** Status, yield, difficulty and times. */
const { t } = useI18n()
const editor = useRecipeEditorContext()
const { draft, locale, needsReview, markReviewed } = editor

const statusOptions = computed(() => [
  { value: 'draft' as const, label: t('editor.details.statusDraft') },
  { value: 'published' as const, label: t('editor.details.statusPublished') },
])
const status = computed({
  get: () => draft.value.status,
  set: (v: RecipeStatusValue | null) => (draft.value.status = v ?? 'draft'),
})
const difficultyOptions = computed(() => [
  { value: null, label: t('editor.details.difficultyNone') },
  ...DIFFICULTIES.map((d: Difficulty) => ({ value: d, label: DIFFICULTY_LABELS[d][locale.value] })),
])
const yieldUnitItems = computed<EditorSelectItem<YieldUnitValue>[]>(() =>
  (['servings', 'pieces', 'custom'] as const).map((unit) => ({
    value: unit,
    label: t(`editor.details.yieldUnits.${unit}`),
  })),
)
const yieldUnit = computed({
  get: () => draft.value.yield.unit,
  set: (v: YieldUnitValue | null) => (draft.value.yield.unit = v ?? 'servings'),
})

const derivedTotal = computed(() => {
  if (draft.value.times.total.min !== null) return null
  const parts = Object.fromEntries(
    EDITOR_TIME_KEYS.filter((k) => draft.value.times[k].min !== null).map((k) => [
      k,
      { min: draft.value.times[k].min!, max: draft.value.times[k].max ?? undefined },
    ]),
  )
  const total = totalMinutes(parts)
  return total ? formatDuration(total, locale.value) : null
})
const err = (field: string) => editor.errorFor('recipe', field)
</script>

<template>
  <RecipeEditorSection id="editor-details" :title="t('editor.sections.details')">
    <div class="space-y-5 rounded-xl bg-surface p-4 shadow-soft ring-1 ring-default">
      <RecipeEditorSegmented
        v-model="status"
        :label="t('editor.fields.status')"
        :options="statusOptions"
        name="editor-status"
      />
      <USwitch
        v-if="needsReview"
        v-model="markReviewed"
        :label="t('editor.details.markReviewed')"
        :description="t('editor.details.markReviewedHelp')"
        class="min-h-11"
      />

      <fieldset id="editor-field-yield" class="space-y-3">
        <legend class="mb-2 text-sm font-medium text-highlighted">
          {{ t('editor.fields.yield') }}
        </legend>
        <div class="grid grid-cols-2 gap-3">
          <UFormField :label="t('editor.details.yieldAmount')" :error="err('yield')">
            <RecipeEditorValueInput v-model:min="draft.yield.amount" />
          </UFormField>
          <UFormField :label="t('editor.details.yieldUnit')">
            <RecipeEditorSelect v-model="yieldUnit" :items="yieldUnitItems" />
          </UFormField>
          <UFormField :label="t('editor.details.yieldLabel')" class="col-span-2">
            <UInput
              v-model="draft.yield.label"
              :placeholder="t('editor.details.yieldLabelPlaceholder')"
              size="xl"
              class="w-full"
            />
          </UFormField>
        </div>
        <USwitch
          v-model="draft.yield.scalable"
          :label="t('editor.details.scalable')"
          :description="t('editor.details.scalableHelp')"
          class="min-h-11"
        />
      </fieldset>

      <RecipeEditorSegmented
        v-model="draft.difficulty"
        :label="t('editor.fields.difficulty')"
        :options="difficultyOptions"
        name="editor-difficulty"
      />

      <fieldset id="editor-field-times">
        <legend class="mb-1 text-sm font-medium text-highlighted">
          {{ t('editor.fields.times') }}
        </legend>
        <p class="mb-3 text-sm text-muted">{{ t('editor.details.timesHelp') }}</p>
        <div class="grid grid-cols-2 gap-3">
          <UFormField
            v-for="key in EDITOR_TIME_KEYS"
            :key="key"
            :label="t(`editor.details.times.${key}`)"
            :error="err(`times.${key}`)"
          >
            <RecipeEditorValueInput
              v-model:min="draft.times[key].min"
              v-model:max="draft.times[key].max"
              kind="minutes"
              range
              :placeholder="
                key === 'total' && derivedTotal ? derivedTotal : t('editor.details.timePlaceholder')
              "
            />
          </UFormField>
        </div>
      </fieldset>
    </div>
  </RecipeEditorSection>
</template>
