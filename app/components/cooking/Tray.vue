<script setup lang="ts">
/**
 * Compact row of all timers that are not shown in the current step. Always present in cooking
 * mode while any timer exists, so parallel timers stay in reach on every step.
 */
const props = defineProps<{ hiddenIds?: string[]; recipeId?: string }>()
const { t } = useI18n()
const timers = useTimers()

const visible = computed(() =>
  timers.timers.value.filter((x) => !(props.hiddenIds ?? []).includes(x.id)),
)
</script>

<template>
  <section v-if="visible.length" :aria-label="t('cooking.timers.trayLabel')">
    <ul
      class="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:px-0"
    >
      <li
        v-for="timer in visible"
        :key="timer.id"
        class="shrink-0 snap-start"
        :class="visible.length === 1 ? 'w-full max-w-md' : 'w-[21rem] max-w-[85vw]'"
      >
        <CookingTimerCard
          :timer="timer"
          size="sm"
          :show-recipe="!!timer.recipeId && timer.recipeId !== recipeId"
        />
      </li>
    </ul>
  </section>
</template>
