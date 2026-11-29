<script setup lang="ts">
withDefaults(defineProps<{ size?: 'sm' | 'md' | 'lg' | 'xl' }>(), { size: 'md' })

const sizes = {
  sm: 'text-xl',
  md: 'text-2xl',
  lg: 'text-4xl',
  xl: 'text-6xl',
} as const
</script>

<template>
  <span
    class="inline-flex items-baseline font-serif font-semibold tracking-tight text-highlighted"
    :class="sizes[size]"
    aria-label="Mise"
    role="img"
  >
    <span aria-hidden="true">mise</span><span aria-hidden="true" class="text-secondary">.</span>
  </span>
</template>
