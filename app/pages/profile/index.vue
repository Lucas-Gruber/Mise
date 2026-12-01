<script setup lang="ts">
import { FONT_SIZES } from '~/composables/useAppearance'

const { t, locale, locales, setLocale } = useI18n()
const colorMode = useColorMode()
const { fontSize, reducedMotion } = useAppearance()
const { user, logout } = useAuth()
const toast = useToast()
const loggingOut = ref(false)
const passwordOpen = ref(false)

function onPasswordChanged() {
  passwordOpen.value = false
  toast.add({ title: t('password.changed'), color: 'success', icon: 'i-lucide-check' })
}

async function onLogout() {
  loggingOut.value = true
  try {
    await logout()
  } finally {
    loggingOut.value = false
  }
}

useHead({ title: () => t('nav.profile') })

const themeOptions = computed(() =>
  (['system', 'light', 'dark'] as const).map((value) => ({
    value,
    label: t(`theme.${value}`),
    icon: { system: 'i-lucide-monitor-smartphone', light: 'i-lucide-sun', dark: 'i-lucide-moon' }[
      value
    ],
  })),
)

const localeOptions = computed(() =>
  locales.value.map((l) => ({ value: l.code, label: l.name ?? l.code })),
)

const fontSizeOptions = computed(() =>
  FONT_SIZES.map((value) => ({ value, label: t(`settings.fontSizes.${value}`) })),
)

const currentLocale = computed({
  get: () => locale.value,
  set: (code) => setLocale(code),
})
</script>

<template>
  <div>
    <AppPageHeader :title="t('nav.profile')" />

    <section
      v-if="user?.mustChangePassword"
      aria-labelledby="password-required-heading"
      class="mb-8 rounded-lg border border-default bg-surface p-4 sm:p-6"
      data-testid="password-required"
    >
      <div class="mb-4 flex gap-3">
        <UIcon name="i-lucide-key-round" class="mt-0.5 size-5 shrink-0 text-warning" />
        <div>
          <h2 id="password-required-heading" class="font-semibold text-highlighted">
            {{ t('password.requiredTitle') }}
          </h2>
          <p class="mt-1 text-sm text-toned">{{ t('password.requiredBody') }}</p>
        </div>
      </div>
      <ProfilePasswordForm form-id="password-required-form" @changed="onPasswordChanged" />
    </section>

    <section v-if="user" aria-labelledby="account-heading" class="mb-8">
      <h2
        id="account-heading"
        class="px-1 pb-2 text-sm font-semibold tracking-wide text-muted uppercase"
      >
        {{ t('settings.account') }}
      </h2>
      <div class="divide-y divide-default rounded-lg border border-default bg-surface">
        <div class="flex items-center gap-3 p-4">
          <div
            class="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-subtle font-semibold text-primary"
            aria-hidden="true"
          >
            {{ user.displayName.slice(0, 1).toUpperCase() }}
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate font-medium text-highlighted">{{ user.displayName }}</p>
            <p class="truncate text-sm text-toned">{{ user.email ?? user.username }}</p>
          </div>
          <UBadge v-if="user.role === 'admin'" color="neutral" variant="subtle">
            {{ t('settings.admin') }}
          </UBadge>
        </div>
        <div class="p-2">
          <UButton
            v-if="!user.mustChangePassword && user.hasPassword"
            variant="ghost"
            color="neutral"
            block
            icon="i-lucide-key-round"
            class="justify-start"
            @click="passwordOpen = true"
          >
            {{ t('password.title') }}
          </UButton>
          <AppInstallHint variant="row" />
          <UButton
            variant="ghost"
            color="error"
            block
            icon="i-lucide-log-out"
            :loading="loggingOut"
            class="justify-start"
            @click="onLogout"
          >
            {{ t('auth.signOut') }}
          </UButton>
        </div>
      </div>
    </section>

    <section aria-labelledby="appearance-heading" class="space-y-1">
      <h2
        id="appearance-heading"
        class="px-1 pb-2 text-sm font-semibold tracking-wide text-muted uppercase"
      >
        {{ t('settings.appearance') }}
      </h2>

      <div class="divide-y divide-default rounded-lg border border-default bg-surface">
        <fieldset class="p-4">
          <legend class="mb-3 font-medium text-highlighted">{{ t('theme.label') }}</legend>
          <div class="grid grid-cols-3 gap-2">
            <label
              v-for="option in themeOptions"
              :key="option.value"
              class="flex min-h-11 cursor-pointer flex-col items-center justify-center gap-1 rounded-md border px-2 py-2.5 text-sm transition-colors has-focus-visible:outline-2 has-focus-visible:outline-focus"
              :class="
                colorMode.preference === option.value
                  ? 'border-primary bg-primary-subtle text-highlighted'
                  : 'border-default text-toned hover:bg-hover'
              "
            >
              <input
                v-model="colorMode.preference"
                type="radio"
                name="theme"
                :value="option.value"
                class="sr-only"
              />
              <UIcon :name="option.icon" class="size-5" />
              {{ option.label }}
            </label>
          </div>
        </fieldset>

        <div class="flex items-center justify-between gap-4 p-4">
          <label for="locale-select" class="font-medium text-highlighted">
            {{ t('language.label') }}
          </label>
          <USelect id="locale-select" v-model="currentLocale" :items="localeOptions" class="w-40" />
        </div>

        <div class="flex items-center justify-between gap-4 p-4">
          <label for="font-size-select" class="font-medium text-highlighted">
            {{ t('settings.fontSize') }}
          </label>
          <USelect id="font-size-select" v-model="fontSize" :items="fontSizeOptions" class="w-40" />
        </div>

        <div class="flex items-center justify-between gap-4 p-4">
          <label for="reduced-motion" class="font-medium text-highlighted">
            {{ t('settings.reducedMotion') }}
          </label>
          <USwitch id="reduced-motion" v-model="reducedMotion" />
        </div>
      </div>
    </section>
    <ProfileSso v-if="user && !user.mustChangePassword" />

    <AppSheet
      v-model:open="passwordOpen"
      :title="t('password.title')"
      :description="t('password.otherDevicesHint')"
    >
      <ProfilePasswordForm form-id="password-form" @changed="onPasswordChanged" />
    </AppSheet>

    <ProfileInvitations v-if="user?.role === 'admin' && !user.mustChangePassword" />
    <ProfileIntegrations v-if="!user?.mustChangePassword" />
  </div>
</template>
