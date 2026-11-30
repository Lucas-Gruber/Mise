<script setup lang="ts">
import type { StepSettings } from '#shared/schemas/step-settings'
import { formatStepSettings } from '~/utils/step-settings-format'

/** Step settings (oven, temperature, appliance, duration) in large, glanceable chips. */
const props = defineProps<{ settings?: StepSettings }>()
const { locale } = useI18n()
const chips = computed(() => formatStepSettings(props.settings, locale.value as 'de' | 'en'))
</script>

<template>
  <ul v-if="chips.length" class="flex flex-wrap gap-2">
    <li
      v-for="chip in chips"
      :key="chip.key"
      class="flex min-h-11 items-start gap-2 rounded-lg bg-muted px-3.5 py-2.5 text-base leading-snug text-toned"
    >
      <UIcon :name="chip.icon" class="mt-0.5 size-5 shrink-0 text-primary" />
      <span>
        <span
          v-if="chip.value"
          class="font-semibold whitespace-nowrap text-highlighted tabular-nums"
        >
          {{ chip.value }}
        </span>
        <span v-if="chip.value" aria-hidden="true"> · </span>
        {{ chip.label }}
      </span>
    </li>
  </ul>
</template>
