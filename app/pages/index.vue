<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('nav.home') })
</script>

<template>
  <div>
    <header class="mb-6 flex items-center gap-3 pt-2 lg:hidden">
      <BrandMiseMark :size="36" decorative />
      <BrandMiseWordmark size="md" />
    </header>
    <AppPageHeader :title="t('home.greeting')" :subtitle="t('app.tagline')" />
    <AppEmptyState
      icon="i-lucide-chef-hat"
      :title="t('home.emptyTitle')"
      :description="t('common.comingSoon')"
    />
  </div>
</template>
