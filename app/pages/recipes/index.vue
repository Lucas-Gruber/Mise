<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('nav.recipes') })
</script>

<template>
  <div>
    <AppPageHeader :title="t('nav.recipes')" />
    <AppEmptyState
      icon="i-lucide-book-open-text"
      :title="t('recipes.emptyTitle')"
      :description="t('common.comingSoon')"
    />
  </div>
</template>
