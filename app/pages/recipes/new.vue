<script setup lang="ts">
const { t } = useI18n()
useHead({ title: () => t('editor.newTitle') })
</script>

<template>
  <RecipeEditor :recipe="null" />
</template>
