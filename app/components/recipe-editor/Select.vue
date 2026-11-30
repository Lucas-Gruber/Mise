<script setup lang="ts" generic="V extends string">
/**
 * USelect with support for a "no value" option (`value: null`), which reka-ui cannot represent
 * directly. Works inside UFormField (label + aria wiring) and passes attributes through.
 */
defineOptions({ inheritAttrs: false })
const model = defineModel<V | null>({ default: null })
const props = defineProps<{ items: EditorSelectItem<V>[]; placeholder?: string }>()

const attrs = useAttrs()
const passAttrs = computed(() => {
  const { class: _class, ...rest } = attrs
  return rest
})

const NONE = '__none__'
const mapped = computed(() =>
  props.items.map((item) =>
    'type' in item ? item : { ...item, value: item.value === null ? NONE : item.value },
  ),
)
const hasNone = computed(() => props.items.some((i) => !('type' in i) && i.value === null))
const inner = computed({
  get: () => (model.value === null ? (hasNone.value ? NONE : undefined) : model.value),
  set: (value: string | undefined) => {
    model.value = value === undefined || value === NONE ? null : (value as V)
  },
})
</script>

<template>
  <USelect
    v-bind="passAttrs"
    :model-value="inner as never"
    :items="mapped as never"
    :placeholder="placeholder"
    size="xl"
    :class="['w-full', $attrs.class]"
    @update:model-value="(v: string | undefined) => (inner = v)"
  />
</template>
