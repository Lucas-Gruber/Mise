<script setup lang="ts">
const { t } = useI18n()
const route = useRoute()
useHead({ title: () => t('editor.newTitle') })

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
/** `?cookbook=<id>` adds the new recipe to that cookbook (the server checks edit rights). */
const cookbookId = computed(() =>
  typeof route.query.cookbook === 'string' && UUID.test(route.query.cookbook)
    ? route.query.cookbook
    : null,
)
</script>

<template>
  <RecipeEditor :recipe="null" :cookbook-id="cookbookId" />
</template>
