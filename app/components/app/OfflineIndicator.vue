<script setup lang="ts">
const { t } = useI18n()
const online = useOnline()
</script>

<template>
  <ClientOnly>
    <div
      v-if="!online"
      role="status"
      class="sticky top-0 z-30 flex items-center justify-center gap-2 bg-muted px-4 pt-[max(0.375rem,env(safe-area-inset-top))] pb-1.5 text-sm text-toned"
    >
      <UIcon name="i-lucide-cloud-off" class="size-4" />
      {{ t('pwa.offline') }}
    </div>
  </ClientOnly>
</template>
