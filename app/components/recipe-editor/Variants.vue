<script setup lang="ts">
import {
  EQUIPMENT,
  EQUIPMENT_KEYS,
  VARIANT_KINDS,
  VARIANT_KIND_LABELS,
  type EquipmentKey,
  type VariantKind,
} from '#shared/constants'

/** Alternative preparations (manual, Thermomix, …) within one recipe. */
const { t } = useI18n()
const editor = useRecipeEditorContext()
const { draft, locale } = editor

const kindItems = computed<EditorSelectItem<VariantKind>[]>(() =>
  editorLabelOptions(VARIANT_KINDS, VARIANT_KIND_LABELS, locale.value),
)
const equipmentItems = computed<EditorSelectItem<EquipmentKey>[]>(() => [
  { value: null, label: t('editor.settings.none') },
  ...EQUIPMENT_KEYS.map((key) => ({ value: key, label: EQUIPMENT[key].labels[locale.value] })),
])

function setKind(variant: DraftVariant, kind: VariantKind | null) {
  variant.kind = kind ?? 'other'
  if (variant.equipmentKey && EQUIPMENT[variant.equipmentKey].variantKind !== variant.kind) {
    variant.equipmentKey = null
  }
}

async function add() {
  const first = draft.value.variants.length === 0
  const variant = newDraftVariant(first ? 'manual' : 'thermomix')
  if (first) variant.isBase = true
  draft.value.variants.push(variant)
  await nextTick()
  document.getElementById(`editor-${variant.id}-label`)?.focus()
}
</script>

<template>
  <RecipeEditorSection
    id="editor-variants"
    :title="t('editor.sections.variants')"
    :description="t('editor.variants.hint')"
  >
    <div class="space-y-3">
      <div
        v-for="(variant, vi) in draft.variants"
        :id="`editor-${variant.id}`"
        :key="variant.id"
        class="scroll-mt-24 space-y-3 rounded-xl bg-surface p-3 shadow-soft ring-1 ring-default"
      >
        <div class="flex items-start gap-2">
          <div class="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
            <UFormField :label="t('editor.variants.kind')">
              <RecipeEditorSelect
                :model-value="variant.kind"
                :items="kindItems"
                @update:model-value="(v) => setKind(variant, v)"
              />
            </UFormField>
            <UFormField :label="t('editor.variants.label')">
              <UInput
                :id="`editor-${variant.id}-label`"
                v-model="variant.label"
                :placeholder="VARIANT_KIND_LABELS[variant.kind][locale]"
                size="xl"
                class="w-full"
              />
            </UFormField>
            <UFormField :label="t('editor.variants.equipment')">
              <RecipeEditorSelect v-model="variant.equipmentKey" :items="equipmentItems" />
            </UFormField>
            <USwitch
              :model-value="variant.isBase"
              :label="t('editor.variants.isBase')"
              class="min-h-11 self-end"
              @update:model-value="(v: boolean) => setDraftBaseVariant(draft, variant.id, v)"
            />
          </div>
          <RecipeEditorRowMenu
            :label="t('editor.variants.menu', { n: vi + 1 })"
            :can-move-up="vi > 0"
            :can-move-down="vi < draft.variants.length - 1"
            @up="editorMove(draft.variants, vi, -1)"
            @down="editorMove(draft.variants, vi, 1)"
            @remove="removeDraftVariant(draft, variant.id)"
          />
        </div>
      </div>
      <p v-if="editor.errorFor('recipe', 'variants')" class="text-sm text-error">
        {{ editor.errorFor('recipe', 'variants') }}
      </p>
      <UButton
        variant="soft"
        color="neutral"
        icon="i-lucide-git-branch-plus"
        class="min-h-11"
        @click="add"
      >
        {{ t('editor.variants.add') }}
      </UButton>
    </div>
  </RecipeEditorSection>
</template>
