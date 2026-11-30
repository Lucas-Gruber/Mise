<script setup lang="ts">
/** Titled editor section; the card look comes from the slot content. */
defineProps<{ id: string; title: string; description?: string }>()
</script>

<template>
  <section :id="id" :aria-labelledby="`${id}-title`" class="scroll-mt-6">
    <div class="mb-2.5 flex min-h-11 items-end justify-between gap-3 px-1">
      <div class="min-w-0">
        <h2 :id="`${id}-title`" class="font-serif text-xl font-semibold text-highlighted">
          {{ title }}
        </h2>
        <p v-if="description" class="mt-0.5 text-sm text-muted">{{ description }}</p>
      </div>
      <div v-if="$slots.actions" class="flex shrink-0 items-center gap-1">
        <slot name="actions" />
      </div>
    </div>
    <slot />
  </section>
</template>
