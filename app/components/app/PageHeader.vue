<script setup lang="ts">
defineProps<{ title: string; subtitle?: string }>()
</script>

<template>
  <header class="mb-6 flex items-end justify-between gap-4 pt-2 lg:mb-8 lg:pt-0">
    <div class="min-w-0">
      <h1
        class="font-serif text-[2rem] leading-tight font-semibold tracking-tight text-highlighted"
      >
        {{ title }}
      </h1>
      <p v-if="subtitle" class="mt-1 text-toned">{{ subtitle }}</p>
    </div>
    <div v-if="$slots.actions" class="flex shrink-0 items-center gap-2">
      <slot name="actions" />
    </div>
  </header>
</template>
