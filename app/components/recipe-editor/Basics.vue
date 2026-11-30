<script setup lang="ts">
const { t } = useI18n()
const editor = useRecipeEditorContext()
const { draft } = editor
</script>

<template>
  <RecipeEditorSection id="editor-basics" :title="t('editor.sections.basics')">
    <div class="space-y-4 rounded-xl bg-surface p-4 shadow-soft ring-1 ring-default">
      <RecipeEditorCoverImage />
      <UFormField
        :label="t('editor.fields.title')"
        :error="editor.errorFor('recipe', 'title')"
        required
      >
        <UInput
          id="editor-field-title"
          v-model="draft.title"
          :placeholder="t('editor.basics.titlePlaceholder')"
          size="xl"
          class="w-full"
          autocapitalize="sentences"
          :ui="{ base: 'font-serif text-lg font-semibold' }"
        />
      </UFormField>
      <UFormField
        :label="t('editor.fields.description')"
        :help="t('editor.basics.descriptionHelp')"
        :error="editor.errorFor('recipe', 'description')"
      >
        <UTextarea
          id="editor-field-description"
          v-model="draft.description"
          :placeholder="t('editor.basics.descriptionPlaceholder')"
          :rows="2"
          autoresize
          size="xl"
          class="w-full"
        />
      </UFormField>
    </div>
  </RecipeEditorSection>
</template>
