<script setup lang="ts">
import { formatTimerClock, overtimeMs, progress, type CookingTimer } from '~/utils/timers'

/**
 * One kitchen timer with its controls. `size="lg"` inside a step, `size="sm"` in the tray.
 * State is shown by colour (timer tokens), an icon and text – never by colour alone.
 */
const props = withDefaults(
  defineProps<{ timer: CookingTimer; size?: 'sm' | 'lg'; showRecipe?: boolean }>(),
  { size: 'lg', showRecipe: false },
)
const { t } = useI18n()
const timers = useTimers()

const left = computed(() => timers.remaining(props.timer))
const clock = computed(() => formatTimerClock(left.value))
const over = computed(() => overtimeMs(props.timer, timers.now.value))
const ratio = computed(() => progress(props.timer, timers.now.value))

const tone = computed(
  () =>
    ({
      running: 'border-timer-running/50 [--timer-accent:var(--mise-timer-running)]',
      paused: 'border-timer-paused/60 [--timer-accent:var(--mise-timer-paused)]',
      done: 'border-timer-done bg-timer-done/10 [--timer-accent:var(--mise-timer-done)]',
    })[props.timer.status],
)
const statusIcon = computed(
  () =>
    ({
      running: 'i-lucide-timer',
      paused: 'i-lucide-pause',
      done: 'i-lucide-bell-ring',
    })[props.timer.status],
)
const statusText = computed(() => t(`cooking.timers.${props.timer.status}`))
const lg = computed(() => props.size === 'lg')
</script>

<template>
  <div
    class="relative overflow-hidden rounded-lg border-2 bg-surface"
    :class="[tone, lg ? 'p-4' : 'py-2 pr-2 pl-3']"
    :data-timer-status="timer.status"
  >
    <!-- elapsed share, purely decorative -->
    <div
      v-if="timer.status !== 'done'"
      aria-hidden="true"
      class="absolute inset-x-0 bottom-0 h-1 origin-left bg-(--timer-accent) opacity-60"
      :style="{ transform: `scaleX(${ratio})` }"
    />

    <!-- Large: label and clock on top, labelled buttons below -->
    <template v-if="lg">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <p class="flex items-center gap-1.5 text-sm font-medium text-(--timer-accent)">
            <UIcon
              :name="statusIcon"
              class="size-4 shrink-0"
              :class="timer.status === 'done' ? 'motion-safe:animate-bounce' : ''"
            />
            {{ statusText }}
            <span v-if="timer.status === 'done' && over >= 1000" class="font-normal">
              · {{ t('cooking.timers.overtime', { time: formatTimerClock(over) }) }}
            </span>
          </p>
          <p class="truncate text-lg font-semibold text-highlighted">{{ timer.label }}</p>
        </div>
        <span
          role="timer"
          :aria-label="`${timer.label}: ${clock}`"
          class="shrink-0 text-4xl leading-none font-semibold text-(--timer-accent) tabular-nums"
        >
          {{ clock }}
        </span>
      </div>
      <div class="mt-3 flex flex-wrap gap-2">
        <template v-if="timer.status === 'done'">
          <UButton
            color="error"
            icon="i-lucide-bell-off"
            class="min-h-12 justify-center text-base"
            @click="timers.cancel(timer.id)"
          >
            {{ t('cooking.timers.dismiss') }}
          </UButton>
          <UButton
            color="neutral"
            variant="outline"
            class="min-h-12 min-w-12 justify-center text-base"
            :aria-label="`${t('cooking.timers.addMinuteLabel')}: ${timer.label}`"
            @click="timers.addMinute(timer.id)"
          >
            {{ t('cooking.timers.addMinute') }}
          </UButton>
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-rotate-ccw"
            class="min-h-12 justify-center text-base"
            @click="timers.restart(timer.id)"
          >
            {{ t('cooking.timers.restart') }}
          </UButton>
        </template>
        <template v-else>
          <UButton
            v-if="timer.status === 'running'"
            color="neutral"
            variant="outline"
            icon="i-lucide-pause"
            class="min-h-12 justify-center text-base"
            @click="timers.pause(timer.id)"
          >
            {{ t('cooking.timers.pause') }}
          </UButton>
          <UButton
            v-else
            icon="i-lucide-play"
            class="min-h-12 justify-center text-base"
            @click="timers.resume(timer.id)"
          >
            {{ t('cooking.timers.resume') }}
          </UButton>
          <UButton
            color="neutral"
            variant="outline"
            class="min-h-12 min-w-12 justify-center text-base"
            :aria-label="`${t('cooking.timers.addMinuteLabel')}: ${timer.label}`"
            @click="timers.addMinute(timer.id)"
          >
            {{ t('cooking.timers.addMinute') }}
          </UButton>
          <UButton
            color="neutral"
            variant="ghost"
            icon="i-lucide-x"
            class="ml-auto min-h-12 min-w-12 justify-center"
            :aria-label="`${t('cooking.timers.cancel')}: ${timer.label}`"
            @click="timers.cancel(timer.id)"
          />
        </template>
      </div>
    </template>

    <!-- Compact (tray): one row -->
    <div v-else class="flex items-center gap-2">
      <div class="min-w-0 flex-1">
        <p class="flex items-center gap-1 text-xs font-medium text-(--timer-accent)">
          <UIcon
            :name="statusIcon"
            class="size-3.5 shrink-0"
            :class="timer.status === 'done' ? 'motion-safe:animate-bounce' : ''"
          />
          <span class="truncate">{{ statusText }}</span>
        </p>
        <p class="truncate text-sm font-semibold text-highlighted">{{ timer.label }}</p>
        <p v-if="showRecipe && timer.recipeTitle" class="truncate text-xs text-muted">
          {{ t('cooking.timers.otherRecipe', { title: timer.recipeTitle }) }}
        </p>
      </div>
      <span
        role="timer"
        :aria-label="`${timer.label}: ${clock}`"
        class="shrink-0 text-2xl leading-none font-semibold text-(--timer-accent) tabular-nums"
      >
        {{ clock }}
      </span>
      <UButton
        v-if="timer.status === 'done'"
        color="error"
        icon="i-lucide-bell-off"
        class="size-11 shrink-0 justify-center"
        :aria-label="`${t('cooking.timers.dismiss')}: ${timer.label}`"
        @click="timers.cancel(timer.id)"
      />
      <UButton
        v-else-if="timer.status === 'running'"
        color="neutral"
        variant="outline"
        icon="i-lucide-pause"
        class="size-11 shrink-0 justify-center"
        :aria-label="`${t('cooking.timers.pause')}: ${timer.label}`"
        @click="timers.pause(timer.id)"
      />
      <UButton
        v-else
        icon="i-lucide-play"
        class="size-11 shrink-0 justify-center"
        :aria-label="`${t('cooking.timers.resume')}: ${timer.label}`"
        @click="timers.resume(timer.id)"
      />
      <UButton
        color="neutral"
        variant="outline"
        class="h-11 shrink-0 justify-center px-2 text-xs"
        :aria-label="`${t('cooking.timers.addMinuteLabel')}: ${timer.label}`"
        @click="timers.addMinute(timer.id)"
      >
        {{ t('cooking.timers.addMinute') }}
      </UButton>
      <UButton
        v-if="timer.status !== 'done'"
        color="neutral"
        variant="ghost"
        icon="i-lucide-x"
        class="size-11 shrink-0 justify-center"
        :aria-label="`${t('cooking.timers.cancel')}: ${timer.label}`"
        @click="timers.cancel(timer.id)"
      />
    </div>
  </div>
</template>
