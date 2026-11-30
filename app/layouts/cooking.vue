<script setup lang="ts">
const { t } = useI18n()
</script>

<!-- Full-screen cooking mode: no tab bar or sidebar, only the page itself. -->
<template>
  <div class="min-h-dvh bg-default">
    <a
      href="#main"
      class="sr-only focus:not-sr-only focus:fixed focus:top-[max(0.5rem,env(safe-area-inset-top))] focus:left-2 focus:z-50 focus:rounded-md focus:bg-elevated focus:px-3 focus:py-2"
    >
      {{ t('common.skipToContent') }}
    </a>
    <slot />
  </div>
</template>
