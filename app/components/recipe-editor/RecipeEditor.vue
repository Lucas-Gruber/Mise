<script setup lang="ts">
import type { RecipeView } from '~/composables/useRecipes'

/**
 * Recipe editor (create and edit). Mobile: one column in reading order with a save bar above
 * the tab bar. Desktop: content on the left, details, variants and metadata on the right.
 */
const props = defineProps<{ recipe: RecipeView | null; cookbookId?: string | null }>()

const { t, locale } = useI18n()
const editor = useRecipeEditor(props.recipe, { cookbookId: props.cookbookId })
provideRecipeEditor(editor)
const { draft, conflict, restorable, confirmState, isNew, issues, generalError } = editor

const summary = ref<{ focus: () => void } | null>(null)

async function save() {
  const ok = await editor.save()
  if (!ok && (issues.value.length || generalError.value)) {
    await nextTick()
    summary.value?.focus()
  }
}

async function reload() {
  const ok = await editor.askConfirm({
    title: t('editor.conflict.reloadTitle'),
    message: t('editor.conflict.reloadMessage'),
    confirmLabel: t('editor.conflict.reload'),
    danger: true,
  })
  if (ok) await editor.reloadLatest()
}

function onKeydown(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    void save()
  }
}

const confirmOpen = computed({
  get: () => confirmState.value !== null,
  set: (open: boolean) => {
    if (!open) editor.answerConfirm(false)
  },
})
const restoredAt = computed(() =>
  restorable.value
    ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date(restorable.value.savedAt),
      )
    : '',
)
</script>

<template>
  <div class="recipe-editor pb-24 lg:pb-0" @keydown="onKeydown">
    <div class="mb-2 flex items-center justify-between lg:mb-4">
      <UButton
        variant="ghost"
        color="neutral"
        icon="i-lucide-chevron-left"
        class="-ml-2 min-h-11"
        @click="editor.cancel()"
      >
        {{ isNew ? t('nav.recipes') : t('editor.backToRecipe') }}
      </UButton>
    </div>
    <AppPageHeader
      :title="isNew ? t('editor.newTitle') : t('editor.editTitle')"
      :subtitle="!isNew && recipe ? recipe.title : t('editor.newSubtitle')"
    />

    <div class="space-y-4">
      <div
        v-if="restorable"
        role="status"
        class="flex flex-col gap-3 rounded-xl bg-primary-subtle p-4 sm:flex-row sm:items-center"
      >
        <UIcon name="i-lucide-history" class="size-5 shrink-0 text-primary" />
        <p class="flex-1 text-sm text-default">
          {{ t('editor.restore.message', { time: restoredAt }) }}
        </p>
        <div class="flex gap-2">
          <UButton
            variant="ghost"
            color="neutral"
            class="min-h-11"
            @click="editor.discardStoredDraft()"
          >
            {{ t('editor.restore.discard') }}
          </UButton>
          <UButton class="min-h-11" @click="editor.restoreDraft()">{{
            t('editor.restore.restore')
          }}</UButton>
        </div>
      </div>

      <div
        v-if="conflict"
        role="alert"
        class="rounded-xl border border-warning/50 bg-surface p-4 shadow-soft"
      >
        <p class="flex items-center gap-2 font-semibold text-highlighted">
          <UIcon name="i-lucide-git-compare" class="size-5 shrink-0 text-warning" />
          {{ t('editor.conflict.title') }}
        </p>
        <p class="mt-1 text-sm text-toned">{{ t('editor.conflict.message') }}</p>
        <div class="mt-3 flex flex-wrap gap-2">
          <UButton variant="soft" color="neutral" class="min-h-11" @click="reload">
            {{ t('editor.conflict.reload') }}
          </UButton>
          <UButton variant="ghost" color="warning" class="min-h-11" @click="editor.overwrite()">
            {{ t('editor.conflict.overwrite') }}
          </UButton>
        </div>
      </div>

      <RecipeEditorErrorSummary ref="summary" />
    </div>

    <form
      class="mt-4"
      novalidate
      :aria-label="isNew ? t('editor.newTitle') : t('editor.editTitle')"
      @submit.prevent="save"
    >
      <div
        class="flex flex-col gap-8 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)] lg:items-start lg:gap-10"
      >
        <div class="contents lg:flex lg:flex-col lg:gap-8">
          <RecipeEditorBasics class="order-1" />
          <RecipeEditorIngredients class="order-3" />
          <RecipeEditorTools class="order-3" />
          <RecipeEditorSteps class="order-4" />
          <RecipeEditorGallery class="order-4" />
          <RecipeEditorSection
            id="editor-alerts"
            :title="t('editor.sections.alerts')"
            :description="t('editor.alerts.hint')"
            class="order-5"
          >
            <RecipeEditorAlerts v-model="draft.alerts" />
          </RecipeEditorSection>
        </div>
        <div class="contents lg:flex lg:flex-col lg:gap-8">
          <RecipeEditorDetails class="order-2" />
          <RecipeEditorCategories class="order-6" />
          <RecipeEditorVariants class="order-6" />
          <RecipeEditorMore class="order-7" />
          <RecipeEditorNutrition class="order-7" />
        </div>
      </div>
      <button type="submit" class="hidden" tabindex="-1" aria-hidden="true" />
    </form>

    <RecipeEditorSaveBar @save="save" @cancel="editor.cancel()" />

    <AppSheet
      v-model:open="confirmOpen"
      :title="confirmState?.title ?? ''"
      :description="confirmState?.message"
    >
      <template #footer>
        <div class="flex w-full gap-2">
          <UButton
            color="neutral"
            variant="ghost"
            size="lg"
            class="min-h-11 flex-1 justify-center"
            @click="editor.answerConfirm(false)"
          >
            {{ t('common.cancel') }}
          </UButton>
          <UButton
            :color="confirmState?.danger ? 'error' : 'primary'"
            size="lg"
            class="min-h-11 flex-1 justify-center"
            @click="editor.answerConfirm(true)"
          >
            {{ confirmState?.confirmLabel }}
          </UButton>
        </div>
      </template>
    </AppSheet>
  </div>
</template>

<style scoped>
.recipe-editor :deep(input[data-slot='base']),
.recipe-editor :deep(button[role='combobox']) {
  min-height: 2.75rem;
}
</style>
