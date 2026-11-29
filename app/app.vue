<script setup lang="ts">
import * as uiLocales from '@nuxt/ui/locale'

const { locale, t } = useI18n()
const head = useLocaleHead()

const uiLocale = computed(() => uiLocales[locale.value as keyof typeof uiLocales] ?? uiLocales.en)

useHead({
  htmlAttrs: { lang: () => head.value.htmlAttrs?.lang ?? locale.value },
  titleTemplate: (title) => (title && title !== 'Mise' ? `${title} · Mise` : 'Mise'),
  meta: [{ name: 'description', content: () => t('app.description') }],
})
</script>

<template>
  <UApp :locale="uiLocale">
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </UApp>
</template>
