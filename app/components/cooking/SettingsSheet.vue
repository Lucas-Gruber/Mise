<script setup lang="ts">
/**
 * Cooking-mode settings: wake lock, timer sound and opt-in notifications, plus an honest note on
 * what browsers – iOS in particular – can and cannot do in the background.
 */
const open = defineModel<boolean>('open', { default: false })
const wakeLock = defineModel<boolean>('wakeLock', { default: true })
defineProps<{ wakeLockSupported: boolean; wakeLockActive: boolean }>()
const { t } = useI18n()
const timers = useTimers()
const notifications = timers.notifications
</script>

<template>
  <AppSheet v-model:open="open" :title="t('cooking.settings')">
    <div class="space-y-6">
      <section class="space-y-2">
        <div class="flex items-center justify-between gap-4">
          <label for="cook-wake-lock" class="font-medium text-highlighted">
            {{ t('cooking.wakeLock.label') }}
          </label>
          <USwitch
            id="cook-wake-lock"
            v-model="wakeLock"
            size="lg"
            :disabled="!wakeLockSupported"
          />
        </div>
        <p class="text-sm text-toned">
          <template v-if="!wakeLockSupported">{{ t('cooking.wakeLock.unsupported') }}</template>
          <template v-else>
            {{ t('cooking.wakeLock.hint') }}
            <span class="font-medium text-highlighted">
              {{ wakeLockActive ? t('cooking.wakeLock.active') : t('cooking.wakeLock.inactive') }}
            </span>
          </template>
        </p>
      </section>

      <section class="space-y-2">
        <div class="flex items-center justify-between gap-4">
          <label for="cook-timer-sound" class="font-medium text-highlighted">
            {{ t('cooking.timers.sound') }}
          </label>
          <USwitch id="cook-timer-sound" v-model="timers.sound.value" size="lg" />
        </div>
        <p class="text-sm text-toned">{{ t('cooking.timers.soundHint') }}</p>
      </section>

      <section class="space-y-2">
        <h3 class="font-medium text-highlighted">{{ t('cooking.timers.notifications') }}</h3>
        <template v-if="notifications.permission.value === 'unsupported'">
          <p class="text-sm text-toned">{{ t('cooking.timers.notificationsUnsupported') }}</p>
        </template>
        <template v-else-if="notifications.permission.value === 'denied'">
          <p class="text-sm text-toned">{{ t('cooking.timers.notificationsDenied') }}</p>
        </template>
        <template v-else-if="notifications.enabled.value">
          <p class="text-sm text-toned">{{ t('cooking.timers.notificationsOn') }}</p>
          <UButton
            color="neutral"
            variant="outline"
            icon="i-lucide-bell-off"
            @click="notifications.disable()"
          >
            {{ t('cooking.timers.notificationsOff') }}
          </UButton>
        </template>
        <UButton v-else icon="i-lucide-bell" variant="outline" @click="notifications.enable()">
          {{ t('cooking.timers.notificationsEnable') }}
        </UButton>
      </section>

      <section class="rounded-md bg-muted p-4 text-sm text-toned">
        <h3 class="mb-1 flex items-center gap-2 font-medium text-highlighted">
          <UIcon name="i-lucide-info" class="size-4 text-primary" />
          {{ t('cooking.timers.limitsTitle') }}
        </h3>
        <p>{{ t('cooking.timers.limits') }}</p>
      </section>
    </div>
  </AppSheet>
</template>
