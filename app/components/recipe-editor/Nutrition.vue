<script setup lang="ts">
import { NUTRITION_BASES } from '#shared/schemas/recipe'

/** Nutrition facts (Nährwerte) per serving, piece, 100 g or in total. */
const { t } = useI18n()
const editor = useRecipeEditorContext()
const { draft } = editor

const basisItems = computed<EditorSelectItem<NutritionBasisValue>[]>(() =>
  NUTRITION_BASES.map((basis) => ({ value: basis, label: t(`recipe.nutritionBasis.${basis}`) })),
)
const basis = computed({
  get: () => draft.value.nutrition.basis,
  set: (v: NutritionBasisValue | null) => (draft.value.nutrition.basis = v ?? 'per_serving'),
})

/** Provenance of imported values ("estimated" = computed, not stated by the source). */
const estimated = computed(() => {
  const provenance = draft.value.extra.provenance as
    Record<string, { status?: string } | undefined> | null | undefined
  return provenance?.nutrition?.status === 'estimated'
})
const err = (field: string) => editor.errorFor('recipe', field)
</script>

<template>
  <RecipeEditorSection
    id="editor-nutrition"
    :title="t('editor.sections.nutrition')"
    :description="t('editor.nutrition.hint')"
  >
    <div
      id="editor-field-nutrition"
      class="space-y-4 rounded-xl bg-surface p-4 shadow-soft ring-1 ring-default"
    >
      <p v-if="estimated" class="flex items-center gap-2 text-sm text-toned">
        <UIcon name="i-lucide-sparkles" class="size-4 shrink-0 text-secondary-text" />
        {{ t('editor.nutrition.estimated') }}
      </p>
      <UFormField :label="t('editor.nutrition.basis')" :error="err('nutrition.basis')">
        <RecipeEditorSelect v-model="basis" :items="basisItems" />
      </UFormField>
      <div class="grid grid-cols-2 gap-3">
        <UFormField
          v-for="key in EDITOR_NUTRIENT_KEYS"
          :key="key"
          :label="t(`recipe.nutrients.${key}`)"
          :error="err(`nutrition.${key}`)"
        >
          <RecipeEditorValueInput
            v-model:min="draft.nutrition.values[key]"
            :suffix="t(`recipe.nutrientUnits.${key}`)"
          />
        </UFormField>
      </div>
    </div>
  </RecipeEditorSection>
</template>
