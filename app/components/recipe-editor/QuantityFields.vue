<script setup lang="ts">
import type { QuantityKind, ScalingMode } from '#shared/schemas/quantity'
import type { UnitCode } from '#shared/units'

/** Fine editing of a structured quantity: kind, amount or range, unit and scaling. */
const quantity = defineModel<DraftQuantity>({ required: true })
const props = defineProps<{ idPrefix: string; error?: (field: string) => string | undefined }>()
const emit = defineEmits<{ change: [] }>()

const { t } = useI18n()
const editor = useRecipeEditorContext()

/** Any manual edit makes the original wording stale. */
function touched() {
  delete quantity.value.text
  emit('change')
}

const kindItems = computed<EditorSelectItem<QuantityKind>[]>(() =>
  (['exact', 'range', 'to_taste', 'as_needed', 'unspecified'] as const).map((kind) => ({
    value: kind,
    label: t(`editor.quantity.kinds.${kind}`),
  })),
)
const unitItems = computed(() =>
  editorUnitOptions(
    editor.locale.value,
    (dimension) => t(`editor.quantity.unitGroups.${dimension}`),
    t('editor.quantity.noUnit'),
  ),
)
const scalingItems = computed<EditorSelectItem<ScalingMode>[]>(() => [
  { value: null, label: t('editor.quantity.scalingAuto') },
  ...(['linear', 'discrete', 'fixed'] as const).map((mode) => ({
    value: mode,
    label: t(`editor.quantity.scaling.${mode}`),
  })),
])

const kind = computed({
  get: () => quantity.value.kind,
  set: (value: QuantityKind | null) => {
    const q = quantity.value
    const next = value ?? 'unspecified'
    if (next === 'range' && q.kind === 'exact') {
      q.min = q.value
      q.max = q.value
    } else if (next === 'exact' && q.kind === 'range') {
      q.value = q.max ?? q.min
    }
    q.kind = next
    touched()
  },
})
const value = computed({
  get: () => quantity.value.value,
  set: (v: number | null) => {
    quantity.value.value = v
    touched()
  },
})
const min = computed({
  get: () => quantity.value.min,
  set: (v: number | null) => {
    quantity.value.min = v
    touched()
  },
})
const max = computed({
  get: () => quantity.value.max,
  set: (v: number | null) => {
    quantity.value.max = v
    touched()
  },
})
const unit = computed({
  get: () => quantity.value.unit,
  set: (v: UnitCode | null) => {
    quantity.value.unit = v
    if (v) quantity.value.unitText = ''
    quantity.value.scaling = null
    touched()
  },
})
const unitText = computed({
  get: () => quantity.value.unitText,
  set: (v: string) => {
    quantity.value.unitText = v
    touched()
  },
})
const scaling = computed({
  get: () => quantity.value.scaling,
  set: (v: ScalingMode | null) => {
    quantity.value.scaling = v
    touched()
  },
})
const hasAmount = computed(() => quantity.value.kind === 'exact' || quantity.value.kind === 'range')
const err = (field: string) => props.error?.(field)
</script>

<template>
  <div class="grid grid-cols-2 gap-3">
    <UFormField :label="t('editor.quantity.kind')" class="col-span-2 sm:col-span-1">
      <RecipeEditorSelect v-model="kind" :items="kindItems" />
    </UFormField>
    <UFormField
      v-if="quantity.kind === 'exact'"
      :label="t('editor.quantity.amount')"
      :error="err('quantity.value')"
      class="col-span-2 sm:col-span-1"
    >
      <RecipeEditorValueInput :id="`${idPrefix}-value`" v-model:min="value" />
    </UFormField>
    <UFormField
      v-else-if="quantity.kind === 'range'"
      :label="t('editor.quantity.range')"
      :error="err('quantity.min') ?? err('quantity.max')"
      class="col-span-2 sm:col-span-1"
    >
      <RecipeEditorValueInput
        :id="`${idPrefix}-range`"
        v-model:min="min"
        v-model:max="max"
        range
        :placeholder="t('editor.quantity.rangePlaceholder')"
      />
    </UFormField>
    <template v-if="hasAmount">
      <UFormField :label="t('editor.quantity.unit')" class="col-span-2 sm:col-span-1">
        <RecipeEditorSelect v-model="unit" :items="unitItems" />
      </UFormField>
      <UFormField
        v-if="!quantity.unit"
        :label="t('editor.quantity.unitText')"
        class="col-span-2 sm:col-span-1"
      >
        <UInput
          v-model="unitText"
          :placeholder="t('editor.quantity.unitTextPlaceholder')"
          size="xl"
          class="w-full"
        />
      </UFormField>
      <UFormField :label="t('editor.quantity.scalingLabel')" class="col-span-2 sm:col-span-1">
        <RecipeEditorSelect v-model="scaling" :items="scalingItems" />
      </UFormField>
    </template>
  </div>
</template>
