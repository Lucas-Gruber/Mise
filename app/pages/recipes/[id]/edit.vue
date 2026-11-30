<script setup lang="ts">
const route = useRoute()
const { t } = useI18n()
const id = computed(() => String(route.params.id))

const { data: recipe, error } = await useRecipe(id)
if (error.value?.statusCode === 404) {
  throw createError({ statusCode: 404, statusMessage: t('editor.notFound'), fatal: true })
}
useHead({ title: () => t('editor.editTitleFor', { title: recipe.value?.title ?? '' }) })
</script>

<template>
  <div>
    <RecipeEditor v-if="recipe && recipe.permissions.edit" :key="recipe.id" :recipe="recipe" />
    <AppEmptyState
      v-else-if="recipe"
      icon="i-lucide-lock"
      :title="t('editor.noPermission')"
      :description="t('editor.noPermissionHint')"
    >
      <UButton :to="`/recipes/${recipe.id}`" variant="soft">{{ t('editor.backToRecipe') }}</UButton>
    </AppEmptyState>
    <AppEmptyState
      v-else
      icon="i-lucide-cloud-off"
      :title="t('editor.loadFailed')"
      :description="t('editor.loadFailedHint')"
    >
      <UButton to="/recipes" variant="soft">{{ t('nav.recipes') }}</UButton>
    </AppEmptyState>
  </div>
</template>
