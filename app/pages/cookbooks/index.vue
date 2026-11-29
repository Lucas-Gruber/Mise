<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('nav.cookbooks') })
</script>

<template>
  <div>
    <AppPageHeader :title="t('nav.cookbooks')" />
    <AppEmptyState
      icon="i-lucide-library-big"
      :title="t('cookbooks.emptyTitle')"
      :description="t('common.comingSoon')"
    />
  </div>
</template>
