<script setup lang="ts">
const props = defineProps<{ label: string; base: number; min?: number; max?: number }>()
const value = defineModel<number>({ required: true })
const { t } = useI18n()

const step = computed(() => (props.base >= 2 && Number.isInteger(props.base) ? 1 : props.base / 2))
const dec = () =>
  (value.value = Math.max(props.min ?? step.value, +(value.value - step.value).toFixed(2)))
const inc = () => (value.value = Math.min(props.max ?? 999, +(value.value + step.value).toFixed(2)))
</script>

<template>
  <div
    class="inline-flex items-center gap-1 rounded-full border border-default bg-surface p-1"
    role="group"
    :aria-label="t('recipe.servingsControl')"
  >
    <UButton
      icon="i-lucide-minus"
      color="neutral"
      variant="ghost"
      class="size-9 justify-center rounded-full"
      :aria-label="t('recipe.fewer')"
      :disabled="value <= (min ?? step)"
      @click="dec"
    />
    <output
      class="min-w-24 px-1 text-center font-medium text-highlighted tabular-nums"
      aria-live="polite"
    >
      {{ value.toLocaleString() }} {{ label }}
    </output>
    <UButton
      icon="i-lucide-plus"
      color="neutral"
      variant="ghost"
      class="size-9 justify-center rounded-full"
      :aria-label="t('recipe.more')"
      @click="inc"
    />
  </div>
</template>
