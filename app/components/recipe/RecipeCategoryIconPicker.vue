<script setup lang="ts">
/** Icon choice for own categories: a radio group of food icons (keyboard and screen reader ready). */
const icon = defineModel<string | null>({ default: null })
const { t } = useI18n()
const options = computed(() => [
  { key: null as string | null, label: t('categories.noIcon'), name: CATEGORY_FALLBACK_ICON },
  ...OWN_CATEGORY_ICON_KEYS.map((key) => ({
    key: key as string | null,
    label: t(`categories.icons.${key}`),
    name: categoryIconName(key),
  })),
])

function onKeydown(event: KeyboardEvent, index: number) {
  const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key]
  if (!delta) return
  event.preventDefault()
  const next = (index + delta + options.value.length) % options.value.length
  icon.value = options.value[next]!.key
  const group = (event.currentTarget as HTMLElement).parentElement
  ;(group?.children[next] as HTMLElement | undefined)?.focus()
}
</script>

<template>
  <div role="radiogroup" :aria-label="t('categories.iconLabel')" class="flex flex-wrap gap-1.5">
    <button
      v-for="(option, i) in options"
      :key="option.key ?? 'none'"
      type="button"
      role="radio"
      :aria-checked="icon === option.key"
      :aria-label="option.label"
      :title="option.label"
      :tabindex="icon === option.key ? 0 : -1"
      class="flex size-11 items-center justify-center rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      :class="
        icon === option.key
          ? 'border-primary bg-primary-subtle text-primary'
          : 'border-default text-toned hover:bg-elevated'
      "
      @click="icon = option.key"
      @keydown="onKeydown($event, i)"
    >
      <UIcon :name="option.name" class="size-5" />
    </button>
  </div>
</template>
