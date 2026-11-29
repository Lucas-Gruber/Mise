<script setup lang="ts">
defineProps<{ icon: string; title: string; description?: string }>()
</script>

<template>
  <div
    class="flex flex-col items-center rounded-lg border border-dashed border-default px-6 py-12 text-center"
  >
    <div class="mb-4 flex size-12 items-center justify-center rounded-full bg-primary-subtle">
      <UIcon :name="icon" class="size-6 text-primary" />
    </div>
    <p class="font-medium text-highlighted">{{ title }}</p>
    <p v-if="description" class="mt-1 max-w-sm text-toned">{{ description }}</p>
    <div v-if="$slots.default" class="mt-5">
      <slot />
    </div>
  </div>
</template>
