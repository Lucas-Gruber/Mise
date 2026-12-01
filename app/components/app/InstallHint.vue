<script setup lang="ts">
/** Offers installing Mise as an app (home screen). `variant="row"` is used in the profile. */
const props = withDefaults(defineProps<{ variant?: 'card' | 'row' }>(), { variant: 'card' })
const { t } = useI18n()
const { available, showHint, ios, canPrompt, install, dismiss } = usePwaInstall()
const iosOpen = ref(false)

async function onInstall() {
  if (canPrompt.value) await install()
  else if (ios.value) iosOpen.value = true
}
const visible = computed(() => (props.variant === 'row' ? available.value : showHint.value))
</script>

<template>
  <div v-if="visible">
    <div
      v-if="variant === 'card'"
      class="mb-6 flex items-center gap-3 rounded-lg border border-default bg-surface p-3"
      role="region"
      :aria-label="t('install.title')"
    >
      <UIcon name="i-lucide-smartphone" class="size-6 shrink-0 text-primary" />
      <div class="min-w-0 flex-1">
        <p class="font-medium text-highlighted">{{ t('install.title') }}</p>
        <p class="text-sm text-toned">{{ t('install.description') }}</p>
      </div>
      <UButton size="sm" @click="onInstall">{{ t('install.action') }}</UButton>
      <UButton
        size="sm"
        variant="ghost"
        color="neutral"
        icon="i-lucide-x"
        :aria-label="t('install.dismiss')"
        @click="dismiss"
      />
    </div>
    <UButton
      v-else
      variant="ghost"
      color="neutral"
      block
      icon="i-lucide-smartphone"
      class="justify-start"
      @click="onInstall"
    >
      {{ t('install.title') }}
    </UButton>

    <AppSheet v-model:open="iosOpen" :title="t('install.iosTitle')">
      <ol class="space-y-4">
        <li class="flex items-start gap-3">
          <span
            class="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-subtle font-semibold text-primary"
            >1</span
          >
          <p class="text-default">
            {{ t('install.iosStep1') }}
            <UIcon
              name="i-lucide-share"
              class="inline size-5 align-text-bottom"
              :aria-label="t('install.shareIcon')"
            />
          </p>
        </li>
        <li class="flex items-start gap-3">
          <span
            class="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-subtle font-semibold text-primary"
            >2</span
          >
          <p class="text-default">{{ t('install.iosStep2') }}</p>
        </li>
        <li class="flex items-start gap-3">
          <span
            class="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-subtle font-semibold text-primary"
            >3</span
          >
          <p class="text-default">{{ t('install.iosStep3') }}</p>
        </li>
      </ol>
      <p class="mt-4 text-sm text-toned">{{ t('install.iosNote') }}</p>
    </AppSheet>
  </div>
</template>
