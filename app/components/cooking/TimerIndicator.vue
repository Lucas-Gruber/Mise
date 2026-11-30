<script setup lang="ts">
import { formatTimerClock } from '~/utils/timers'

/**
 * Small floating pill outside cooking mode: keeps the timer engine (and its alarm) alive on every
 * page and leads back to the cooking mode of the recipe the most urgent timer belongs to.
 */
const { t } = useI18n()
const timers = useTimers()

const first = computed(() => timers.timers.value[0] ?? null)
const ringing = computed(() => timers.ringingCount.value > 0)
const to = computed(() =>
  first.value?.recipeId ? `/recipes/${first.value.recipeId}/cook?resume=1` : undefined,
)
</script>

<template>
  <div>
    <p class="sr-only" aria-live="assertive" aria-atomic="true">{{ timers.announcement.value }}</p>
    <NuxtLink
      v-if="first"
      :to="to"
      class="fixed right-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-30 flex min-h-12 items-center gap-2 rounded-full border-2 bg-elevated py-1.5 pr-4 pl-2 shadow-raised lg:right-6 lg:bottom-6"
      :class="ringing ? 'border-timer-done' : 'border-default'"
      :aria-label="`${t('cooking.timers.indicatorLabel')}: ${t('cooking.timers.indicator', { n: timers.timers.value.length }, timers.timers.value.length)}`"
    >
      <span
        class="flex size-8 items-center justify-center rounded-full"
        :class="ringing ? 'bg-timer-done text-on-primary' : 'bg-primary-subtle text-timer-running'"
        aria-hidden="true"
      >
        <UIcon
          :name="ringing ? 'i-lucide-bell-ring' : 'i-lucide-timer'"
          class="size-5"
          :class="ringing ? 'motion-safe:animate-bounce' : ''"
        />
      </span>
      <span class="text-sm leading-tight">
        <span
          class="block font-semibold tabular-nums"
          :class="ringing ? 'text-timer-done' : 'text-highlighted'"
        >
          {{ ringing ? t('cooking.timers.ringing') : formatTimerClock(timers.remaining(first)) }}
        </span>
        <span class="block max-w-[11rem] truncate text-xs text-muted">
          {{ first.label }}
          <template v-if="timers.timers.value.length > 1">
            ·
            {{
              t(
                'cooking.timers.indicator',
                { n: timers.timers.value.length },
                timers.timers.value.length,
              )
            }}
          </template>
        </span>
      </span>
    </NuxtLink>
  </div>
</template>
