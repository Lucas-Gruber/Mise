<script setup lang="ts">
withDefaults(defineProps<{ size?: number; decorative?: boolean }>(), {
  size: 40,
  decorative: false,
})
</script>

<template>
  <!-- Mise app mark. Brand colours are intrinsic to the logo and identical in both themes. -->
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 512 512"
    xmlns="http://www.w3.org/2000/svg"
    :role="decorative ? undefined : 'img'"
    :aria-hidden="decorative ? 'true' : undefined"
    :aria-label="decorative ? undefined : 'Mise'"
  >
    <rect width="512" height="512" rx="112" class="fill-sage-600" />
    <g
      fill="none"
      class="stroke-linen-50"
      stroke-width="40"
      stroke-linecap="round"
      stroke-linejoin="round"
    >
      <path d="M118 352V236c0-34 24-58 56-58s56 24 56 58v116" />
      <path d="M230 236c0-34 24-58 56-58s56 24 56 58v116" />
    </g>
    <circle cx="404" cy="348" r="24" class="fill-terracotta-400" />
  </svg>
</template>
