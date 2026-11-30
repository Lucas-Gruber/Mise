<script setup lang="ts">
/**
 * Friendly text input for a number, a number range or a duration (minutes / seconds):
 * "1,5", "160–180", "1 Std. 30 Min.", "20–25". The value is parsed while typing and reformatted
 * on blur; unparsable text keeps the last valid value and shows a hint.
 */
defineOptions({ inheritAttrs: false })

const min = defineModel<number | null>('min', { default: null })
const max = defineModel<number | null>('max', { default: null })
const props = withDefaults(
  defineProps<{
    kind?: 'number' | 'minutes' | 'seconds'
    range?: boolean
    placeholder?: string
    suffix?: string
    hint?: string
    variant?: 'outline' | 'none' | 'soft'
  }>(),
  {
    kind: 'number',
    range: false,
    placeholder: undefined,
    suffix: undefined,
    hint: undefined,
    variant: 'outline',
  },
)

const { t, locale: i18nLocale } = useI18n()
const locale = computed<EditorLocale>(() => (i18nLocale.value === 'en' ? 'en' : 'de'))
const hintId = useId()

function format(): string {
  if (props.kind === 'number') {
    return props.range
      ? editorFormatNumberRange(min.value, max.value, locale.value)
      : editorFormatNumber(min.value, locale.value)
  }
  return editorFormatDuration(min.value, max.value, props.kind, locale.value)
}

function parse(value: string) {
  const result =
    props.kind === 'number'
      ? editorParseNumberRange(value, locale.value)
      : editorParseDuration(value, props.kind)
  if (result && !props.range && result.max !== undefined) return undefined
  return result
}

const text = ref(format())
const invalid = ref(false)

function onInput(value: string | number) {
  text.value = String(value)
  const result = parse(text.value)
  if (result === undefined) {
    invalid.value = true
    return
  }
  invalid.value = false
  min.value = result?.min ?? null
  max.value = result?.max ?? null
}

function onBlur() {
  if (!invalid.value) text.value = format()
}

// External changes (restore, reload) replace the text.
watch([min, max], () => {
  const current = parse(text.value)
  const same =
    current === null
      ? min.value === null && max.value === null
      : current !== undefined && current.min === min.value && (current.max ?? null) === max.value
  if (!same) {
    text.value = format()
    invalid.value = false
  }
})

const examples = computed(() =>
  props.kind === 'number'
    ? props.range
      ? t('editor.input.examplesRange')
      : t('editor.input.examplesNumber')
    : props.kind === 'minutes'
      ? t('editor.input.examplesMinutes')
      : t('editor.input.examplesSeconds'),
)
</script>

<template>
  <div class="w-full">
    <UInput
      v-bind="$attrs"
      :model-value="text"
      :placeholder="placeholder"
      :inputmode="kind === 'number' && !range ? 'decimal' : 'text'"
      :variant="variant"
      :aria-invalid="invalid || undefined"
      :aria-describedby="invalid ? hintId : undefined"
      autocomplete="off"
      size="xl"
      class="w-full"
      @update:model-value="onInput"
      @blur="onBlur"
    >
      <template v-if="suffix" #trailing>
        <span class="text-sm text-muted">{{ suffix }}</span>
      </template>
    </UInput>
    <p v-if="invalid" :id="hintId" class="mt-1 text-sm text-error">
      {{ t('editor.input.invalid', { examples }) }}
    </p>
    <p v-else-if="hint" class="mt-1 text-sm text-muted">{{ hint }}</p>
  </div>
</template>
