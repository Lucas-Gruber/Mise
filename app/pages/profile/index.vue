<script setup lang="ts">
import { FONT_SIZES } from '~/composables/useAppearance'

const { t, locale, locales, setLocale } = useI18n()
const colorMode = useColorMode()
const { fontSize, reducedMotion } = useAppearance()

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
  </div>
</template>
