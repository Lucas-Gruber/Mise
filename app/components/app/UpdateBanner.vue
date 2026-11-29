<script setup lang="ts">
const { t } = useI18n()
const { updateAvailable, updating, blockingReasons, applyUpdate, dismiss } = usePwaUpdate()

const reasons = ref<string[]>([])
const confirming = ref(false)

function onUpdate() {
  reasons.value = blockingReasons()
  if (reasons.value.length && !confirming.value) {
    confirming.value = true
    return
  }
  applyUpdate()
}
</script>

<template>
  <div
    v-if="updateAvailable"
    role="status"
    aria-live="polite"
    class="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-lg border border-default bg-elevated p-4 shadow-raised lg:bottom-6"
  >
    <div class="flex items-start gap-3">
      <UIcon name="i-lucide-sparkles" class="mt-0.5 size-5 shrink-0 text-primary" />
      <div class="min-w-0 flex-1">
        <p class="font-medium text-highlighted">{{ t('pwa.updateAvailable') }}</p>
        <template v-if="confirming && reasons.length">
          <p class="mt-1 text-sm text-toned">{{ t('pwa.updateBlocked') }}</p>
          <ul class="mt-1 list-disc pl-5 text-sm text-toned">
            <li v-for="reason in reasons" :key="reason">{{ reason }}</li>
          </ul>
        </template>
        <p v-else class="mt-1 text-sm text-toned">{{ t('pwa.updateHint') }}</p>
        <div class="mt-3 flex gap-2">
          <UButton size="sm" :loading="updating" @click="onUpdate">
            {{ confirming && reasons.length ? t('pwa.updateAnyway') : t('pwa.updateNow') }}
          </UButton>
          <UButton size="sm" variant="ghost" color="neutral" @click="dismiss">
            {{ t('pwa.later') }}
          </UButton>
        </div>
      </div>
    </div>
  </div>
</template>
