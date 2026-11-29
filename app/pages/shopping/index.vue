<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('nav.shopping') })
</script>

<template>
  <div>
    <AppPageHeader :title="t('nav.shopping')" />
    <AppEmptyState
      icon="i-lucide-shopping-basket"
      :title="t('shopping.emptyTitle')"
      :description="t('common.comingSoon')"
    />
  </div>
</template>
