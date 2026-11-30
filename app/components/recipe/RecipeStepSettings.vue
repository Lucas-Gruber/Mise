<script setup lang="ts">
import type { StepSettings } from '#shared/schemas/step-settings'
import { formatStepSettings } from '~/utils/step-settings-format'

const props = defineProps<{ settings?: StepSettings }>()
const { locale } = useI18n()
const chips = computed(() => formatStepSettings(props.settings, locale.value as 'de' | 'en'))
</script>

<template>
  <ul v-if="chips.length" class="flex flex-wrap gap-2">
    <li
      v-for="chip in chips"
      :key="chip.key"
      class="inline-flex items-center gap-1.5 rounded-md bg-muted px-2.5 py-1.5 text-sm text-toned"
    >
      <UIcon :name="chip.icon" class="size-4 shrink-0 text-primary" />
      <span>{{ chip.label }}</span>
      <span v-if="chip.value" class="font-semibold text-highlighted tabular-nums">
        · {{ chip.value }}
      </span>
    </li>
  </ul>
</template>
