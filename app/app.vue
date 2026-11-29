<script setup lang="ts">
import * as uiLocales from '@nuxt/ui/locale'

const { locale, t } = useI18n()
const head = useLocaleHead()

const uiLocale = computed(() => uiLocales[locale.value as keyof typeof uiLocales] ?? uiLocales.en)

useHead({
  htmlAttrs: { lang: () => head.value.htmlAttrs?.lang ?? locale.value },
  titleTemplate: (title) => (title && title !== 'Mise' ? `${title} · Mise` : 'Mise'),
  meta: [
    { name: 'description', content: () => t('app.description') },
    { name: 'apple-mobile-web-app-capable', content: 'yes' },
    { name: 'mobile-web-app-capable', content: 'yes' },
    { name: 'apple-mobile-web-app-title', content: 'Mise' },
    { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
  ],
})
</script>

<template>
  <UApp :locale="uiLocale">
    <NuxtPwaManifest />
    <AppOfflineIndicator />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
    <ClientOnly>
      <AppUpdateBanner />
    </ClientOnly>
  </UApp>
</template>
