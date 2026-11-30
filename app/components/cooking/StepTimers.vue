<script setup lang="ts">
import { formatSeconds } from '#shared/recipe'
import type { ViewStep } from '~/utils/recipe-view'
import { stepTimerSpecs, type StepTimerSpec } from '~/utils/timers'

/**
 * Startable timers of one step: every `settings.timers` entry, or – when the step has none – its
 * duration. A started timer is shown in place with its controls (the tray hides it meanwhile).
 */
const props = defineProps<{ step: ViewStep; recipeId: string; recipeTitle: string }>()
const { t, locale } = useI18n()
const timers = useTimers()
const loc = computed(() => locale.value as 'de' | 'en')

const specs = computed(() =>
  stepTimerSpecs(
    props.step.settings,
    props.step.title ?? t('cooking.stepN', { n: props.step.number }),
  ),
)

const items = computed(() =>
  specs.value.map((spec) => ({
    spec,
    timer: timers.findForStep(props.recipeId, props.step.id, spec.sourceId),
    duration: formatSeconds(spec.seconds, { style: 'text', locale: loc.value }),
    max:
      spec.maxSeconds && spec.maxSeconds !== spec.seconds
        ? formatSeconds(spec.maxSeconds, { style: 'text', locale: loc.value })
        : null,
  })),
)

function start(spec: StepTimerSpec) {
  timers.start({
    label: spec.label,
    seconds: spec.seconds,
    recipeId: props.recipeId,
    recipeTitle: props.recipeTitle,
    stepId: props.step.id,
    sourceId: spec.sourceId,
  })
}
</script>

<template>
  <div v-if="items.length" class="space-y-3">
    <template v-for="item in items" :key="item.spec.sourceId">
      <CookingTimerCard v-if="item.timer" :timer="item.timer" size="lg" />
      <button
        v-else
        type="button"
        class="flex min-h-16 w-full items-center gap-4 rounded-lg border-2 border-dashed border-accented bg-surface px-4 py-3 text-left transition-colors hover:border-primary hover:bg-primary-subtle"
        :aria-label="
          t('cooking.timers.startLabel', { label: item.spec.label, duration: item.duration })
        "
        @click="start(item.spec)"
      >
        <span
          class="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary"
          aria-hidden="true"
        >
          <UIcon name="i-lucide-timer" class="size-6" />
        </span>
        <span class="min-w-0 flex-1">
          <span class="block text-sm font-medium text-toned">{{ t('cooking.timers.start') }}</span>
          <span class="block truncate text-lg font-semibold text-highlighted">
            {{ item.spec.label }}
          </span>
        </span>
        <span class="shrink-0 text-right tabular-nums">
          <span class="block text-lg font-semibold text-highlighted">{{ item.duration }}</span>
          <span v-if="item.max" class="block text-sm text-muted">
            {{ t('cooking.timers.range', { max: item.max }) }}
          </span>
        </span>
      </button>
    </template>
  </div>
</template>
